'use strict'

import crypto from 'crypto'
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'fs'
import os from 'os'
import path from 'path'
import zlib from 'zlib'

import { exec } from '@magic/cli'
import { is, tryCatch, fs } from '@magic/test'

const binary = `node ${path.join(process.cwd(), 'bin', 'zopfli.js')}`

const fixture = path.join(process.cwd(), 'test', '.fixtures', 'test.css')
const zipped = `${fixture}.gz`
const dir = mkdtempSync(path.join(os.tmpdir(), 'zopfli-cli-edge-'))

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
  // Test that the version falls back to 1.0.0 when npm_package_version is unset
  // (npm sets it in the environment when running via npm scripts)
  {
    fn: tryCatch(() => exec(`env -u npm_package_version ${binary} ${fixture} --ext versioned`), ''),
    expect: () => fs.exists(`${fixture}.versioned`),
    before: () => () => fs.rmrf(`${fixture}.versioned`),
    info: 'version falls back when npm_package_version is unset',
  },
  // Test that a non-numeric --iterations value falls back to the default
  {
    fn: tryCatch(() => exec(`${binary} ${fixture} --iterations abc --ext baditer`), ''),
    expect: () => fs.exists(`${fixture}.baditer`),
    before: () => () => fs.rmrf(`${fixture}.baditer`),
    info: 'non-numeric iterations value falls back to the default',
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
  // Test short flags -i, -e, -v
  {
    fn: tryCatch(() => exec(`${binary} ${fixture} -i 1 -e short -v`), ''),
    expect: () => existsSync(`${fixture}.short`),
    before: () => () => fs.rmrf(`${fixture}.short`),
    info: 'short flags (-i, -e, -v) work',
  },
  // Test the --iter alias for --iterations
  {
    fn: tryCatch(() => exec(`${binary} ${fixture} --iter 1 --ext iteralias`), ''),
    expect: () => existsSync(`${fixture}.iteralias`),
    before: () => () => fs.rmrf(`${fixture}.iteralias`),
    info: '--iter alias works',
  },
  // --verbose_more reports every iteration, plain --verbose only improving ones
  // (incompressible data improves only on iteration 0, so the counts differ)
  {
    fn: tryCatch(
      () =>
        (async () => {
          const dir = mkdtempSync(path.join(os.tmpdir(), 'zopfli-cli-'))
          const f = path.join(dir, 'rand.bin')
          writeFileSync(f, crypto.randomBytes(4096))
          const more = await exec(`${binary} ${f} --verbose_more --iterations 3 --ext vm`, {
            stderrToStdout: true,
          })
          const plain = await exec(`${binary} ${f} --verbose --iterations 3 --ext v`, {
            stderrToStdout: true,
          })
          const count = /** @param {string} s */ s => (s.match(/Iteration \d+:/g) || []).length
          return count(more) >= 3 && count(more) > count(plain)
        })(),
      false,
    ),
    expect: true,
    info: '--verbose_more reports all iteration costs',
  },
  // --help prints usage and exits 0
  {
    fn: async () => {
      const help = await exec(`${binary} --help`)
      return /zopfli/.test(help) && /--iterations/.test(help) && /--verbose_more/.test(help)
    },
    expect: true,
    info: '--help prints usage including --verbose_more',
  },
  // --- file edge cases ---
  {
    info: 'filenames with spaces are handled',
    fn: async () => {
      const input = path.join(dir, 'my file.txt')
      const output = path.join(dir, 'my file.txt.gz')
      writeFileSync(input, 'spacey '.repeat(20))
      await exec(`${binary} "${input}" --iterations 1`)
      return zlib.gunzipSync(readFileSync(output)).equals(Buffer.from('spacey '.repeat(20)))
    },
    expect: true,
  },
  {
    info: 'unicode filenames are handled',
    fn: async () => {
      const input = path.join(dir, 'héllo wörld.txt')
      const output = path.join(dir, 'héllo wörld.txt.gz')
      writeFileSync(input, 'unicode '.repeat(20))
      await exec(`${binary} "${input}" --iterations 1`)
      return existsSync(output)
    },
    expect: true,
  },
  {
    info: 'an empty input file compresses to a valid empty gzip',
    fn: async () => {
      const input = path.join(dir, 'empty.txt')
      const output = path.join(dir, 'empty.txt.gz')
      writeFileSync(input, '')
      await exec(`${binary} ${input} --iterations 1`)
      return zlib.gunzipSync(readFileSync(output)).length === 0
    },
    expect: true,
  },
  {
    after: async () => {
      const gzFile = path.join(process.cwd(), 'test', '.fixtures.gz')
      await fs.rmrf(gzFile)
    },
    fn: tryCatch(async () => {
      const dir = path.join(process.cwd(), 'test', '.fixtures')
      const result = await exec(`${binary} ${dir} --iterations 1`)
      return result
    }),
    expect: is.error,
    info: 'a directory as input fails',
  },
  {
    info: 'an unreadable input file fails',
    fn: tryCatch(async () => {
      const input = path.join(dir, 'unreadable.txt')
      writeFileSync(input, 'secret')
      chmodSync(input, 0)
      try {
        await exec(`${binary} ${input} --iterations 1`)
      } finally {
        chmodSync(input, 0o644)
      }
    }),
    expect: is.error,
  },
  {
    info: 'combined --deflate and --zlib flags: zlib wins',
    fn: async () => {
      const input = path.join(dir, 'both.txt')
      const output = path.join(dir, 'both.txt.zlib')
      writeFileSync(input, 'both '.repeat(20))
      await exec(`${binary} ${input} --deflate --zlib --iterations 1`)
      return zlib.inflateSync(readFileSync(output)).equals(Buffer.from('both '.repeat(20)))
    },
    expect: true,
  },
  {
    info: '--gzip flag produces a valid gzip output file',
    fn: async () => {
      const input = path.join(dir, 'gzflag.txt')
      const output = path.join(dir, 'gzflag.txt.gz')
      writeFileSync(input, 'gzflag '.repeat(20))
      await exec(`${binary} ${input} --gzip --iterations 1`)
      return zlib.gunzipSync(readFileSync(output)).equals(Buffer.from('gzflag '.repeat(20)))
    },
    expect: true,
  },
  {
    info: 're-running over an existing output file replaces it',
    fn: async () => {
      const input = path.join(dir, 'overwrite.txt')
      const output = path.join(dir, 'overwrite.txt.gz')
      writeFileSync(input, 'overwrite '.repeat(20))
      await exec(`${binary} ${input} --iterations 1`)
      await exec(`${binary} ${input} --iterations 2`)
      return zlib.gunzipSync(readFileSync(output)).equals(Buffer.from('overwrite '.repeat(20)))
    },
    expect: true,
  },
]
