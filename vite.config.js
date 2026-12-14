import { defineConfig } from 'vite';

/* base './': every built file is linked relative to the page, so the site works both at the root of a domain and under the
   GitHub Pages sub-path (/Birthday-3D-Experience/). The chat's code, styles and emoji data are emitted to assets/ and loaded
   only when the moon is tapped. */
export default defineConfig({
  base: './',
  build: { target: 'es2020', chunkSizeWarningLimit: 700 },
});
