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

/* Internal implementations.
 *
 * Deliberately untyped: the public statics below carry the overload
 * signatures, and the wrappers must not run into overload-resolution
 * friction when forwarding to compress. */

/**
 * @param {Buffer | string} [buffer]
 * @param {'deflate' | 'gzip' | 'zlib' | DeflateCallback} [type]
 * @param {Options | DeflateCallback} [options]
 * @param {DeflateCallback} [cb]
 */
const compressImpl = (buffer, type = 'deflate', options = {}, cb) => {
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
 * @param {string} [type]
 * @param {Options} [options]
 */
const compressSyncImpl = (buffer, type, options) => {
  if (!buffer) {
    return new Error('No bufferable argument provided')
  }

  let input = buffer
  if (typeof input === 'string') {
    input = Buffer.from(input, 'utf8')
  }

  return zopfli.deflateSync(input, /** @type {string} */ (type), /** @type {Options} */ (options))
}

class Zopfli extends stream.Transform {
  /**
   * @param {'deflate' | 'gzip' | 'zlib'} [format]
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

  /* Stream */

  /** @param {Options} [options] */
  static createGzip(options = {}) {
    return new Zopfli('gzip', options)
  }

  /** @param {Options} [options] */
  static createZlib(options = {}) {
    return new Zopfli('zlib', options)
  }

  /** @param {Options} [options] */
  static createDeflate(options = {}) {
    return new Zopfli('deflate', options)
  }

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
  static pngcompress(input, output, options = {}) {
    return zopfli.pngcompress(input, output, options)
  }

  /* Buffer */

  /**
   * Compress a buffer (or string) asynchronously.
   *
   * Note: with a falsy input the runtime returns an `Error` object
   * (backwards-compatible behaviour, modelled by the final overload);
   * see README.
   *
   * @overload
   * @param {Buffer | string} buffer
   * @param {'deflate' | 'gzip' | 'zlib'} format
   * @param {Options} options
   * @param {DeflateCallback} callback
   * @returns {void}
   */
  /**
   * @overload
   * @param {Buffer | string} buffer
   * @param {'deflate' | 'gzip' | 'zlib'} format
   * @param {DeflateCallback} callback
   * @returns {void}
   */
  /**
   * @overload
   * @param {Buffer | string} buffer
   * @param {DeflateCallback} callback
   * @returns {void}
   */
  /**
   * @overload
   * @param {Buffer | string} buffer
   * @param {'deflate' | 'gzip' | 'zlib'} format
   * @param {Options} [options]
   * @returns {Promise<Buffer | null>}
   */
  /**
   * @overload
   * @param {Buffer | string} buffer
   * @param {'deflate' | 'gzip' | 'zlib'} [format]
   * @returns {Promise<Buffer | null>}
   */
  /**
   * @overload
   * @param {Buffer | string} buffer
   * @returns {Promise<Buffer | null>}
   */
  /**
   * @overload
   * @returns {Error}
   */
  /**
   * @param {Buffer | string} [buffer]
   * @param {'deflate' | 'gzip' | 'zlib' | DeflateCallback} [type]
   * @param {Options | DeflateCallback} [options]
   * @param {DeflateCallback} [cb]
   * @returns {void | Promise<Buffer | null> | Error}
   */
  static compress(buffer, type = 'deflate', options = {}, cb) {
    return compressImpl(buffer, type, options, cb)
  }

  /**
   * @overload
   * @param {Buffer | string} buffer
   * @param {Options} options
   * @param {DeflateCallback} callback
   * @returns {void}
   */
  /**
   * @overload
   * @param {Buffer | string} buffer
   * @param {DeflateCallback} callback
   * @returns {void}
   */
  /**
   * @overload
   * @param {Buffer | string} buffer
   * @param {Options} [options]
   * @returns {Promise<Buffer | null>}
   */
  /**
   * @overload
   * @returns {Error}
   */
  /**
   * @param {Buffer | string} [buffer]
   * @param {Options | DeflateCallback} [options]
   * @param {DeflateCallback} [cb]
   * @returns {void | Promise<Buffer | null> | Error}
   */
  static gzip(buffer, options = {}, cb) {
    return compressImpl(buffer, 'gzip', options, cb)
  }

  /**
   * @overload
   * @param {Buffer | string} buffer
   * @param {Options} options
   * @param {DeflateCallback} callback
   * @returns {void}
   */
  /**
   * @overload
   * @param {Buffer | string} buffer
   * @param {DeflateCallback} callback
   * @returns {void}
   */
  /**
   * @overload
   * @param {Buffer | string} buffer
   * @param {Options} [options]
   * @returns {Promise<Buffer | null>}
   */
  /**
   * @overload
   * @returns {Error}
   */
  /**
   * @param {Buffer | string} [buffer]
   * @param {Options | DeflateCallback} [options]
   * @param {DeflateCallback} [cb]
   * @returns {void | Promise<Buffer | null> | Error}
   */
  static zlib(buffer, options = {}, cb) {
    return compressImpl(buffer, 'zlib', options, cb)
  }

  /**
   * @overload
   * @param {Buffer | string} buffer
   * @param {Options} options
   * @param {DeflateCallback} callback
   * @returns {void}
   */
  /**
   * @overload
   * @param {Buffer | string} buffer
   * @param {DeflateCallback} callback
   * @returns {void}
   */
  /**
   * @overload
   * @param {Buffer | string} buffer
   * @param {Options} [options]
   * @returns {Promise<Buffer | null>}
   */
  /**
   * @overload
   * @returns {Error}
   */
  /**
   * @param {Buffer | string} [buffer]
   * @param {Options | DeflateCallback} [options]
   * @param {DeflateCallback} [cb]
   * @returns {void | Promise<Buffer | null> | Error}
   */
  static deflate(buffer, options = {}, cb) {
    return compressImpl(buffer, 'deflate', options, cb)
  }

  /* Sync buffer */

  /**
   * @param {Buffer | string} [buffer]
   * @param {Options} [options]
   * @returns {Buffer | Error}
   */
  static gzipSync(buffer, options = {}) {
    return compressSyncImpl(buffer, 'gzip', options)
  }

  /**
   * @param {Buffer | string} [buffer]
   * @param {Options} [options]
   * @returns {Buffer | Error}
   */
  static zlibSync(buffer, options = {}) {
    return compressSyncImpl(buffer, 'zlib', options)
  }

  /**
   * @param {Buffer | string} [buffer]
   * @param {Options} [options]
   * @returns {Buffer | Error}
   */
  static deflateSync(buffer, options = {}) {
    return compressSyncImpl(buffer, 'deflate', options)
  }
}

export { Zopfli }

export default Zopfli
