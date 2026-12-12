import { defineConfig, type Plugin } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** Renames the single-file build's index.html to film-room.html. */
function nameSingleFile(): Plugin {
  return {
    name: 'film-room:name-single-file',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const page = bundle['index.html'];
      if (page) page.fileName = 'film-room.html';
    },
  };
}

// `npm run build`         → static site in dist/ (GitHub Pages)
// `npm run build:single`  → dist-single/film-room.html, opens by double-click, works offline
export default defineConfig(({ mode }) => {
  const single = mode === 'single';
  return {
    base: './',
    plugins: single ? [viteSingleFile(), nameSingleFile()] : [],
    build: { outDir: single ? 'dist-single' : 'dist' },
    test: {
      include: ['tests/**/*.test.ts'],
      environment: 'node',
    },
  };
});
