/**
 * Type declaration for the compiled native binding (zopfli.node).
 * The `.node` file is a N-API addon; this describes its exported surface.
 */

/** @callback DeflateCallback */
/** @param {Error | null} err */
/** @param {Buffer | null} out */

declare const zopfli: {
  /**
   * Asynchronous deflate/gzip/zlib compression.
   * @param {Buffer} input
   * @param {string} format 'deflate' | 'gzip' | 'zlib'
   * @param {Record<string, unknown>} options
   * @param {(err: Error | null, out: Buffer | null) => void} callback
   * @returns {void}
   */
  deflate: (
    input: Buffer,
    format: string,
    options: Record<string, unknown>,
    callback: (err: Error | null, out: Buffer | null) => void,
  ) => void

  /**
   * Synchronous deflate/gzip/zlib compression.
   * @param {Buffer} input
   * @param {string} format 'deflate' | 'gzip' | 'zlib'
   * @param {Record<string, unknown>} options
   * @returns {Buffer}
   */
  deflateSync: (
    input: Buffer,
    format: string,
    options: Record<string, unknown>,
  ) => Buffer

  /**
   * Synchronous PNG compression (lossy/lossless). Returns a native error code.
   * @param {string} input input file path
   * @param {string} output output file path
   * @param {Record<string, unknown>} options
   * @returns {number} 0 on success, non-zero on error
   */
  pngcompress: (
    input: string,
    output: string,
    options: Record<string, unknown>,
  ) => number
}

export = zopfli
