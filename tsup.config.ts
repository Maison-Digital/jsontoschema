import { defineConfig } from "tsup";

export default defineConfig([
  // Library (ESM + CJS)
  {
    entry: ["src/index.ts"],
    format: ["esm", "cjs"],
    dts: true,
    sourcemap: true,
    clean: true,
    splitting: false,
  },
  // CLI (ESM only, with banner for shebang)
  {
    entry: ["src/cli.ts"],
    format: ["esm"],
    sourcemap: false,
    banner: {
      js: "#!/usr/bin/env node",
    },
  },
]);
