import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function resolveBrandAsset(baseName: string): string | null {
  const extensions = ['png', 'jpg', 'jpeg', 'webp', 'svg'];
  for (const ext of extensions) {
    const filename = `${baseName}.${ext}`;
    const fullPath = path.resolve(__dirname, 'public', 'brand', filename);
    if (fs.existsSync(fullPath)) {
      return `/brand/${filename}`;
    }
  }
  return null;
}

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  define: {
    __BRAND_LOGO_PATH__: JSON.stringify(resolveBrandAsset('findly-logo')),
    __BRAND_ICON_PATH__: JSON.stringify(resolveBrandAsset('findly-icon')),
  },
});
