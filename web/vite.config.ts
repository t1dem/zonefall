import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The named queries live in ../queries and are imported as raw text.
  server: { fs: { allow: ['..'] } },
});
