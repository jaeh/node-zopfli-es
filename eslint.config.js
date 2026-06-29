import globals from 'globals'

export default [
  {
    ignores: ['build/**', 'coverage/**', 'node_modules/**', 'zopfli/**'],
  },
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 8,
      globals: Object.assign({}, globals.node, globals.mocha),
    },
    rules: {
      // Possible Errors
      'no-debugger': 'error',
      'no-dupe-args': 'error',
      'no-dupe-keys': 'error',
      'no-duplicate-case': 'error',
      'no-ex-assign': 'error',
      'no-unreachable': 'error',
      'valid-typeof': 'error',

      // Best Practices
      'no-fallthrough': 'error',

      // Stylistic Issues
      quotes: ['error', 'single', { avoidEscape: true }],
      'quote-props': ['error', 'as-needed'],
      indent: ['error', 2],
      'comma-spacing': 'error',
      'comma-dangle': [
        'error',
        {
          arrays: 'only-multiline',
          objects: 'only-multiline',
          imports: 'only-multiline',
          exports: 'only-multiline',
          functions: 'only-multiline',
        },
      ],
      semi: 'off',
      'space-infix-ops': 'error',
      'keyword-spacing': 'error',
      'space-before-function-paren': [
        'error',
        {
          anonymous: 'always',
          named: 'never',
          asyncArrow: 'ignore',
        },
      ],
      'space-before-blocks': ['error', 'always'],
      'new-parens': 'error',
      'max-len': ['error', 100, 2],
      'no-multiple-empty-lines': ['error', { max: 2 }],
      'eol-last': 'error',
      'no-trailing-spaces': 'error',

      // Variables
      'no-undef': 'error',
    },
  },
  {
    files: ['test/.fixtures/**'],
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      'no-undef': 'off',
    },
  },
]
