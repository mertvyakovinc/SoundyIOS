import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import process from "node:process";

const host = process.env.TAURI_DEV_HOST;

export default defineConfig({
  plugins: [react()],
  publicDir: "static",
  clearScreen: false,
  build: {
    outDir: "build/web",
    emptyOutDir: true,
    cssMinify: true,
  },
  server: {
    port: 1420,
    strictPort: true,
    proxy: {
      "^/api/(auth/|chat/|rooms/|me$|sync$)": { target: "https://soundy.space", changeOrigin: true },
    },
    host: host || "127.0.0.1",
    watch: {
      ignored: ["**/src-tauri/**", "**/scratch/**"],
    },
  },
});
