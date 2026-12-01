import fs from 'fs'
import util from 'util'
import zlib from 'zlib'

import { is } from '@magic/test'

import zopfli from '../lib/zopfli.js'

const inflateRaw = util.promisify(zlib.inflateRaw)
const inflate = util.promisify(zlib.inflate)
const gunzip = util.promisify(zlib.gunzip)

const fixture = fs.readFileSync('test/.fixtures/test.js')

export default [
  {
    fn: zopfli.compress(),
    expect: is.error,
    info: 'empty arguments return error',
  },
  {
    fn: zopfli.compress(fixture),
    expect: is.buffer,
    info: 'buffer argument returns buffer',
  },
  {
    fn: zopfli.compress(fixture),
    expect: zopfli.compress(fixture),
    info: 'two equal buffers stay equal',
  },
  {
    info: 'type = "gzip" is honored',
    fn: async () => await gunzip(/** @type {Buffer} */ (await zopfli.compress(fixture, 'gzip'))),
    expect: fixture,
  },
  {
    info: 'type = "deflate" is honored',
    fn: async () =>
      await inflateRaw(/** @type {Buffer} */ (await zopfli.compress(fixture, 'deflate'))),
    expect: fixture,
  },
  {
    info: 'type = "zlib" is honored',
    fn: async () => await inflate(/** @type {Buffer} */ (await zopfli.compress(fixture, 'zlib'))),
    expect: fixture,
  },
  {
    info: 'type = "deflate" is default',
    fn: async () => await inflateRaw(/** @type {Buffer} */ (await zopfli.compress(fixture))),
    expect: fixture,
  },
  {
    info: 'callback works as second argument',
    fn: new Promise(r => zopfli.compress(fixture, (_err, data) => r(data))),
    expect: is.buffer,
  },
  {
    info: 'callback works as third argument',
    fn: new Promise(r => zopfli.compress(fixture, 'zlib', (_err, data) => r(data))),
    expect: is.buffer,
  },
  {
    info: 'callback works as fourth argument',
    fn: new Promise(r => zopfli.compress(fixture, 'zlib', (_err, data) => r(data))),
    expect: is.buffer,
  },
  {
    info: 'callback returns correct values',
    fn: new Promise(r => zopfli.compress(fixture, 'zlib', (_err, data) => r(data))),
    expect: is.buffer,
  },
]
