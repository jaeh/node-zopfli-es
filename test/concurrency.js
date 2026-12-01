'use strict'

import fs from 'fs'
import os from 'os'
import path from 'path'
import util from 'util'
import zlib from 'zlib'

import { exec } from '@magic/cli'
import { tryCatch } from '@magic/test'

import zopfli from '../lib/zopfli.js'

const gunzip = util.promisify(zlib.gunzip)

const binary = `node ${path.join(process.cwd(), 'bin', 'zopfli.js')}`

/**
 * Create two unique files in a temp dir, return their paths.
 * @param {string} a
 * @param {string} b
 */
const makeFiles = (a, b) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zopfli-conc-'))
  const f1 = path.join(dir, 'a.txt')
  const f2 = path.join(dir, 'b.txt')
  fs.writeFileSync(f1, a)
  fs.writeFileSync(f2, b)
  return [f1, f2]
}

export default [
  // Two concurrent async compressions
  {
    info: 'parallel async compressions both succeed',
    fn: async () => {
      const a = Buffer.from('alpha alpha alpha '.repeat(100))
      const b = Buffer.from('beta beta '.repeat(150))
      const [ra, rb] = await Promise.all([zopfli.gzip(a), zopfli.gzip(b)])
      const [ba, bb] = await Promise.all([
        gunzip(/** @type {Buffer} */ (ra)),
        gunzip(/** @type {Buffer} */ (rb)),
      ])
      return ba.equals(a) && bb.equals(b)
    },
    expect: true,
  },
  // Many concurrent sync compressions (worker pool saturation)
  {
    info: '10 concurrent async compressions all succeed',
    fn: async () => {
      const jobs = Array.from({ length: 10 }, (_, i) =>
        zopfli.gzip(Buffer.from(`job ${i} payload payload payload `.repeat(50))),
      )
      const results = await Promise.all(jobs)
      return results.every(r => Buffer.isBuffer(r) && r.length > 0)
    },
    expect: true,
  },
  // CLI: multiple files in one invocation (Promise.all mapper path)
  {
    fn: async () => {
      const [f1, f2] = makeFiles(
        'one one one one one one one one one one '.repeat(50),
        'two two two '.repeat(80),
      )
      await exec(`${binary} ${f1} ${f2} --iterations 1`)
      return fs.existsSync(f1 + '.gz') && fs.existsSync(f2 + '.gz')
    },
    expect: true,
    info: 'CLI compresses multiple files in one invocation',
  },
  // CLI: multiple files with verbose — both files must be reported
  {
    fn: tryCatch(
      () =>
        (async () => {
          const [f1, f2] = makeFiles('three three three '.repeat(60), 'four four '.repeat(100))
          return await exec(`${binary} ${f1} ${f2} --verbose --iterations 1`, {
            stderrToStdout: true,
          })
        })(),
      '',
    ),
    /** @param {unknown} out */
    expect: out => {
      if (typeof out !== 'string') {
        return false
      }
      const gzipLines = out.match(/Original Size: \d+, Gzip: \d+/g) || []
      return gzipLines.length === 2
    },
    info: 'CLI verbose with multiple files reports a summary per file',
  },
]
