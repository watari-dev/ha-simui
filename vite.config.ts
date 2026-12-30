import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Every component's CSS goes into a global that panel.tsx puts in its own <style>. Not
// <head>: Home Assistant mounts panels inside a shadow tree, where document styles don't apply.
function inlineCss(): Plugin {
  return {
    name: 'simui-inline-css',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      let css = '';
      for (const [key, chunk] of Object.entries(bundle)) {
        if (chunk.type === 'asset' && key.endsWith('.css')) {
          css += typeof chunk.source === 'string' ? chunk.source : '';
          delete bundle[key];
        }
      }
      if (!css) return;
      for (const chunk of Object.values(bundle)) {
        if (chunk.type === 'chunk' && chunk.isEntry) {
          chunk.code =
            `globalThis.__simuiCss=${JSON.stringify(css)};` +
            chunk.code;
          break;
        }
      }
    },
  };
}

// Two build targets share one codebase:
//  - default: the local dev page
//  - `--mode panel`: `simui-panel.js`, which defines <simui-panel> and draws Home, plus the
//    parts it loads when needed (chunks/). The integration serves the whole folder.
export default defineConfig(({ mode }) => {
  if (mode === 'panel') {
    return {
      base: './',
      plugins: [react(), inlineCss()],
      define: { 'process.env.NODE_ENV': '"production"' },
      build: {
        // Not `lib` mode: that one leaves the white space in an ES module.
        modulePreload: false,
        rollupOptions: {
          input: 'src/panel.tsx',
          output: { format: 'es', entryFileNames: 'simui-panel.js', chunkFileNames: 'chunks/[name]-[hash].js' },
        },
        cssCodeSplit: false,
        target: 'es2020',
        emptyOutDir: true,
      },
    };
  }
  return {
    plugins: [react()],
    // esbuild 0.28 (pinned for the dev-only security advisory) can't lower some
    // dependency destructuring to Vite's default multi-target dev list; pin the
    // dev transform/prebundle target to esnext (modern browsers only).
    optimizeDeps: { esbuildOptions: { target: 'esnext' } },
    esbuild: { target: 'esnext' },
  };
});
