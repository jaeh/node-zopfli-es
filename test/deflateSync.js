import fs from 'fs'
import util from 'util'
import zlib from 'zlib'

import { is } from '@magic/test'

import zopfli from '../lib/zopfli.js'

const inflateRaw = util.promisify(zlib.inflateRaw)

const fixture = fs.readFileSync('test/.fixtures/test.js')

export default [
  // {
  //   fn: zopfli.deflateSync(),
  //   expect: t => console.log(t),
  //   info: 'deflate empty arguments returns error',
  // },
  // {
  //   fn: zopfli.deflateSync('string'),
  //   expect: is.buffer,
  //   info: 'deflate string arg returns error',
  // },
  {
    info: 'returns a buffer if called with a buffer',
    fn: zopfli.deflateSync(fixture),
    expect: is.buffer,
  },
  {
    info: 'returns a buffer if called with a string',
    fn: zopfli.deflateSync(fixture.toString()),
    expect: is.buffer,
  },
  {
    info: 'zopfli.deflate called with a string can be inflated using zlib',
    fn: async () =>
      await inflateRaw(/** @type {Buffer} */ (zopfli.deflateSync(fixture.toString()))),
    /** @param {Buffer} t */
    expect: t => fixture.toString() === t.toString(),
  },
  {
    info: 'zopfli.deflate called with a buffer can be inflated using zlib',
    fn: async () => await inflateRaw(/** @type {Buffer} */ (zopfli.deflateSync(fixture))),
    /** @param {Buffer} t */
    expect: t => fixture.toString() === t.toString(),
  },
]
