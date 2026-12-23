import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import astro from "eslint-plugin-astro";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig(
  globalIgnores(["dist/", ".astro/", "test-results/", ".lighthouseci/"]),
  js.configs.recommended,
  tseslint.configs.recommended,
  astro.configs.recommended,
  // Plain JavaScript here is config and tooling that runs in Node.
  { files: ["**/*.{js,mjs,cjs}"], languageOptions: { globals: globals.node } },
);
