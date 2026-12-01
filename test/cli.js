'use strict'

import path from 'path'

import { exec } from '@magic/cli'
import { is, tryCatch, fs } from '@magic/test'

const binary = `node ${path.join(process.cwd(), 'bin', 'zopfli.js')}`

const fixture = path.join(process.cwd(), 'test', '.fixtures', 'test.css')
const zipped = `${fixture}.gz`

export default [
  { fn: tryCatch(() => exec(binary), ''), expect: is.error, info: 'fail without arguments' },
  {
    fn: tryCatch(() => exec(`${binary} ${fixture}`), ''),
    expect: () => fs.exists(zipped),
    before: () => () => fs.rmrf(zipped),
    info: 'zipped file exists after zipping',
  },
  // Test --deflate flag
  {
    fn: tryCatch(() => exec(`${binary} ${fixture} --deflate`), ''),
    expect: () => fs.exists(`${fixture}.deflate`),
    before: () => () => fs.rmrf(`${fixture}.deflate`),
    info: 'deflate flag works',
  },
  // Test --zlib flag
  {
    fn: tryCatch(() => exec(`${binary} ${fixture} --zlib`), ''),
    expect: () => fs.exists(`${fixture}.zlib`),
    before: () => () => fs.rmrf(`${fixture}.zlib`),
    info: 'zlib flag works',
  },
  // Test --ext flag
  {
    fn: tryCatch(() => exec(`${binary} ${fixture} --ext test.png`), ''),
    expect: () => fs.exists(`${fixture}.test.png`),
    before: () => () => fs.rmrf(`${fixture}.test.png`),
    info: 'ext flag works',
  },
  // Test --iterations flag (unique output file: tests run in parallel)
  {
    fn: tryCatch(() => exec(`${binary} ${fixture} --iterations 5 --ext iterations`), ''),
    expect: () => fs.exists(`${fixture}.iterations`),
    before: () => () => fs.rmrf(`${fixture}.iterations`),
    info: 'iterations flag works',
  },
  // Test --verbose flag (unique output file: tests run in parallel)
  {
    fn: tryCatch(() => exec(`${binary} ${fixture} --verbose --ext verbose`), ''),
    expect: () => fs.exists(`${fixture}.verbose`),
    before: () => () => fs.rmrf(`${fixture}.verbose`),
    info: 'verbose flag works',
  },
  // Test --verbose_more flag (unique output file: tests run in parallel)
  {
    fn: tryCatch(() => exec(`${binary} ${fixture} --verbose_more --ext verbose_more`), ''),
    expect: () => fs.exists(`${fixture}.verbose_more`),
    before: () => () => fs.rmrf(`${fixture}.verbose_more`),
    info: 'verbose_more flag works',
  },
  // Test error handling with invalid input
  {
    fn: tryCatch(() => exec(`${binary} nonexistentfile.jpg`), ''),
    expect: is.error,
    before: () => () => fs.rmrf('nonexistentfile.jpg.gz'),
    info: 'non-existent file returns error',
  },
]
