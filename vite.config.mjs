import {defineConfig} from 'vite';
export default defineConfig({
  base:'./',
  server:{host:'127.0.0.1'},
  build:{outDir:'dist/ui',target:'es2023',assetsInlineLimit:0}
});
