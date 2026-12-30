import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// Users get one file and nothing beside it, so the licences of what is inside travel in the file itself.
const licences = ['LICENSE', 'node_modules/lit/LICENSE'].map((path) => readFileSync(path, 'utf8').trim());
const notice = `/*!\nha-hvac-pb-card\n\n${licences.join('\n\nIncludes Lit (lit, lit-html, lit-element, @lit/reactive-element):\n\n')}\n*/`;

// Builds the one file users install. The Marketplace finds it by the repository's name.
export default defineConfig({
  build: {
    target: 'es2022',
    lib: {
      entry: 'src/index.ts',
      formats: ['es'],
      fileName: () => 'ha-hvac-pb-card.js',
    },
    // After minifying, which would otherwise drop the comment.
    rolldownOptions: { output: { postBanner: notice } },
  },
  test: {
    include: ['test/unit/**/*.test.ts'],
  },
});
