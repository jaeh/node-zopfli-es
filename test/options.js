import fs from 'fs'
import util from 'util'
import zlib from 'zlib'

import zopfli from '../lib/zopfli.js'

const gunzip = util.promisify(zlib.gunzip)

const fixture = fs.readFileSync('test/.fixtures/test.js')

// Compare compression ratio - higher iterations should give smaller or equal size
/** @param {unknown} buf */
const isCompressed = buf => buf instanceof Buffer && buf.length > 0

export default [
  // Default options
  {
    info: 'gzip with default options produces valid output',
    fn: async () => {
      const result = /** @type {Buffer} */ (await zopfli.gzip(fixture))
      const decompressed = await gunzip(result)
      return decompressed.toString() === fixture.toString()
    },
    expect: true,
  },

  // numiterations option
  {
    info: 'gzip with numiterations: 1 works',
    fn: async () => {
      const result = /** @type {Buffer} */ (await zopfli.gzip(fixture, { numiterations: 1 }))
      return isCompressed(result)
    },
    expect: true,
  },
  {
    info: 'gzip with numiterations: 50 works',
    fn: async () => {
      const result = /** @type {Buffer} */ (await zopfli.gzip(fixture, { numiterations: 50 }))
      return isCompressed(result)
    },
    expect: true,
  },
  {
    info: 'deflateSync with numiterations option works',
    fn: () => {
      const result = zopfli.deflateSync(fixture, { numiterations: 25 })
      return isCompressed(result)
    },
    expect: true,
  },

  // blocksplitting option
  {
    info: 'gzip with blocksplitting: true works',
    fn: async () => {
      const result = /** @type {Buffer} */ (await zopfli.gzip(fixture, { blocksplitting: true }))
      return isCompressed(result)
    },
    expect: true,
  },
  {
    info: 'gzip with blocksplitting: false works',
    fn: async () => {
      const result = /** @type {Buffer} */ (await zopfli.gzip(fixture, { blocksplitting: false }))
      return isCompressed(result)
    },
    expect: true,
  },

  // blocksplittingmax option
  {
    info: 'gzip with blocksplittingmax: 0 works',
    fn: async () => {
      const result = /** @type {Buffer} */ (await zopfli.gzip(fixture, { blocksplittingmax: 0 }))
      return isCompressed(result)
    },
    expect: true,
  },
  {
    info: 'gzip with blocksplittingmax: 100 works',
    fn: async () => {
      const result = /** @type {Buffer} */ (await zopfli.gzip(fixture, { blocksplittingmax: 100 }))
      return isCompressed(result)
    },
    expect: true,
  },

  // blocksplittinglast option
  {
    info: 'gzip with blocksplittinglast: true works',
    fn: async () => {
      const result = /** @type {Buffer} */ (
        await zopfli.gzip(fixture, { blocksplittinglast: true })
      )
      return isCompressed(result)
    },
    expect: true,
  },

  // Combined options
  {
    info: 'gzip with multiple custom options produces valid output',
    fn: async () => {
      const result = /** @type {Buffer} */ (
        await zopfli.gzip(fixture, {
          numiterations: 10,
          blocksplitting: true,
          blocksplittingmax: 10,
          blocksplittinglast: false,
        })
      )
      const decompressed = await gunzip(result)
      return decompressed.toString() === fixture.toString()
    },
    expect: true,
  },

  // zlib with options
  {
    info: 'zlib with custom options works',
    fn: async () => {
      const result = /** @type {Buffer} */ (await zopfli.zlib(fixture, { numiterations: 5 }))
      return isCompressed(result)
    },
    expect: true,
  },

  // deflate with options
  {
    info: 'deflate with custom options works',
    fn: async () => {
      const result = /** @type {Buffer} */ (await zopfli.deflate(fixture, { numiterations: 5 }))
      return isCompressed(result)
    },
    expect: true,
  },

  // verbose option (should not break anything)
  {
    info: 'gzip with verbose: true works',
    fn: async () => {
      const result = /** @type {Buffer} */ (await zopfli.gzip(fixture, { verbose: true }))
      return isCompressed(result)
    },
    expect: true,
  },
  {
    info: 'gzip with verbose_more: true works',
    fn: async () => {
      const result = /** @type {Buffer} */ (await zopfli.gzip(fixture, { verbose_more: true }))
      return isCompressed(result)
    },
    expect: true,
  },
]
