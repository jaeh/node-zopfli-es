'use strict'

import stream from 'stream'

import zopfli from './binding.js'

/** @typedef {((err: Error | null, data: Buffer | null) => void)} DeflateCallback */
/**
 * @typedef {{
 *   verbose?: boolean,
 *   verbose_more?: boolean,
 *   numiterations?: number,
 *   blocksplitting?: boolean,
 *   blocksplittinglast?: boolean,
 *   blocksplittingmax?: number,
 *   [key: string]: unknown
 * }} Options
 */

/* Streaming part */
/**
 * Default zopfli options. Exported so the CLIs can build on them.
 */
export const defaultOptions = Object.freeze({
  verbose: false,
  verbose_more: false,
  numiterations: 15,
  blocksplitting: true,
  blocksplittinglast: false,
  blocksplittingmax: 15,
})

export default class Zopfli extends stream.Transform {
  /**
   * @param {string} [format]
   * @param {Options} [options]
   */
  constructor(format = 'deflate', options) {
    super()
    /** @type {string} */
    this.format = format
    /** @type {Options} */
    this.options = Object.assign({}, defaultOptions, options)
    /** @type {Buffer[]} */
    this.in = []
  }

  /**
   * @param {Buffer} chunk
   * @param {string} _encoding
   * @param {() => void} done
   */
  _transform(chunk, _encoding, done) {
    // Collect chunks and concat once in _flush: concatenating per chunk is
    // O(n²) for many small chunks.
    this.in.push(chunk)
    done()
  }

  /**
   * @param {(err?: Error | null) => void} done
   */
  _flush(done) {
    const input = Buffer.concat(this.in)
    this.in = []
    zopfli.deflate(input, this.format, this.options, (err, outbuf) => {
      if (err) {
        done(err)
      } else {
        this.push(outbuf)
        done()
      }
    })
  }
}

/* Stream */
/** @param {Options} [options] */
Zopfli.createGzip = (options = {}) => new Zopfli('gzip', options)

/** @param {Options} [options] */
Zopfli.createZlib = (options = {}) => new Zopfli('zlib', options)

/** @param {Options} [options] */
Zopfli.createDeflate = (options = {}) => new Zopfli('deflate', options)

/* PNG */
// Native pngcompress(inputFile, outputFile, options) — synchronous, returns error code (0 = success).
// Options must be numbers (lossy_transparent, lossy_8bit, auto_filter_strategy, use_zopfli,
// num_iterations, num_iterations_large), an array of strings (filter_strategies), or a string
// (block_split_strategy — kept for backwards compatibility, zopflipng never uses it).
/**
 * @param {string} input
 * @param {string} output
 * @param {Options} [options]
 * @returns {number}
 */
Zopfli.pngcompress = (input, output, options = {}) => zopfli.pngcompress(input, output, options)

/* Buffer */
/**
 * Compress a buffer (or string) asynchronously.
 * @param {Buffer | string} [buffer]
 * @param {string | DeflateCallback} [type]
 * @param {Options | DeflateCallback} [options]
 * @param {DeflateCallback} [cb]
 * @returns {Error | Promise<Buffer | null> | undefined}
 */
Zopfli.compress = (buffer, type = 'deflate', options = {}, cb) => {
  if (!buffer) {
    return new Error('No bufferable argument provided')
  }

  let input = buffer
  if (typeof input === 'string') {
    input = Buffer.from(input, 'utf8')
  }

  /** @type {DeflateCallback | undefined} */
  let callback = cb
  /** @type {string} */
  let format = /** @type {string} */ (type)
  /** @type {Options} */
  let opts = /** @type {Options} */ (options)

  if (callback === undefined) {
    if (typeof options === 'function') {
      callback = options
      opts = {}
    } else if (typeof type === 'function') {
      callback = type
      format = 'deflate'
    }
  }

  if (typeof callback === 'function') {
    zopfli.deflate(input, format, opts, callback)
  } else {
    return new Promise((res, rej) => {
      zopfli.deflate(input, format, opts, (err, data) => {
        if (err) {
          rej(err)
        } else {
          res(data)
        }
      })
    })
  }
}

/**
 * @param {Buffer | string} [buffer]
 * @param {Options | DeflateCallback} [options]
 * @param {DeflateCallback} [cb]
 * @returns {Error | Promise<Buffer | null> | undefined}
 */
Zopfli.gzip = (buffer, options = {}, cb) => Zopfli.compress(buffer, 'gzip', options, cb)

/**
 * @param {Buffer | string} [buffer]
 * @param {Options | DeflateCallback} [options]
 * @param {DeflateCallback} [cb]
 * @returns {Error | Promise<Buffer | null> | undefined}
 */
Zopfli.zlib = (buffer, options = {}, cb) => Zopfli.compress(buffer, 'zlib', options, cb)

/**
 * @param {Buffer | string} [buffer]
 * @param {Options | DeflateCallback} [options]
 * @param {DeflateCallback} [cb]
 * @returns {Error | Promise<Buffer | null> | undefined}
 */
Zopfli.deflate = (buffer, options = {}, cb) => Zopfli.compress(buffer, 'deflate', options, cb)

/* Sync buffer */
/**
 * @param {Buffer | string} [buffer]
 * @param {string} [type]
 * @param {Options} [options]
 * @returns {Buffer | Error}
 */
const deflateSync = (buffer, type, options) => {
  if (!buffer) {
    return new Error('No bufferable argument provided')
  }

  let input = buffer
  if (typeof input === 'string') {
    input = Buffer.from(input, 'utf8')
  }

  return zopfli.deflateSync(input, /** @type {string} */ (type), /** @type {Options} */ (options))
}

/**
 * @param {Buffer | string} [buffer]
 * @param {Options} [options]
 * @returns {Buffer | Error}
 */
Zopfli.gzipSync = (buffer, options = {}) => deflateSync(buffer, 'gzip', options)

/**
 * @param {Buffer | string} [buffer]
 * @param {Options} [options]
 * @returns {Buffer | Error}
 */
Zopfli.zlibSync = (buffer, options = {}) => deflateSync(buffer, 'zlib', options)

/**
 * @param {Buffer | string} [buffer]
 * @param {Options} [options]
 * @returns {Buffer | Error}
 */
Zopfli.deflateSync = (buffer, options = {}) => deflateSync(buffer, 'deflate', options)
