'use strict'

import util from 'util'
import zlib from 'zlib'

import { is } from '@magic/test'

import zopfli from '../lib/zopfli.js'

const inflateRaw = util.promisify(zlib.inflateRaw)
const inflate = util.promisify(zlib.inflate)
const gunzip = util.promisify(zlib.gunzip)

/** @type {Record<string, [typeof zopfli.deflate, (data: Buffer) => Promise<Buffer>]>} */
const formats = {
  deflate: [zopfli.deflate, inflateRaw],
  zlib: [zopfli.zlib, inflate],
  gzip: [zopfli.gzip, gunzip],
}

/**
 * Compress data with the given format and verify a lossless roundtrip.
 * @param {Buffer} data
 * @param {'deflate' | 'zlib' | 'gzip'} format
 * @param {Record<string, unknown>} [options]
 */
const roundtrip = async (data, format, options) => {
  const [compress, decompress] = formats[format]
  const out = /** @type {Buffer} */ (await compress(data, options || { numiterations: 1 }))
  const back = await decompress(out)
  return Buffer.compare(back, data) === 0
}

const allBytes = Buffer.from(Array.from({ length: 256 }, (_, i) => i))

export default [
  // Deflate block-boundary sizes
  {
    info: '2-byte buffer roundtrips (gzip)',
    fn: () => roundtrip(Buffer.from([1, 2]), 'gzip'),
    expect: true,
  },
  {
    info: '3-byte buffer roundtrips (zlib) — minimum deflate match length',
    fn: () => roundtrip(Buffer.from([7, 7, 7]), 'zlib'),
    expect: true,
  },
  {
    info: '65535-byte buffer roundtrips (stored block boundary)',
    fn: () => roundtrip(Buffer.alloc(65535, 0x41), 'gzip'),
    expect: true,
  },
  {
    info: '65536-byte buffer roundtrips (stored block boundary + 1)',
    fn: () => roundtrip(Buffer.alloc(65536, 0x42), 'gzip'),
    expect: true,
  },
  {
    info: '131072-byte incompressible buffer roundtrips (multi stored block)',
    fn: () => {
      const data = Buffer.alloc(131072)
      for (let i = 0; i < data.length; i++) {
        data[i] = (i * 7919) & 0xff
      }
      return roundtrip(data, 'deflate')
    },
    expect: true,
  },
  {
    info: 'all 256 byte values roundtrip',
    fn: () => roundtrip(allBytes, 'zlib'),
    expect: true,
  },
  // Option extremes
  {
    info: 'numiterations: 0 still produces valid output',
    fn: () =>
      roundtrip(Buffer.from('repeat repeat repeat '.repeat(50)), 'gzip', { numiterations: 0 }),
    expect: true,
  },
  {
    info: 'numiterations: 100 works',
    fn: () => roundtrip(Buffer.from('zopfli '.repeat(100)), 'gzip', { numiterations: 100 }),
    expect: true,
  },
  {
    info: 'blocksplitting: false works',
    fn: () =>
      roundtrip(Buffer.from('abc def ghi jkl mno pqr stu vwx yz0123456789'.repeat(100)), 'gzip', {
        blocksplitting: false,
        numiterations: 1,
      }),
    expect: true,
  },
  {
    info: 'blocksplittinglast: true works',
    fn: () =>
      roundtrip(Buffer.from('boundary boundary boundary '.repeat(100)), 'gzip', {
        blocksplittinglast: true,
        numiterations: 1,
      }),
    expect: true,
  },
  {
    info: 'blocksplittingmax: 0 (unlimited blocks) works on small input',
    fn: () =>
      roundtrip(Buffer.from('ab cd ef'.repeat(100)), 'gzip', {
        blocksplitting: true,
        blocksplittingmax: 0,
        numiterations: 1,
      }),
    expect: true,
  },
  {
    info: 'blocksplittingmax: 1 works',
    fn: () =>
      roundtrip(Buffer.from('single block '.repeat(100)), 'gzip', {
        blocksplittingmax: 1,
        numiterations: 1,
      }),
    expect: true,
  },
  // Sync API edge cases
  {
    info: 'gzipSync returns an Error (not a throw) for empty string',
    fn: () => zopfli.gzipSync(''),
    expect: is.error,
  },
  {
    info: 'deflateSync returns an Error (not a throw) for undefined input',
    fn: () => zopfli.deflateSync(undefined),
    expect: is.error,
  },
  {
    info: 'zlibSync returns an Error (not a throw) for a falsy non-string input',
    fn: () => zopfli.zlibSync(/** @type {any} */ (null)),
    expect: is.error,
  },
  {
    info: 'gzipSync compresses a string input',
    fn: async () => {
      const out = /** @type {Buffer} */ (zopfli.gzipSync('string input string input'))
      const back = await gunzip(out)
      return back.toString() === 'string input string input'
    },
    expect: true,
  },
]
