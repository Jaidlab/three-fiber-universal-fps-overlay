import {makeEslintConfig} from 'eslint-config-jaid'

// Service workers and classic scripts, which is all an extension consists of, have no top-level await.
export default makeEslintConfig({excludeRules: ['prefer-top-level-await']})
