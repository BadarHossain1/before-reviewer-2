import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Runs the checks on real papers. Fetch them first: python scripts/real-papers/fetch.py
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { include: ["scripts/real-papers/*.prove.ts"], testTimeout: 60_000, disableConsoleIntercept: true },
});
