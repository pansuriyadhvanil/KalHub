import { defineConfig } from 'tsup';

// One CLI entry (serve / hub / hook / init / dashboard). Everything is bundled
// (noExternal) so the published package has no runtime dependencies and hooks
// start fast.
export default defineConfig({
  entry: { cli: 'src/server/cli.ts' },
  tsconfig: 'tsconfig.json',
  format: ['esm'],
  platform: 'node',
  target: 'node20',
  outDir: 'dist',
  // Only the server's own chunks: dist/dashboard comes from the vite build.
  clean: ['*.js'],
  // The hub and MCP server load lazily, so a hook (run on every tool call) stays light.
  splitting: true,
  noExternal: [/.*/],
  // Bundled CJS deps call require(); give ESM output one. The shebang makes it a bin.
  banner: { js: "#!/usr/bin/env node\nimport { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
});
