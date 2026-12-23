'use strict'

import { is } from '@magic/test'

import binding from '../lib/binding.js'

const buf = Buffer.from('hello world hello world hello world')
const png = 'test/.fixtures/test.png'

// The native surface is typed strictly, but these tests intentionally pass
// invalid arguments — go through a loose view of the binding.
const native = /** @type {Record<string, (...args: unknown[]) => unknown>} */ (
  /** @type {unknown} */ (binding)
)

/**
 * Run fn, returning the thrown error (or null when nothing threw).
 * @param {() => unknown} fn
 * @returns {Error | null}
 */
const throws = fn => {
  try {
    fn()
  } catch (e) {
    return /** @type {Error} */ (e)
  }
  return null
}

/**
 * expect helper: passes when the error message matches.
 * @param {string} match
 */
const message = match => /** @param {unknown} e */ e =>
  e instanceof Error && e.message.includes(match)

/** @param {unknown} code */
const isNonZeroCode = code => typeof code === 'number' && code !== 0

/**
 * Options object whose `get` trap throws for the given key (and whose `has`
 * trap reports it). Simulates hostile option objects; the native layer must
 * surface the exception as a catchable JS error, never abort the process
 * (github issue #8 — a native FATAL abort would take the test runner down).
 * @param {string} key
 */
const getThrowsProxy = key =>
  new Proxy(
    {},
    {
      has: (_t, k) => k === key,
      get: (_t, k) => {
        if (k === key) {
          throw new Error('proxy-get-boom')
        }
        return undefined
      },
    },
  )

/** Options object whose `has` trap always throws. */
const hasThrowsProxy = new Proxy(
  {},
  {
    has: () => {
      throw new Error('proxy-has-boom')
    },
    get: () => undefined,
  },
)

export default [
  // deflate argument validation
  {
    fn: () => throws(() => native.deflate('not a buffer', 'gzip', {}, () => {})),
    expect: message('First argument must be a buffer'),
    info: 'deflate rejects non-buffer input',
  },
  {
    fn: () => throws(() => native.deflate(buf, 42, {}, () => {})),
    expect: message('Second argument must be a string'),
    info: 'deflate rejects non-string format',
  },
  {
    fn: () => throws(() => native.deflate(buf, 'brotli', {}, () => {})),
    expect: message('Invalid Zopfli format'),
    info: 'deflate rejects unknown format',
  },
  {
    fn: () => throws(() => native.deflate(buf, 'gzip', 'not an object', () => {})),
    expect: message('Third argument must be an object'),
    info: 'deflate rejects non-object options',
  },
  {
    fn: () => throws(() => native.deflate(buf, 'gzip', {})),
    expect: message('Last argument must be a callback function'),
    info: 'deflate rejects missing callback',
  },
  {
    fn: () => throws(() => native.deflate(buf, 'gzip', {}, 42)),
    expect: message('Last argument must be a callback function'),
    info: 'deflate rejects non-function callback',
  },
  {
    fn: () => throws(() => native.deflate(buf, 'gzip', { verbose: 'yes' }, () => {})),
    expect: is.error,
    info: 'deflate rejects non-boolean verbose option',
  },
  {
    fn: () => throws(() => native.deflate(buf, 'gzip', { numiterations: 'x' }, () => {})),
    expect: is.error,
    info: 'deflate rejects non-numeric numiterations option',
  },
  // deflateSync argument validation
  {
    fn: () => throws(() => native.deflateSync('not a buffer', 'gzip', {})),
    expect: message('First argument must be a buffer'),
    info: 'deflateSync rejects non-buffer input',
  },
  {
    fn: () => throws(() => native.deflateSync(buf, 'brotli', {})),
    expect: message('Invalid Zopfli format'),
    info: 'deflateSync rejects unknown format',
  },
  {
    fn: () => throws(() => native.deflateSync(buf, 'gzip', 'not an object')),
    expect: message('Third argument must be an object'),
    info: 'deflateSync rejects non-object options',
  },
  // pngcompress argument validation
  {
    fn: () => throws(() => native.pngcompress()),
    expect: message('First argument must be a string'),
    info: 'pngcompress rejects missing arguments',
  },
  {
    fn: () => throws(() => native.pngcompress(42, 'out.png')),
    expect: message('First argument must be a string'),
    info: 'pngcompress rejects non-string input path',
  },
  {
    fn: () => throws(() => native.pngcompress('in.png', 42)),
    expect: message('Second argument must be a string'),
    info: 'pngcompress rejects non-string output path',
  },
  // pngcompress option validation
  {
    fn: () => throws(() => native.pngcompress('in.png', 'out.png', { lossy_transparent: 'yes' })),
    expect: message("Wrong type for option 'lossy_transparent'"),
    info: 'pngcompress rejects non-numeric lossy_transparent',
  },
  {
    fn: () => throws(() => native.pngcompress('in.png', 'out.png', { lossy_8bit: 'yes' })),
    expect: message("Wrong type for option 'lossy_8bit'"),
    info: 'pngcompress rejects non-numeric lossy_8bit',
  },
  {
    fn: () => throws(() => native.pngcompress('in.png', 'out.png', { filter_strategies: 'zero' })),
    expect: message("Wrong type for option 'filter_strategies'"),
    info: 'pngcompress rejects non-array filter_strategies',
  },
  {
    fn: () =>
      throws(() => native.pngcompress('in.png', 'out.png', { filter_strategies: ['bogus'] })),
    expect: message('Wrong strategy : bogus'),
    info: 'pngcompress rejects unknown filter strategy',
  },
  {
    fn: () => throws(() => native.pngcompress('in.png', 'out.png', { block_split_strategy: 7 })),
    expect: message("Wrong type for option 'block_split_strategy'"),
    info: 'pngcompress rejects non-string block_split_strategy',
  },
  {
    fn: () =>
      throws(() => native.pngcompress('in.png', 'out.png', { block_split_strategy: 'bogus' })),
    expect: message("Wrong value for option 'block_split_strategy'"),
    info: 'pngcompress rejects unknown block_split_strategy value',
  },
  // Throwing Proxy option traps must stay catchable (issue #8 regression).
  // If any of these aborts natively, the whole test run crashes with SIGABRT.
  {
    fn: () => throws(() => native.deflateSync(buf, 'gzip', getThrowsProxy('verbose'))),
    expect: message('proxy-get-boom'),
    info: 'deflateSync surfaces a throwing options get trap',
  },
  {
    fn: () => throws(() => native.deflateSync(buf, 'gzip', getThrowsProxy('numiterations'))),
    expect: message('proxy-get-boom'),
    info: 'deflateSync surfaces a throwing get trap for a number option',
  },
  {
    fn: () => throws(() => native.deflateSync(buf, 'gzip', hasThrowsProxy)),
    expect: message('proxy-has-boom'),
    info: 'deflateSync surfaces a throwing options has trap',
  },
  {
    fn: () => throws(() => native.deflate(buf, 'gzip', getThrowsProxy('verbose'), () => {})),
    expect: message('proxy-get-boom'),
    info: 'deflate (async) surfaces a throwing options get trap',
  },
  {
    fn: () =>
      throws(() =>
        native.pngcompress(png, '/tmp/zopfli-proxy.png', getThrowsProxy('lossy_transparent')),
      ),
    expect: message('proxy-get-boom'),
    info: 'pngcompress surfaces a throwing options get trap',
  },
  {
    fn: () =>
      throws(() =>
        native.pngcompress(png, '/tmp/zopfli-proxy.png', getThrowsProxy('filter_strategies')),
      ),
    expect: message('proxy-get-boom'),
    info: 'pngcompress surfaces a throwing get trap for filter_strategies',
  },
  {
    fn: () => throws(() => native.pngcompress(png, '/tmp/zopfli-proxy.png', hasThrowsProxy)),
    expect: message('proxy-has-boom'),
    info: 'pngcompress surfaces a throwing options has trap',
  },
  // A valid block_split_strategy must not throw (the native parser used to be broken)
  {
    fn: () => {
      const err = /** @type {number} */ (
        native.pngcompress(png, '/tmp/zopfli-bss.png', {
          block_split_strategy: 'first',
          num_iterations: 1,
        })
      )
      return err === 0 ? 'ok' : err
    },
    expect: 'ok',
    info: 'pngcompress accepts a valid block_split_strategy',
  },
  // Missing input file returns a non-zero error code (not an exception)
  {
    fn: () =>
      /** @type {number} */ (
        native.pngcompress('/nonexistent/in.png', '/tmp/zopfli-missing.png', {})
      ),
    expect: isNonZeroCode,
    info: 'pngcompress returns error code for missing input file',
  },
]
