import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const client = new Client({ name: "arena-smoke", version: "1.0.0" });
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [fileURLToPath(new URL("./arena-mcp.mjs", import.meta.url))],
  env: { ...process.env },
});
await client.connect(transport);
try {
  const [hero, ...flags] = process.argv.slice(2);
  const response = await client.callTool({
    name: "inspect_arena",
    arguments: { hero, play: flags.includes("--play"), portrait: flags.includes("--portrait") },
  });
  for (const block of response.content) {
    if (block.type === "text") {
      console.log(block.text);
      if (response.isError || JSON.parse(block.text).errors.length) process.exitCode = 1;
    }
    if (block.type === "image") {
      await mkdir("test-results", { recursive: true });
      await writeFile("test-results/arena.jpg", Buffer.from(block.data, "base64"));
    }
  }
} finally {
  await client.close();
}
