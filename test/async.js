import util from 'util'
import zlib from 'zlib'

import { is, tryCatch } from '@magic/test'

import zopfli from '../lib/zopfli.js'

const inflateRaw = util.promisify(zlib.inflateRaw)
const inflate = util.promisify(zlib.inflate)
const gunzip = util.promisify(zlib.gunzip)

const fixture = Buffer.from('test data for async testing')

export default [
  // Promise rejection for empty input
  {
    info: 'gzip promise rejects for empty input',
    fn: () => zopfli.gzip(),
    expect: is.error,
  },
  {
    info: 'zlib promise rejects for empty input',
    fn: () => zopfli.zlib(),
    expect: is.error,
  },
  {
    info: 'deflate promise rejects for empty input',
    fn: () => zopfli.deflate(),
    expect: is.error,
  },

  // Callback error handling
  {
    info: 'gzip callback receives error for empty input',
    /** @param {unknown} cb */
    fn: cb => zopfli.gzip(/** @type {Buffer} */ (cb)),
    expect: is.error,
    before: () => {
      /** @param {(...args: unknown[]) => unknown} cb */
      return cb => cb('should be called with error')
    },
  },
  {
    info: 'zlib callback receives error for empty input',
    /** @param {unknown} cb */
    fn: cb => zopfli.zlib(/** @type {Buffer} */ (cb)),
    expect: is.error,
    before: () => {
      /** @param {(...args: unknown[]) => unknown} cb */
      return cb => cb('should be called with error')
    },
  },
  {
    info: 'deflate callback receives error for empty input',
    /** @param {unknown} cb */
    fn: cb => zopfli.deflate(/** @type {Buffer} */ (cb)),
    expect: is.error,
    before: () => {
      /** @param {(...args: unknown[]) => unknown} cb */
      return cb => cb('should be called with error')
    },
  },

  // Promise success
  {
    info: 'gzip promise resolves successfully',
    fn: async () => await zopfli.gzip(fixture),
    expect: is.buffer,
  },
  {
    info: 'zlib promise resolves successfully',
    fn: async () => await zopfli.zlib(fixture),
    expect: is.buffer,
  },
  {
    info: 'deflate promise resolves successfully',
    fn: async () => await zopfli.deflate(fixture),
    expect: is.buffer,
  },

  // Promise output correctness
  {
    info: 'gzip promise output can be decompressed',
    fn: async () => {
      const compressed = /** @type {Buffer} */ (await zopfli.gzip(fixture))
      const decompressed = await gunzip(compressed)
      return decompressed.toString() === fixture.toString()
    },
    expect: true,
  },
  {
    info: 'zlib promise output can be decompressed',
    fn: async () => {
      const compressed = /** @type {Buffer} */ (await zopfli.zlib(fixture))
      const decompressed = await inflate(compressed)
      return decompressed.toString() === fixture.toString()
    },
    expect: true,
  },
  {
    info: 'deflate promise output can be decompressed',
    fn: async () => {
      const compressed = /** @type {Buffer} */ (await zopfli.deflate(fixture))
      const decompressed = await inflateRaw(compressed)
      return decompressed.toString() === fixture.toString()
    },
    expect: true,
  },

  // Callback success
  {
    info: 'gzip callback receives buffer on success',
    fn: new Promise(r => zopfli.gzip(fixture, (_e, d) => r(d))),
    expect: is.buffer,
  },
  {
    info: 'zlib callback receives buffer on success',
    fn: new Promise(r => zopfli.zlib(fixture, (_e, d) => r(d))),
    expect: is.buffer,
  },
  {
    info: 'deflate callback receives buffer on success',
    fn: new Promise(r => zopfli.deflate(fixture, (_e, d) => r(d))),
    expect: is.buffer,
  },

  // Callback with options
  {
    info: 'gzip callback works with options as third arg',
    fn: new Promise(r => zopfli.gzip(fixture, { numiterations: 5 }, (_e, d) => r(d))),
    expect: is.buffer,
  },
  {
    info: 'zlib callback works with options as third arg',
    fn: new Promise(r => zopfli.zlib(fixture, { numiterations: 5 }, (_e, d) => r(d))),
    expect: is.buffer,
  },
  {
    info: 'deflate callback works with options as third arg',
    fn: new Promise(r => zopfli.deflate(fixture, { numiterations: 5 }, (_e, d) => r(d))),
    expect: is.buffer,
  },

  // tryCatch with async
  {
    info: 'tryCatch catches gzip error',
    fn: async () => {
      const result = await tryCatch(
        /** @type {() => unknown} */ (/** @type {unknown} */ (zopfli.gzip())),
      )()
      return result instanceof Error
    },
    expect: true,
  },
  {
    info: 'tryCatch catches zlib error',
    fn: async () => {
      const result = await tryCatch(
        /** @type {() => unknown} */ (/** @type {unknown} */ (zopfli.zlib())),
      )()
      return result instanceof Error
    },
    expect: true,
  },
  {
    info: 'tryCatch catches deflate error',
    fn: async () => {
      const result = await tryCatch(
        /** @type {() => unknown} */ (/** @type {unknown} */ (zopfli.deflate())),
      )()
      return result instanceof Error
    },
    expect: true,
  },

  // Multiple async calls in parallel
  {
    info: 'multiple async calls can run in parallel',
    fn: async () => {
      const [g, z, d] = await Promise.all([
        zopfli.gzip(fixture),
        zopfli.zlib(fixture),
        zopfli.deflate(fixture),
      ])
      return is.buffer(g) && is.buffer(z) && is.buffer(d)
    },
    expect: true,
  },
]
