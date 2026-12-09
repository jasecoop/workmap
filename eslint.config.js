import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

// The core is published on its own, so it must never import paid code. Paid
// features reach the core only through `@workmap/extensions` (see
// src/extensions/). This rule blocks any import path through a `cloud` folder:
// static, dynamic, re-exports and require().
const cloudPath = /(^|[\\/])cloud([\\/]|$)/
const noCloudImports = {
  meta: {
    type: 'problem',
    messages: {
      cloud:
        'The core must not import paid code ("{{path}}"). Add a slot in src/extensions/ instead.',
    },
  },
  create(context) {
    const check = (source) => {
      if (source?.type === 'Literal' && typeof source.value === 'string' && cloudPath.test(source.value))
        context.report({ node: source, messageId: 'cloud', data: { path: source.value } })
    }
    return {
      ImportDeclaration: (node) => check(node.source),
      ImportExpression: (node) => check(node.source),
      ExportAllDeclaration: (node) => check(node.source),
      ExportNamedDeclaration: (node) => check(node.source),
      CallExpression: (node) => {
        if (node.callee.type === 'Identifier' && node.callee.name === 'require') check(node.arguments[0])
      },
    }
  },
}

export default defineConfig([
  globalIgnores(['dist', 'dist-server']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
  {
    files: ['**/*.{ts,tsx,js,mjs}'],
    plugins: { workmap: { rules: { 'no-cloud-imports': noCloudImports } } },
    rules: { 'workmap/no-cloud-imports': 'error' },
  },
])
