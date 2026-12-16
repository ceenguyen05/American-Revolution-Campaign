import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Module boundaries (ADR 0005 §7, ADR 0006 ruling 5). Patterns match relative import paths.
const ENGINE = {
  render: '**/render/**',
  physics: '**/physics/**',
  gameplay: '**/gameplay/**',
  ui: '**/ui/**',
  audio: '**/audio/**',
  missions: '**/missions/**',
  core: '**/core/**',
};
const RAPIER = '@dimforge/*';

/** One folder's import rule: `banned` is a hard ban, `typesOnly` allows only `import type`. */
function boundary(folder, banned, typesOnly = []) {
  const patterns = [
    {
      group: banned,
      message: `src/${folder} may not import this (ADR 0005 §7 module boundaries).`,
    },
  ];
  if (typesOnly.length)
    patterns.push({
      group: typesOnly,
      allowTypeImports: true,
      message: `src/${folder} may import only types from here (ADR 0005 §7).`,
    });
  return {
    files: [`src/${folder}/**/*.ts`],
    rules: { '@typescript-eslint/no-restricted-imports': ['error', { patterns }] },
  };
}

const { render, physics, gameplay, ui, audio, missions, core } = ENGINE;

export default tseslint.config(
  {
    ignores: [
      'dist/',
      'dist-mission/',
      'dist-*/',
      'node_modules/',
      'public/',
      'assets-src/',
      'zz-*.ts',
      'test-results/',
      'playwright-report/',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  boundary('core', [render, physics, gameplay, ui, audio, RAPIER], [missions]),
  boundary('render', [physics, gameplay, ui, audio, RAPIER], [missions]),
  boundary('physics', [render, gameplay, ui, audio, missions, 'three', 'three/*']),
  boundary('gameplay', [ui, audio]),
  boundary('missions', [render, physics, gameplay, ui, audio, RAPIER, 'three', 'three/*'], [core]),
  boundary('ui', [render, physics, gameplay, audio, RAPIER, 'three', 'three/*']),
  boundary('audio', [render, physics, gameplay, ui, RAPIER, 'three', 'three/*']),
  // Simulation code must use the seeded RNG (ADR 0005 §10) so playthroughs are deterministic.
  {
    files: ['src/**/*.ts'],
    ignores: ['src/ui/**', 'src/audio/**'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Use the seeded RNG from src/core (ADR 0005 §10).',
        },
      ],
    },
  },
  prettier,
);
