import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Fuera de un módulo solo se usa su puerta (index.ts): @/features/auth sí, @/features/auth/sesion no. */
const entrarAUnFeature = {
  group: ['@/features/*/**'],
  message:
    'Importa el módulo por su index (@/features/<modulo>); dentro del mismo módulo, usa rutas relativas.',
};

export default defineConfig([
  // El código generado por orval no se edita ni se revisa: se regenera (RF-05).
  globalIgnores(['dist', 'coverage', 'src/api/generado']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat['recommended-latest'],
      reactRefresh.configs.vite,
    ],
    languageOptions: { ecmaVersion: 2023, globals: globals.browser },
    rules: {
      // RF-01: nada de HTML crudo. Es la primera defensa contra XSS (el refresh token vive en localStorage).
      'no-restricted-syntax': [
        'error',
        {
          selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
          message: 'Prohibido dangerouslySetInnerHTML (RF-01: mitigación de XSS).',
        },
      ],
    },
  },
  // ---------- Fronteras de la arquitectura por features (ver CLAUDE.md) ----------
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [entrarAUnFeature] }],
    },
  },
  {
    files: ['src/api/**', 'src/compartido/**', 'src/components/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            entrarAUnFeature,
            {
              group: ['@/features', '@/features/*', '@/app', '@/app/*'],
              message:
                'api/, compartido/ y components/ son capas base: no conocen features/ ni app/.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/features/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            entrarAUnFeature,
            {
              group: ['@/app', '@/app/*'],
              message: 'Un feature no depende de app/ (app/ depende de los features).',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['*.config.{js,ts}', 'scripts/**'],
    languageOptions: { globals: globals.node },
  },
]);
