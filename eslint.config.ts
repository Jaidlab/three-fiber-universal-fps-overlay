import config from 'eslint-config-jaid'

export default [
  ...config,
  {
    // Bun bundles the extension entry points as classic scripts without top-level await.
    files: ['src/{background,bridge,content,options}.ts'],
    rules: {'unicorn/prefer-top-level-await': 'off'},
  },
]
