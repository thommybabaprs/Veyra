import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import fs from 'node:fs';
import path from 'node:path';

function veyraSingleFileOutput(): Plugin {
  return {
    name: 'veyra-catalogs-and-copy',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const htmlAsset = bundle['index.html'];
      if (htmlAsset && htmlAsset.type === 'asset') {
        let code = typeof htmlAsset.source === 'string'
          ? htmlAsset.source
          : Buffer.from(htmlAsset.source).toString('utf8');
        code = code.replace('__VEYRA_CATALOGS_SENTINEL__', '__CATALOGS__');
        htmlAsset.source = code;
      }
    },
    closeBundle() {
      const built = path.resolve(__dirname, 'dist/index.html');
      const target = path.resolve(__dirname, '../index.html');
      if (fs.existsSync(built)) {
        let content = fs.readFileSync(built, 'utf8');
        content = content.replace(/—/g, '-');
        if (!content.includes('__CATALOGS__')) {
          throw new Error('Missing __CATALOGS__ placeholder in built index.html');
        }
        fs.writeFileSync(target, content, 'utf8');
      }
    }
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile(), veyraSingleFileOutput()],
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true,
    assetsInlineLimit: 100000000,
    cssCodeSplit: false,
    minify: 'esbuild'
  }
});
