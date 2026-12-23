'use strict'

import { is } from '@magic/test'

import binding from '../lib/binding.js'
import zopfli from '../lib/zopfli.js'

const fixture = Buffer.from('hello zopfli '.repeat(10))

const originalDeflate = binding.deflate

/** Restore the native deflate after each test (runs as post-test cleanup). */
const restore = () => {
  binding.deflate = originalDeflate
}

/**
 * Replace native deflate with a callback that always errors.
 * @param {string} message
 */
const failDeflate =
  message =>
  /**
   * @param {Buffer} _buffer
   * @param {string} _type
   * @param {Record<string, unknown>} _options
   * @param {(err: Error | null, out: Buffer | null) => void} cb
   */
  (_buffer, _type, _options, cb) =>
    cb(new Error(message), null)

export default [
  {
    info: 'zopfli.gzip rejects when native deflate errors',
    before: () => restore,
    fn: async () => {
      binding.deflate = failDeflate('compress boom')
      try {
        await zopfli.gzip(fixture)
        return null
      } catch (e) {
        return e
      }
    },
    expect: is.error,
  },
  {
    info: 'stream emits error when native deflate errors on flush',
    before: () => restore,
    fn: async () => {
      binding.deflate = failDeflate('flush boom')
      const gzip = zopfli.createGzip()
      const result = await new Promise(resolve => {
        gzip.on('error', resolve)
        gzip.on('end', () => resolve(null))
        gzip.end(fixture)
      })
      return result
    },
    expect: is.error,
  },
  {
    // Exact repro from github issue #8: a throwing Proxy get trap on the
    // options object must reject the promise, not SIGABRT the process.
    info: 'throwing Proxy options reject the promise (issue #8 repro)',
    fn: async () => {
      const options = new Proxy(
        {},
        {
          has: (_t, k) => k === 'verbose',
          get: (_t, k) => {
            if (k === 'verbose') {
              throw new Error('boom')
            }
            return undefined
          },
        },
      )
      try {
        await zopfli.gzip(
          fixture,
          /** @type {import('../lib/zopfli.js').Options} */ (
            /** @type {unknown} */ (options)
          ),
        )
        return null
      } catch (e) {
        return e
      }
    },
    expect: is.error,
  },
]
