import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Relative base ensures assets work identically on GitHub Pages (/unitwatch/) and Cloudflare Pages (/)
export default defineConfig({
  base: './',
  plugins: [react()],
});
