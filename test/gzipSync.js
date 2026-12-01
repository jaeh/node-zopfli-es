import fs from 'fs'
import util from 'util'
import zlib from 'zlib'

import { is } from '@magic/test'

import zopfli from '../lib/zopfli.js'

const gunzip = util.promisify(zlib.gunzip)

const fixture = fs.readFileSync('test/.fixtures/test.js')

export default [
  { fn: zopfli.gzipSync(), expect: is.error, info: 'empty buffer returns error' },
  { fn: zopfli.gzipSync('string'), expect: is.buffer, info: 'string returns buffer' },
  {
    info: 'returns a buffer if called with a buffer',
    fn: zopfli.gzipSync(fixture),
    expect: is.buffer,
  },
  {
    info: 'returns a buffer if called with a string',
    fn: zopfli.gzipSync(fixture.toString()),
    expect: is.buffer,
  },
  {
    info: 'zopfli.gzip called with a string can be inflated using zlib',
    fn: async () => await gunzip(/** @type {Buffer} */ (zopfli.gzipSync(fixture.toString()))),
    expect: fixture,
  },
  {
    info: 'zopfli.gzip called with a buffer can be inflated using zlib',
    fn: async () => await gunzip(/** @type {Buffer} */ (zopfli.gzipSync(fixture))),
    expect: fixture,
  },
]
