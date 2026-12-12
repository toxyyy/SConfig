// @ts-expect-error Node types are not installed; Vite runs this file in Node.
import { execFileSync } from "node:child_process";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
function commit() {
  try {
    // No shell, so a broken ComSpec variable cannot silently disable the check.
    return execFileSync("git", ["rev-parse", "HEAD"]).toString().trim();
  } catch {
    return "";
  }
}
export default defineConfig({
  define: {
    __BUILD_COMMIT__: JSON.stringify(commit()),
    __BUILD_DATE__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [react(), tailwind()],
  clearScreen: false,
  // Cargo and the desktop test lock files, which crashes the file watcher.
  server: { watch: { ignored: ["**/src-tauri/**", "**/.test-output/**"] } },
});
