import fs from 'fs'
import stream from 'stream'
import util from 'util'
import zlib from 'zlib'

import zopfli from '../lib/zopfli.js'

const gunzip = util.promisify(zlib.gunzip)
const inflate = util.promisify(zlib.inflate)
const inflateRaw = util.promisify(zlib.inflateRaw)

const fixture = fs.readFileSync('test/.fixtures/test.js')

// Helper to convert stream to buffer
/**
 * @param {import('stream').Readable} streamData
 */
const streamToBuffer = streamData => {
  return new Promise((resolve, reject) => {
    /** @type {Buffer[]} */
    const chunks = []
    streamData.on('data', (/** @param {Buffer} chunk */ chunk) => chunks.push(chunk))
    streamData.on('end', () => resolve(Buffer.concat(chunks)))
    streamData.on('error', reject)
  })
}

export default [
  // createGzip stream
  {
    info: 'createGzip returns a stream',
    fn: () => zopfli.createGzip() instanceof stream.Transform,
    expect: true,
  },
  {
    info: 'createGzip stream can be piped and produces valid gzip',
    fn: async () => {
      const gzip = zopfli.createGzip()
      const result = await streamToBuffer(fs.createReadStream('test/.fixtures/test.js').pipe(gzip))
      const decompressed = await gunzip(result)
      return decompressed.toString() === fixture.toString()
    },
    expect: true,
  },

  // createDeflate stream
  {
    info: 'createDeflate returns a stream',
    fn: () => zopfli.createDeflate() instanceof stream.Transform,
    expect: true,
  },
  {
    info: 'createDeflate stream can be piped and produces valid deflate',
    fn: async () => {
      const deflate = zopfli.createDeflate()
      const result = await streamToBuffer(
        fs.createReadStream('test/.fixtures/test.js').pipe(deflate),
      )
      const decompressed = await inflateRaw(result)
      return decompressed.toString() === fixture.toString()
    },
    expect: true,
  },

  // createZlib stream
  {
    info: 'createZlib returns a stream',
    fn: () => zopfli.createZlib() instanceof stream.Transform,
    expect: true,
  },
  {
    info: 'createZlib stream can be piped and produces valid zlib',
    fn: async () => {
      const zlibStream = zopfli.createZlib()
      const result = await streamToBuffer(
        fs.createReadStream('test/.fixtures/test.js').pipe(zlibStream),
      )
      const decompressed = await inflate(result)
      return decompressed.toString() === fixture.toString()
    },
    expect: true,
  },

  // Stream options
  {
    info: 'createGzip with custom options works',
    fn: async () => {
      const gzip = zopfli.createGzip({ numiterations: 5 })
      const result = await streamToBuffer(fs.createReadStream('test/.fixtures/test.js').pipe(gzip))
      const decompressed = await gunzip(result)
      return decompressed.toString() === fixture.toString()
    },
    expect: true,
  },

  // Multiple writes to stream
  {
    info: 'stream handles multiple chunks',
    fn: async () => {
      const gzip = zopfli.createGzip()
      const readable = new stream.PassThrough()
      const resultPromise = streamToBuffer(readable.pipe(gzip))

      readable.write(fixture.slice(0, 50))
      readable.write(fixture.slice(50))
      readable.end()

      const result = await resultPromise
      const decompressed = await gunzip(result)
      return decompressed.toString() === fixture.toString()
    },
    expect: true,
  },

  // Empty file handling
  {
    info: 'stream handles empty input',
    fn: async () => {
      const gzip = zopfli.createGzip()
      const emptyBuffer = Buffer.alloc(0)
      const readable = new stream.PassThrough()
      const resultPromise = streamToBuffer(readable.pipe(gzip))

      readable.end(emptyBuffer)

      const result = await resultPromise
      return result.length > 0
    },
    expect: true,
  },

  // Large stream in many tiny chunks (accumulation + backpressure)
  {
    info: 'stream handles 2MB input in 8-byte chunks',
    fn: async () => {
      const gzip = zopfli.createGzip({ numiterations: 1 })
      const big = Buffer.from('streaming payload '.repeat(8192)) // 2 MiB
      const readable = new stream.PassThrough()
      const resultPromise = streamToBuffer(readable.pipe(gzip))
      for (let i = 0; i < big.length; i += 8) {
        readable.write(big.subarray(i, i + 8))
      }
      readable.end()
      const result = await resultPromise
      const decompressed = await gunzip(result)
      return Buffer.compare(decompressed, big) === 0
    },
    expect: true,
  },
  {
    info: 'destroying a stream mid-way does not crash the process',
    fn: async () => {
      const stream = zopfli.createGzip({ numiterations: 1 })
      stream.write('some data '.repeat(1000))
      stream.destroy()
      await new Promise(resolve => setImmediate(resolve))
      return 'ok'
    },
    expect: 'ok',
  },
  {
    info: 'multiple sequential streams each produce valid output',
    fn: async () => {
      const results = []
      for (const text of ['one', 'two two two', 'three three three three']) {
        const stream = zopfli.createGzip({ numiterations: 1 })
        stream.write(text)
        stream.end()
        const out = await streamToBuffer(stream)
        results.push((await gunzip(out)).toString() === text)
      }
      return results.every(Boolean)
    },
    expect: true,
  },
]
