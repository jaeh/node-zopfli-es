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
/**
 * Default zopfli options. Exported so the CLIs can build on them.
 */
export const defaultOptions: Readonly<{
    verbose: false;
    verbose_more: false;
    numiterations: 15;
    blocksplitting: true;
    blocksplittinglast: false;
    blocksplittingmax: 15;
}>;
export default Zopfli;
export type DeflateCallback = ((err: Error | null, data: Buffer | null) => void);
export type Options = {
    verbose?: boolean;
    verbose_more?: boolean;
    numiterations?: number;
    blocksplitting?: boolean;
    blocksplittinglast?: boolean;
    blocksplittingmax?: number;
    [key: string]: unknown;
};
export class Zopfli extends stream.Transform {
    /** @param {Options} [options] */
    static createGzip(options?: Options): Zopfli;
    /** @param {Options} [options] */
    static createZlib(options?: Options): Zopfli;
    /** @param {Options} [options] */
    static createDeflate(options?: Options): Zopfli;
    /**
     * @param {string} input
     * @param {string} output
     * @param {Options} [options]
     * @returns {number}
     */
    static pngcompress(input: string, output: string, options?: Options): number;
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
    static compress(buffer: Buffer | string, format: "deflate" | "gzip" | "zlib", options: Options, callback: DeflateCallback): void;
    /**
     * @overload
     * @param {Buffer | string} buffer
     * @param {'deflate' | 'gzip' | 'zlib'} format
     * @param {DeflateCallback} callback
     * @returns {void}
     */
    static compress(buffer: Buffer | string, format: "deflate" | "gzip" | "zlib", callback: DeflateCallback): void;
    /**
     * @overload
     * @param {Buffer | string} buffer
     * @param {DeflateCallback} callback
     * @returns {void}
     */
    static compress(buffer: Buffer | string, callback: DeflateCallback): void;
    /**
     * @overload
     * @param {Buffer | string} buffer
     * @param {'deflate' | 'gzip' | 'zlib'} format
     * @param {Options} [options]
     * @returns {Promise<Buffer | null>}
     */
    static compress(buffer: Buffer | string, format: "deflate" | "gzip" | "zlib", options?: Options | undefined): Promise<Buffer | null>;
    /**
     * @overload
     * @param {Buffer | string} buffer
     * @param {'deflate' | 'gzip' | 'zlib'} [format]
     * @returns {Promise<Buffer | null>}
     */
    static compress(buffer: Buffer | string, format?: "deflate" | "gzip" | "zlib" | undefined): Promise<Buffer | null>;
    /**
     * @overload
     * @param {Buffer | string} buffer
     * @returns {Promise<Buffer | null>}
     */
    static compress(buffer: Buffer | string): Promise<Buffer | null>;
    /**
     * @overload
     * @returns {Error}
     */
    static compress(): Error;
    /**
     * @overload
     * @param {Buffer | string} buffer
     * @param {Options} options
     * @param {DeflateCallback} callback
     * @returns {void}
     */
    static gzip(buffer: Buffer | string, options: Options, callback: DeflateCallback): void;
    /**
     * @overload
     * @param {Buffer | string} buffer
     * @param {DeflateCallback} callback
     * @returns {void}
     */
    static gzip(buffer: Buffer | string, callback: DeflateCallback): void;
    /**
     * @overload
     * @param {Buffer | string} buffer
     * @param {Options} [options]
     * @returns {Promise<Buffer | null>}
     */
    static gzip(buffer: Buffer | string, options?: Options | undefined): Promise<Buffer | null>;
    /**
     * @overload
     * @returns {Error}
     */
    static gzip(): Error;
    /**
     * @overload
     * @param {Buffer | string} buffer
     * @param {Options} options
     * @param {DeflateCallback} callback
     * @returns {void}
     */
    static zlib(buffer: Buffer | string, options: Options, callback: DeflateCallback): void;
    /**
     * @overload
     * @param {Buffer | string} buffer
     * @param {DeflateCallback} callback
     * @returns {void}
     */
    static zlib(buffer: Buffer | string, callback: DeflateCallback): void;
    /**
     * @overload
     * @param {Buffer | string} buffer
     * @param {Options} [options]
     * @returns {Promise<Buffer | null>}
     */
    static zlib(buffer: Buffer | string, options?: Options | undefined): Promise<Buffer | null>;
    /**
     * @overload
     * @returns {Error}
     */
    static zlib(): Error;
    /**
     * @overload
     * @param {Buffer | string} buffer
     * @param {Options} options
     * @param {DeflateCallback} callback
     * @returns {void}
     */
    static deflate(buffer: Buffer | string, options: Options, callback: DeflateCallback): void;
    /**
     * @overload
     * @param {Buffer | string} buffer
     * @param {DeflateCallback} callback
     * @returns {void}
     */
    static deflate(buffer: Buffer | string, callback: DeflateCallback): void;
    /**
     * @overload
     * @param {Buffer | string} buffer
     * @param {Options} [options]
     * @returns {Promise<Buffer | null>}
     */
    static deflate(buffer: Buffer | string, options?: Options | undefined): Promise<Buffer | null>;
    /**
     * @overload
     * @returns {Error}
     */
    static deflate(): Error;
    /**
     * @param {Buffer | string} [buffer]
     * @param {Options} [options]
     * @returns {Buffer | Error}
     */
    static gzipSync(buffer?: Buffer | string, options?: Options): Buffer | Error;
    /**
     * @param {Buffer | string} [buffer]
     * @param {Options} [options]
     * @returns {Buffer | Error}
     */
    static zlibSync(buffer?: Buffer | string, options?: Options): Buffer | Error;
    /**
     * @param {Buffer | string} [buffer]
     * @param {Options} [options]
     * @returns {Buffer | Error}
     */
    static deflateSync(buffer?: Buffer | string, options?: Options): Buffer | Error;
    /**
     * @param {'deflate' | 'gzip' | 'zlib'} [format]
     * @param {Options} [options]
     */
    constructor(format?: "deflate" | "gzip" | "zlib", options?: Options);
    /** @type {string} */
    format: string;
    /** @type {Options} */
    options: Options;
    /** @type {Buffer[]} */
    in: Buffer[];
    /**
     * @param {Buffer} chunk
     * @param {string} _encoding
     * @param {() => void} done
     */
    _transform(chunk: Buffer, _encoding: string, done: () => void): void;
    /**
     * @param {(err?: Error | null) => void} done
     */
    _flush(done: (err?: Error | null) => void): void;
}
import stream from 'stream';
