import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (
              id.includes('recharts') ||
              id.includes('d3-') ||
              id.includes('victory-vendor')
            ) {
              return 'vendor-charts';
            }
            if (
              id.includes('katex') ||
              id.includes('rehype-katex') ||
              id.includes('remark-math')
            ) {
              return 'vendor-math';
            }
            if (
              id.includes('/motion/') ||
              id.includes('\\motion\\') ||
              id.includes('framer-motion') ||
              id.includes('motion-dom') ||
              id.includes('motion-utils') ||
              id.includes('gsap')
            ) {
              return 'vendor-motion';
            }
            if (
              id.includes('xlsx') ||
              id.includes('mammoth') ||
              id.includes('docx')
            ) {
              return 'vendor-office';
            }
            return undefined;
          },
        },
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
