// @ts-check
import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import security from 'eslint-plugin-security';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Banned everywhere in application code (AGENTS.md §10.4 and §11.5).
const bannedSyntax = [
  {
    selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
    message: 'Raw HTML injection is banned. Render text, or use the vetted sanitiser pipeline.',
  },
  {
    selector: "CallExpression[callee.object.name='sql'][callee.property.name='raw']",
    message:
      'sql.raw() builds SQL from strings. Use the Drizzle query builder or a parameterised sql`` template.',
  },
  {
    selector:
      'CallExpression[callee.property.name=/^(prepare|exec)$/] > TemplateLiteral[expressions.length>0]',
    message: 'String-built SQL is banned. Use bound parameters.',
  },
  {
    selector:
      "CallExpression[callee.property.name=/^(prepare|exec)$/] > BinaryExpression[operator='+']",
    message: 'String-built SQL is banned. Use bound parameters.',
  },
  {
    selector:
      "TSAsExpression:not([typeAnnotation.type='TSTypeReference'][typeAnnotation.typeName.name='const'])",
    message:
      'Type assertions need a justification. Prefer parsing. If unavoidable, add `// eslint-disable-next-line no-restricted-syntax -- <reason>`.',
  },
];

// The domain layer is pure TypeScript (AGENTS.md §10.1). dependency-cruiser enforces the
// relative-path layer rules; this blocks framework and platform packages.
const domainBannedImports = {
  patterns: [
    { group: ['astro', 'astro:*', 'astro/*'], message: 'The domain layer must not import Astro.' },
    {
      group: ['cloudflare:*', '@cloudflare/*'],
      message: 'The domain layer must not import platform APIs.',
    },
    {
      group: ['drizzle-orm', 'drizzle-orm/*', 'better-auth', 'better-auth/*'],
      message: 'Persistence and auth stay in infrastructure.',
    },
    {
      group: ['react', 'react-dom', 'react/*', 'react-dom/*'],
      message: 'UI frameworks stay in the ui layer.',
    },
    { group: ['node:*'], message: 'The domain layer must not do I/O.' },
  ],
};

export default defineConfig(
  globalIgnores([
    'dist/',
    '.astro/',
    '.wrangler/',
    'coverage/',
    'playwright-report/',
    'test-results/',
    'worker-configuration.d.ts',
    // Other Claude Code sessions' checkouts of this repo; each lints itself.
    '.claude/',
  ]),

  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  security.configs.recommended,

  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    linterOptions: {
      reportUnusedDisableDirectives: 'error',
    },
    rules: {
      complexity: ['error', 10],
      'max-lines-per-function': ['error', { max: 40, skipBlankLines: true, skipComments: true }],
      'no-restricted-syntax': ['error', ...bannedSyntax],
      eqeqeq: ['error', 'always'],
      'no-console': ['error', { allow: ['warn', 'error'] }],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/explicit-module-boundary-types': 'error',
      // Very noisy on ordinary record and array access; TypeScript's noUncheckedIndexedAccess covers the real risk.
      'security/detect-object-injection': 'off',
    },
  },

  // jsx-a11y (strict) comes back with the first React island and its first .tsx file (ADR-0019).

  {
    files: ['src/domain/**/*.ts'],
    rules: { 'no-restricted-imports': ['error', domainBannedImports] },
  },

  {
    // Application code runs on Workers: no Node globals.
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-globals': [
        'error',
        { name: 'process', message: 'Read configuration through src/server/env.ts.' },
        { name: 'Buffer', message: 'Use Uint8Array and TextEncoder on Workers.' },
      ],
    },
  },

  {
    // The structured logger is the one sanctioned console writer.
    files: ['src/infrastructure/logging/**/*.ts'],
    rules: { 'no-console': 'off' },
  },

  {
    // Build-time tooling and scripts read and write local files by design.
    files: ['integrations/**/*.ts', 'scripts/**/*.ts', '*.config.ts'],
    languageOptions: { globals: globals.node },
    rules: {
      'security/detect-non-literal-fs-filename': 'off',
      'no-console': 'off',
    },
  },

  {
    files: ['tests/**/*.ts'],
    languageOptions: { globals: globals.node },
    rules: {
      'max-lines-per-function': 'off',
      'security/detect-non-literal-fs-filename': 'off',
      'security/detect-non-literal-regexp': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },

  {
    files: ['**/*.{js,cjs,mjs}'],
    ...tseslint.configs.disableTypeChecked,
    // Flat config replaces languageOptions wholesale, so restate disableTypeChecked's parserOptions.
    languageOptions: {
      globals: globals.node,
      parserOptions: { project: false, projectService: false, program: null },
    },
  },
);
