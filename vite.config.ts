import { defineConfig } from 'vite';

export default defineConfig({
  // GitHub Pages serves the project under /puzzle-game/.
  base: '/puzzle-game/',
  build: {
    rolldownOptions: {
      // next.html hosts the new game until #27 replaces the 2022 one in index.html.
      input: ['index.html', 'next.html'],
    },
  },
});
