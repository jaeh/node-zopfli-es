import util from 'util'
import zlib from 'zlib'

import { is } from '@magic/test'

import zopfli from '../lib/zopfli.js'

const inflateRaw = util.promisify(zlib.inflateRaw)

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
]
