import config from '@magic/lint/config'

export default {
  ...config,
  ignorePatterns: [...config.ignorePatterns, 'test/.fixtures'],
}
