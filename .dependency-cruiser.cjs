// Layer rules from AGENTS.md §10.1 and §10.2. Dependencies point inward:
// interface -> application -> domain; infrastructure implements application ports;
// server/ is the composition root and the only place that wires infrastructure in.
//
// src/pages and src/middleware.ts are Astro-mandated locations and belong to the interface layer.
// .astro files are not parsed by dependency-cruiser; tests/security/source-scan.test.ts covers them.

const INTERFACE = '^src/(interface|pages)/|^src/middleware\\.ts$';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Circular imports hide coupling and break tree shaking.',
      from: {},
      to: { circular: true },
    },
    {
      name: 'domain-is-pure',
      severity: 'error',
      comment: 'The domain layer may import only itself.',
      from: { path: '^src/domain/' },
      to: { path: '^src/(?!domain/)|^(brand|places)\\.config' },
    },
    {
      name: 'domain-no-packages',
      severity: 'error',
      comment: 'The domain layer may use zod and nothing else from npm, and no Node built-ins.',
      from: { path: '^src/domain/' },
      to: {
        dependencyTypes: ['npm', 'npm-dev', 'npm-optional', 'npm-peer', 'core'],
        pathNot: 'node_modules/.*zod/',
      },
    },
    {
      name: 'domain-resolvable-only',
      severity: 'error',
      comment:
        'Platform virtual modules (cloudflare:*, astro:*) do not resolve, so this catches them.',
      from: { path: '^src/domain/' },
      to: { couldNotResolve: true },
    },
    {
      name: 'application-depends-on-domain-only',
      severity: 'error',
      from: { path: '^src/application/' },
      to: { path: '^src/(infrastructure|interface|pages|ui|server)/|^src/middleware\\.ts$' },
    },
    {
      name: 'infrastructure-implements-ports-only',
      severity: 'error',
      from: { path: '^src/infrastructure/' },
      to: { path: '^src/(interface|pages|ui|server)/|^src/middleware\\.ts$' },
    },
    {
      name: 'interface-goes-through-the-container',
      severity: 'error',
      comment:
        'Pages, endpoints and middleware get adapters from src/server/container.ts, never directly.',
      from: { path: INTERFACE },
      to: { path: '^src/infrastructure/' },
    },
    {
      name: 'ui-has-no-business-rules',
      severity: 'error',
      comment: 'UI may use domain types for display, never use cases, adapters or server code.',
      from: { path: '^src/ui/' },
      to: {
        path: '^src/(application|infrastructure|server|interface|pages)/|^src/middleware\\.ts$',
      },
    },
    {
      name: 'server-is-not-a-controller',
      severity: 'error',
      from: { path: '^src/server/' },
      to: { path: '^src/(interface|pages|ui)/|^src/middleware\\.ts$' },
    },
    {
      name: 'no-test-code-in-src',
      severity: 'error',
      from: { path: '^src/' },
      to: { path: '^tests/' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '^(dist|\\.astro|\\.wrangler|coverage)/' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      extensions: ['.ts', '.tsx', '.js', '.mjs', '.cjs', '.d.ts'],
    },
    reporterOptions: { text: { highlightFocused: true } },
  },
};
