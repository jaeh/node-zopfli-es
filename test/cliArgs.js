'use strict'

import { positionalArgs } from '../lib/cli.js'

const valueFlags = new Set(['-i', '--iterations', '--ext'])

export default [
  {
    fn: () =>
      JSON.stringify(positionalArgs(valueFlags, ['-i', '5', 'a.txt', '--ext', 'gz', 'b.txt'])),
    expect: '["a.txt","b.txt"]',
    info: 'positional args extracted, value flags and their values skipped',
  },
  {
    fn: () => JSON.stringify(positionalArgs(valueFlags, ['--verbose', 'a.txt', '-v', 'b.txt'])),
    expect: '["a.txt","b.txt"]',
    info: 'boolean flags skipped',
  },
  {
    fn: () => JSON.stringify(positionalArgs(valueFlags, [])),
    expect: '[]',
    info: 'no arguments',
  },
  {
    fn: () => JSON.stringify(positionalArgs(valueFlags, ['--iterations'])),
    expect: '[]',
    info: 'value flag without a value',
  },
  {
    fn: () => JSON.stringify(positionalArgs(valueFlags, ['-x', '--', 'a.txt'])),
    expect: '["a.txt"]',
    info: 'unknown flags skipped',
  },
]
