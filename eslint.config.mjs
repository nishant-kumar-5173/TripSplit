import tseslint from 'typescript-eslint';

export default [
  { ignores: ['build/**', 'dist/**', 'test-results/**'] },
  ...tseslint.configs.recommended,
];
