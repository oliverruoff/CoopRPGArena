import { defineConfig } from "vite";

const proxy = {
  "/ws": { target: process.env.ARENA_BACKEND || "http://127.0.0.1:8000", ws: true }
};

export default defineConfig({
  server: { host: "0.0.0.0", port: 5173, proxy },
  preview: { proxy }
});
