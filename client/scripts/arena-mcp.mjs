// Dev-only stdio bridge to the Babylon engine in an isolated Chromium page.
// No JS evaluation, URL selection or debug mutations are exposed as MCP inputs.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { chromium } from "@playwright/test";
import { z } from "zod";

const server = new McpServer({ name: "arena-babylon", version: "1.0.0" });
const port = Number(process.env.ARENA_DEV_PORT || 5173);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid port");

server.registerTool(
  "inspect_arena",
  {
    description:
      "Join a local test lobby, preview a hero and inspect Babylon scene metrics and a rendered frame. Requires Vite and the local test server.",
    inputSchema: {
      hero: z.enum(["warrior", "hunter", "priest", "mage", "rogue", "druid", "shaman", "paladin"]).optional(),
      portrait: z.boolean().default(false),
      play: z.boolean().default(false).describe("Enter wave one on the isolated test server, when alone in lobby"),
    },
  },
  async ({ hero, portrait, play }) => {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({
        viewport: portrait ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (e) => {
        if (e.type() === "error") errors.push(e.text().slice(0, 256));
      });
      const response = await page.request.get("http://127.0.0.1:8000/debug/state");
      if (!response.ok() || Object.keys((await response.json()).players).length)
        throw new Error("Requires an empty local GAME_TEST_MODE session on port 8000");
      await page.goto(`http://127.0.0.1:${port}/`);
      await page.waitForFunction(() => document.querySelector("#connection")?.textContent === "Connected");
      if (hero || play) await page.getByTestId("class-" + (hero || "warrior")).click();
      if (play) {
        for (let i = 0; i < 3; i++) {
          await page.getByTestId("lobby-upgrade-max_health").click();
          await page.waitForFunction(
            (left) => document.querySelector("#lobbyUpgradePoints").textContent === String(left),
            2 - i,
          );
        }
        await page.getByTestId("ready-button").click();
        await page.getByTestId("wave-counter").waitFor();
      }
      await page.waitForTimeout(play ? 3500 : 1100);
      const metrics = await page.evaluate(() => {
        const { scene, engine } = document.querySelector("canvas");
        return {
          mode: document.body.dataset.mode,
          meshes: scene.meshes.length,
          active: scene.getActiveMeshes().length,
          materials: scene.materials.length,
          vertices: scene.getTotalVertices(),
          frameId: scene.getFrameId(),
          fps: Math.round(engine.getFps()),
          renderer: engine.getGlInfo().renderer,
          buffer: [engine.getRenderWidth(), engine.getRenderHeight()],
          camera: scene.activeCamera.name,
          hero: document.querySelector("#heroTitle h2").textContent,
          wave: document.querySelector("#wave").textContent,
        };
      });
      const frame = await page.screenshot({ type: "jpeg", quality: 87 });
      return {
        content: [
          { type: "text", text: JSON.stringify({ ...metrics, errors }) },
          { type: "image", mimeType: "image/jpeg", data: frame.toString("base64") },
        ],
      };
    } finally {
      await browser.close();
    }
  },
);
await server.connect(new StdioServerTransport());
