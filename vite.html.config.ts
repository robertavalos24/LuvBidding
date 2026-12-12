import fs from 'fs';
import path from 'path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/**
 * Builds LUV BIDDER as one self-contained HTML file (dist-html/LUV-Bidder.html):
 * all code, styles and the icon are inlined, so it opens by double-clicking,
 * works offline (fonts fall back to system fonts) and can be shared as a file.
 */
const iconSvg = fs.readFileSync(path.resolve(__dirname, 'src/assets/icon.svg'), 'utf8');
const iconDataUri = `data:image/svg+xml;base64,${Buffer.from(iconSvg).toString('base64')}`;

const standaloneHtml = (): Plugin => ({
  name: 'standalone-html',
  transformIndexHtml(html) {
    return html
      .split('\n')
      // Web-hosting tags that point at files the single HTML file does not have
      .filter((line) => !/rel="(manifest|apple-touch-icon)"|og:|twitter:|href="\/favicon\.ico"/.test(line))
      .join('\n')
      .replace('href="/icon.svg"', `href="${iconDataUri}"`);
  }
});

export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile({ removeViteModuleLoader: true }), standaloneHtml()],
  publicDir: false,
  esbuild: { legalComments: 'none' },
  build: {
    outDir: 'dist-html',
    emptyOutDir: true,
    assetsInlineLimit: 100_000_000,
    chunkSizeWarningLimit: 10_000,
    rollupOptions: { output: { inlineDynamicImports: true } }
  }
});
