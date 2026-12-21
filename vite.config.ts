import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }

          // Publish a self-contained Web HTML file as well as the normal dist assets.
          // Opening the built HTML directly will no longer leave a blank page when the
          // generated JS and CSS files are not beside it.
          const htmlPath = path.join(distDir, 'index.html');
          if (!fs.existsSync(htmlPath)) return;
          let html = fs.readFileSync(htmlPath, 'utf8');
          const resolveAsset = (assetUrl: string): string | null => {
            const cleanUrl = decodeURIComponent(assetUrl.split(/[?#]/, 1)[0] || '');
            const relative = cleanUrl.replace(/^\.?\//, '').replace(/^\//, '');
            const resolved = path.resolve(distDir, relative);
            if (resolved !== distDir && !resolved.startsWith(distDir + path.sep)) return null;
            return fs.existsSync(resolved) ? resolved : null;
          };

          html = html.replace(/<link\b[^>]*rel=["']modulepreload["'][^>]*>/gi, '');
          html = html.replace(/<link\b([^>]*)>/gi, (tag, attrs: string) => {
            if (!/rel=["']stylesheet["']/i.test(attrs)) return tag;
            const match = attrs.match(/href=["']([^"']+\.css(?:\?[^"']*)?)["']/i);
            if (!match) return tag;
            const assetPath = resolveAsset(match[1]);
            if (!assetPath) return tag;
            const css = fs.readFileSync(assetPath, 'utf8').replace(/<\/style/gi, '<\\/style');
            return '<style>\n' + css + '\n</style>';
          });
          html = html.replace(/<script\b([^>]*)><\/script>/gi, (tag, attrs: string) => {
            if (!/type=["']module["']/i.test(attrs)) return tag;
            const match = attrs.match(/src=["']([^"']+\.js(?:\?[^"']*)?)["']/i);
            if (!match) return tag;
            const assetPath = resolveAsset(match[1]);
            if (!assetPath) return tag;
            const js = fs.readFileSync(assetPath, 'utf8').replace(/<\/script/gi, '<\\/script');
            return '<script type="module">\n' + js + '\n</script>';
          });
          fs.writeFileSync(htmlPath, html, 'utf8');
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
