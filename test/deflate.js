import fs from 'fs'
import util from 'util'
import zlib from 'zlib'

import { is } from '@magic/test'

import zopfli from '../lib/zopfli.js'

const inflateRaw = util.promisify(zlib.inflateRaw)

const fixture = fs.readFileSync('test/.fixtures/test.js')

/**
 * Call `fn` with `args`, swallowing thrown errors
 * @param {(...args: never[]) => unknown} fn
 * @param {unknown[]} args
 * @returns {Promise<unknown>}
 */
const catchable = async (fn, ...args) => {
  const oldError = console.error
  console.error = () => {}
  try {
    const res = await fn(.../** @type {never[]} */ (args))
    return res
  } catch (_e) {
    // return e
  }
  console.error = oldError
}

export default [
  {
    fn: catchable(zopfli.deflate),
    expect: is.error,
    info: 'deflate empty arguments returns error',
  },
  {
    fn: catchable(zopfli.deflate, 'string'),
    expect: is.buffer,
    info: 'deflate string arg returns error',
  },
  {
    info: 'returns a buffer if called with a buffer',
    fn: zopfli.deflate(fixture),
    expect: is.buffer,
  },
  {
    info: 'returns a buffer if called with a string',
    fn: zopfli.deflate(fixture.toString()),
    expect: is.buffer,
  },
  {
    info: 'zopfli.deflate called with a string can be inflated using zlib',
    fn: async () =>
      await inflateRaw(/** @type {Buffer} */ (await zopfli.deflate(fixture.toString()))),
    /** @param {Buffer} t */
    expect: t => fixture.toString() === t.toString(),
  },
  {
    info: 'zopfli.deflate called with a buffer can be inflated using zlib',
    fn: async () => await inflateRaw(/** @type {Buffer} */ (await zopfli.deflate(fixture))),
    /** @param {Buffer} t */
    expect: t => fixture.toString() === t.toString(),
  },
]
