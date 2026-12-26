// Run from the top of the repository: npm run lint --prefix tests
import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['docs/play/vendor/**', 'docs/unity/**', '**/node_modules/**'] },
  js.configs.recommended,
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  {
    files: ['docs/**/*.js'],
    rules: { 'max-lines': ['error', 300], 'max-lines-per-function': ['error', { max: 75, skipComments: true }] },
  },
];
