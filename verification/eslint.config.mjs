// Extra release checks alongside the project's Oxlint configuration.
export default [{
  files: ['**/*.{js,jsx,mjs,cjs}'],
  languageOptions: {parserOptions:{ecmaFeatures:{jsx:true}}},
  rules: {'no-unreachable':'error','no-dupe-keys':'error','no-duplicate-case':'error',
    'no-debugger':'error','no-const-assign':'error','no-dupe-args':'error',
    'no-unsafe-finally':'error','no-fallthrough':'error','valid-typeof':'error'}
}]
