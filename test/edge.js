import util from 'util'
import zlib from 'zlib'

import { is, tryCatch } from '@magic/test'

import binding from '../lib/binding.js'
import zopfli from '../lib/zopfli.js'

const inflateRaw = util.promisify(zlib.inflateRaw)
const inflate = util.promisify(zlib.inflate)
const gunzip = util.promisify(zlib.gunzip)

const fixture = Buffer.from('edge case fixture '.repeat(50))

export default [
  // Empty buffer
  {
    info: 'compress handles empty buffer via promise',
    fn: zopfli.compress(Buffer.alloc(0)),
    expect: is.buffer,
  },
  {
    info: 'compress empty buffer can be inflated to empty',
    fn: async () => {
      const result = /** @type {Buffer} */ (await zopfli.compress(Buffer.alloc(0)))
      const inflated = await inflateRaw(result)
      return inflated.length === 0
    },
    expect: true,
  },

  // Empty string
  {
    info: 'compress returns error for empty string',
    fn: () => zopfli.compress(''),
    expect: is.error,
  },

  // Single byte
  {
    info: 'compress handles single byte buffer',
    fn: zopfli.compress(Buffer.from('a')),
    expect: is.buffer,
  },
  {
    info: 'compress single byte can be inflated correctly',
    fn: async () => {
      const result = /** @type {Buffer} */ (await zopfli.compress(Buffer.from('a')))
      const inflated = await inflateRaw(result)
      return inflated.toString() === 'a'
    },
    expect: true,
  },

  // Large buffer
  {
    info: 'compress handles large buffer (1MB)',
    fn: () => {
      const largeBuffer = Buffer.alloc(1024 * 1024, 'x')
      return zopfli.compress(largeBuffer)
    },
    expect: is.buffer,
  },
  {
    info: 'compress large buffer can be inflated correctly',
    fn: async () => {
      const largeBuffer = Buffer.alloc(1024 * 1024, 'y')
      const result = /** @type {Buffer} */ (await zopfli.compress(largeBuffer))
      const inflated = await inflateRaw(result)
      return inflated.toString() === largeBuffer.toString()
    },
    expect: true,
  },

  // Binary data
  {
    info: 'compress handles binary data with null bytes',
    fn: () => {
      const binary = Buffer.from([0, 1, 0, 255, 128, 127, 0, 0])
      return zopfli.compress(binary)
    },
    expect: is.buffer,
  },
  {
    info: 'compress binary data with null bytes can be inflated correctly',
    fn: async () => {
      const binary = Buffer.from([0, 1, 0, 255, 128, 127, 0, 0])
      const result = /** @type {Buffer} */ (await zopfli.compress(binary))
      const inflated = await inflateRaw(result)
      return Buffer.compare(inflated, binary) === 0
    },
    expect: true,
  },

  // Unicode string
  {
    info: 'compress handles unicode string',
    fn: () => zopfli.compress('Hello 世界 🌍 مرحبا'),
    expect: is.buffer,
  },
  {
    info: 'compress unicode string can be inflated correctly',
    fn: async () => {
      const unicode = 'Hello 世界 🌍 مرحبا'
      const result = /** @type {Buffer} */ (await zopfli.compress(unicode))
      const inflated = await inflateRaw(result)
      return inflated.toString() === unicode
    },
    expect: true,
  },

  // JSON data
  {
    info: 'compress handles JSON data',
    fn: () => {
      const json = JSON.stringify({ key: 'value', arr: [1, 2, 3], nested: { a: true } })
      return zopfli.compress(json)
    },
    expect: is.buffer,
  },

  // Repeating pattern
  {
    info: 'compress handles repeating patterns efficiently',
    fn: () => {
      const repeating = 'aaaaaaaaaa'.repeat(1000)
      return zopfli.compress(repeating)
    },
    expect: is.buffer,
  },

  // Special characters
  {
    info: 'compress handles special characters',
    fn: () => {
      const special = '!@#$%^&*()_+-=[]{}|;:,.<>?/`~'
      return zopfli.compress(special)
    },
    expect: is.buffer,
  },

  // Newlines and tabs
  {
    info: 'compress handles newlines and tabs',
    fn: () => {
      const text = 'line1\nline2\tline3\r\nline4\n\nline6'
      return zopfli.compress(text)
    },
    expect: is.buffer,
  },
  {
    info: 'compress handles newlines correctly',
    fn: async () => {
      const text = 'line1\nline2\tline3\r\nline4\n\nline6'
      const result = /** @type {Buffer} */ (await zopfli.compress(text))
      const inflated = await inflateRaw(result)
      return inflated.toString() === text
    },
    expect: true,
  },

  // Numbers
  {
    info: 'compress handles numeric string',
    fn: () => zopfli.compress('1234567890'),
    expect: is.buffer,
  },

  // Different encoding (Buffer with encoding)
  {
    info: 'compress handles Buffer with explicit encoding',
    fn: () => {
      const buf = Buffer.from('test', 'utf16le')
      return zopfli.compress(buf)
    },
    expect: is.buffer,
  },
  // --- argument-shape and option edge cases ---
  {
    fn: new Promise(resolve =>
      zopfli.compress(fixture, 'gzip', { numiterations: 1 }, (_err, data) =>
        resolve(/** @type {Buffer} */ (data)),
      ),
    ),
    expect: is.buffer,
    info: 'compress works with the four-argument callback form',
  },
  {
    info: 'large string input roundtrips',
    fn: async () => {
      const input = 'word '.repeat(200000) // ~1 MB string
      const out = await zopfli.gzip(input, { numiterations: 1 })
      return (await gunzip(/** @type {Buffer} */ (out))).toString() === input
    },
    expect: true,
  },
  {
    info: 'unknown option keys are ignored',
    fn: async () => {
      const out = await zopfli.gzip(fixture, { bogus_option: 42, numiterations: 1 })
      return (await gunzip(/** @type {Buffer} */ (out))).equals(fixture)
    },
    expect: true,
  },
  {
    // Deliberately invalid: the native layer must reject it, so bypass the
    // typed Options surface here.
    fn: tryCatch(() =>
      zopfli.gzipSync(
        fixture,
        /** @type {import('../lib/zopfli.js').Options} */ (
          /** @type {unknown} */ ({ verbose: null })
        ),
      ),
    ),
    expect: is.error,
    info: 'null option value is rejected by the native layer',
  },
  {
    info: 'a plain Uint8Array is accepted and compresses correctly',
    fn: () => {
      const input = new Uint8Array([1, 2, 3, 1, 2, 3])
      const out = zopfli.gzipSync(/** @type {Buffer} */ (input))
      return Buffer.compare(zlib.gunzipSync(/** @type {Buffer} */ (out)), Buffer.from(input)) === 0
    },
    expect: true,
  },
  {
    info: 'fractional numiterations is truncated',
    fn: async () => {
      const out = await zopfli.zlib(fixture, { numiterations: 2.5 })
      return (await inflate(/** @type {Buffer} */ (out))).equals(fixture)
    },
    expect: true,
  },
  {
    info: 'numiterations above int32 wraps and is clamped to 1',
    fn: async () => {
      const out = await zopfli.gzip(fixture, { numiterations: 2 ** 31 })
      return (await gunzip(/** @type {Buffer} */ (out))).equals(fixture)
    },
    expect: true,
  },
  // --- empty input per format at the native binding ---
  {
    fn: () =>
      zlib.gunzipSync(binding.deflateSync(Buffer.alloc(0), 'gzip', { numiterations: 1 })).length,
    expect: 0,
    info: 'native empty gzip input roundtrips to empty',
  },
  {
    fn: () =>
      zlib.inflateSync(binding.deflateSync(Buffer.alloc(0), 'zlib', { numiterations: 1 })).length,
    expect: 0,
    info: 'native empty zlib input roundtrips to empty',
  },
  {
    fn: () =>
      zlib.inflateRawSync(binding.deflateSync(Buffer.alloc(0), 'deflate', { numiterations: 1 }))
        .length,
    expect: 0,
    info: 'native empty deflate input roundtrips to empty',
  },
  // --- verbose on the sync API must not hang and must stay valid ---
  {
    info: 'gzipSync with verbose produces valid output',
    fn: async () => {
      const out = zopfli.gzipSync(fixture, { verbose: true, numiterations: 2 })
      return (await gunzip(/** @type {Buffer} */ (out))).equals(fixture)
    },
    expect: true,
  },
  {
    info: 'gzipSync with verbose_more produces valid output',
    fn: async () => {
      const out = zopfli.gzipSync(fixture, { verbose: true, verbose_more: true, numiterations: 2 })
      return (await gunzip(/** @type {Buffer} */ (out))).equals(fixture)
    },
    expect: true,
  },
]
