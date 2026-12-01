import config from '@magic/lint/config'

export default {
  ...config,
  ignorePatterns: [...config.ignorePatterns, 'lib/binding.cjs', 'test/.fixtures'],
}
