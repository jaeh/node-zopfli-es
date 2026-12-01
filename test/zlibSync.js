import fs from 'fs'
import util from 'util'
import zlib from 'zlib'

import { is } from '@magic/test'

import zopfli from '../lib/zopfli.js'

const inflate = util.promisify(zlib.inflate)

const fixture = fs.readFileSync('test/.fixtures/test.js')

export default [
  { fn: zopfli.zlibSync(), expect: is.error, info: 'empty buffer returns error' },
  {
    info: 'buffer arg returns buffer',
    fn: zopfli.zlibSync(fixture),
    expect: is.buffer,
  },
  {
    info: 'string arg returns buffer',
    fn: zopfli.zlibSync(fixture.toString()),
    expect: is.buffer,
  },
  {
    info: 'result can be zlib.inflated',
    fn: async () => {
      const res = await inflate(/** @type {Buffer} */ (zopfli.zlibSync(fixture)))
      return res.toString()
    },
    expect: fixture.toString(),
  },
  {
    info: 'zopfli.zlibSync result is equal to zopfli.zlib',
    fn: async () => {
      const res = await inflate(/** @type {Buffer} */ (zopfli.zlibSync(fixture)))
      return res.toString()
    },
    /** @param {string} t */
    expect: async t => {
      const fixed = await inflate(/** @type {Buffer} */ (await zopfli.zlib(fixture)))
      return t.toString() === fixed.toString()
    },
  },
]
