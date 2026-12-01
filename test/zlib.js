import fs from 'fs'
import util from 'util'
import zlib from 'zlib'

import { is } from '@magic/test'

import zopfli from '../lib/zopfli.js'

const inflate = util.promisify(zlib.inflate)

const fixture = fs.readFileSync('test/.fixtures/test.js')

export default [
  { fn: zopfli.zlib(), expect: is.error, info: 'zlib without arguments returns error' },
  {
    info: 'zopfli.zlib returns buffer',
    fn: zopfli.zlib(fixture),
    expect: is.buffer,
  },
  {
    info: 'zopfli.zlib result can be zlib.inflated',
    fn: async () => {
      const res = await inflate(/** @type {Buffer} */ (await zopfli.zlib(fixture)))
      return res.toString()
    },
    expect: fixture.toString(),
  },
  {
    info: 'zopfli.zlibSync result is equal to zopfli.zlib',
    fn: async () => {
      const res = await inflate(/** @type {Buffer} */ (await zopfli.zlib(fixture)))
      return res.toString()
    },
    /** @param {string} t */
    expect: async t => {
      const fixed = await inflate(/** @type {Buffer} */ (zopfli.zlibSync(fixture)))
      return t.toString() === fixed.toString()
    },
  },
]
