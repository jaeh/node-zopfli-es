'use strict'

import fs from 'fs'
import os from 'os'
import path from 'path'
import zlib from 'zlib'

import { exec } from '@magic/cli'
import { is, tryCatch } from '@magic/test'

import binding from '../lib/binding.js'

const binary = `node ${path.join(process.cwd(), 'bin', 'zopflipng.js')}`
const fixture = path.join(process.cwd(), 'test', '.fixtures', 'test.png')

// --- Minimal PNG writer (IHDR + PLTE? + single IDAT + IEND, no filters) ---

const crcTable = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    t[n] = c >>> 0
  }
  return t
})()

/** @param {Buffer} data */
const crc32 = data => {
  let c = 0xffffffff
  for (let i = 0; i < data.length; i++) {
    c = crcTable[(c ^ data[i]) & 0xff] ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

/** @param {string} type @param {Buffer} data */
const chunk = (type, data) => {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

/**
 * Build a PNG (optionally with a PLTE chunk after IHDR).
 * @param {number} width
 * @param {number} height
 * @param {number} bitDepth 8 or 16
 * @param {number} colorType 0=gray 2=rgb 3=palette 6=rgba
 * @param {Buffer} scanlines raw data: per row [filterByte=0, ...pixel bytes]
 * @param {Buffer} [palette]
 */
const makePng = (width, height, bitDepth, colorType, scanlines, palette) => {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = bitDepth
  ihdr[9] = colorType
  const idat = zlib.deflateSync(scanlines)
  const plte = palette ? chunk('PLTE', palette) : Buffer.alloc(0)
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    plte,
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

/** @param {Buffer} png */
const pngHeader = png => ({
  width: png.readUInt32BE(16),
  height: png.readUInt32BE(20),
  bitDepth: png[24],
  colorType: png[25],
})

/**
 * Verify a PNG: signature, IHDR dimensions, and IDAT inflation to the exact
 * scanline size implied by the output's own bit depth / color type
 * (zopflipng may re-encode the color type, so check against the output header).
 * @param {Buffer} png
 * @param {number} width
 * @param {number} height
 */
const isValidPng = (png, width, height) => {
  if (png.length < 33) {
    return false
  }
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  if (!png.subarray(0, 8).equals(sig)) {
    return false
  }
  const { width: w, height: h, bitDepth, colorType } = pngHeader(png)
  if (w !== width || h !== height) {
    return false
  }
  /** @type {Record<number, number>} samples per pixel */
  const samples = { 0: 1, 2: 3, 3: 1, 4: 1, 6: 4 }
  if (samples[colorType] === undefined) {
    return false
  }
  // Collect IDAT chunks
  const idats = []
  let pos = 8
  while (pos < png.length) {
    const len = png.readUInt32BE(pos)
    const type = png.toString('ascii', pos + 4, pos + 8)
    if (type === 'IDAT') {
      idats.push(png.subarray(pos + 8, pos + 8 + len))
    }
    pos += 12 + len
  }
  if (idats.length === 0) {
    return false
  }
  const raw = zlib.inflateSync(Buffer.concat(idats))
  const bytesPerRow = Math.ceil((width * bitDepth * samples[colorType]) / 8)
  return raw.length === height * (1 + bytesPerRow)
}

// --- Generated fixtures (in a temp dir so tests never touch the repo) ---

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zopfli-png-'))

// 2x2 RGB 8-bit
fs.writeFileSync(
  path.join(dir, 'rgb.png'),
  makePng(2, 2, 8, 2, Buffer.from([0, 255, 0, 0, 0, 255, 0, 0, 0, 0, 255, 0, 0, 0])),
)

// 1x1 RGBA 8-bit — one fully transparent pixel with "hidden" colors
fs.writeFileSync(path.join(dir, 'rgba.png'), makePng(1, 1, 8, 6, Buffer.from([0, 1, 2, 3, 0])))

// 2x2 palette 8-bit (PLTE: red, green)
fs.writeFileSync(
  path.join(dir, 'palette.png'),
  makePng(2, 2, 8, 3, Buffer.from([0, 0, 1, 0, 1, 0]), Buffer.from([255, 0, 0, 0, 255, 0])),
)

// 2x2 grayscale 16-bit (values 0x0010 and 0xfffe)
fs.writeFileSync(
  path.join(dir, 'gray16.png'),
  makePng(2, 2, 16, 0, Buffer.from([0, 0x00, 0x10, 0x0f, 0xfe, 0, 0x10, 0x00, 0xff, 0xfe])),
)

/**
 * Run the zopflipng CLI; rejects on non-zero exit.
 * @param {string} input
 * @param {string} output
 * @param {string} [flags]
 */
const run = (input, output, flags = '') => exec(`${binary} ${input} ${output} ${flags}`.trim())

/** @param {string} name @param {number} w @param {number} h */
const outValid = async (name, w, h) => {
  const out = path.join(dir, name)
  await run(path.join(dir, name.replace(/-out\.png$/, '.png')), out, '-i 1')
  return isValidPng(fs.readFileSync(out), w, h)
}

export default [
  // Reference fixture still works end to end
  {
    fn: async () => {
      const out = path.join(dir, 'ref-out.png')
      await run(fixture, out, '-i 1')
      return fs.existsSync(out)
    },
    expect: true,
    info: 'reference PNG fixture compresses',
  },
  // RGB
  {
    fn: () => outValid('rgb-out.png', 2, 2),
    expect: true,
    info: 'RGB PNG compresses to a valid PNG with the same dimensions',
  },
  // RGBA with fully transparent pixel + lossy_transparent
  {
    fn: async () => {
      const out = path.join(dir, 'rgba-out.png')
      await run(path.join(dir, 'rgba.png'), out, '--lossy_transparent -i 1')
      const { width, height } = pngHeader(fs.readFileSync(out))
      return width === 1 && height === 1
    },
    expect: true,
    info: 'RGBA PNG with lossy_transparent compresses keeping dimensions',
  },
  // Palette
  {
    fn: () => outValid('palette-out.png', 2, 2),
    expect: true,
    info: 'palette PNG compresses to a valid PNG with the same dimensions',
  },
  // 16-bit grayscale + --lossy converts to 8-bit
  {
    fn: async () => {
      const out = path.join(dir, 'gray16-lossy.png')
      await run(path.join(dir, 'gray16.png'), out, '--lossy -i 1')
      return pngHeader(fs.readFileSync(out)).bitDepth === 8
    },
    expect: true,
    info: '--lossy converts a 16-bit grayscale PNG to 8-bit',
  },
  // 16-bit grayscale without --lossy stays 16-bit
  {
    fn: async () => {
      const out = path.join(dir, 'gray16-keep.png')
      await run(path.join(dir, 'gray16.png'), out, '-i 1')
      return pngHeader(fs.readFileSync(out)).bitDepth === 16
    },
    expect: true,
    info: 'without --lossy a 16-bit grayscale PNG stays 16-bit',
  },
  // A directory as input must fail
  {
    fn: tryCatch(
      () => exec(`${binary} ${path.join(process.cwd(), 'test')} ${path.join(dir, 'x.png')} -i 1`),
      null,
    ),
    expect: is.error,
    info: 'directory as input fails',
  },
  // --- malformed input ---
  {
    fn: () => {
      const truncated = fs.readFileSync(fixture).subarray(0, -8)
      fs.writeFileSync(path.join(dir, 'truncated.png'), truncated)
      const err = /** @type {number} */ (
        binding.pngcompress(path.join(dir, 'truncated.png'), path.join(dir, 'truncated-out.png'), {
          num_iterations: 1,
        })
      )
      return err !== 0
    },
    expect: true,
    info: 'a truncated PNG fails with a non-zero error code',
  },
  {
    fn: () => {
      fs.writeFileSync(path.join(dir, 'empty.png'), Buffer.alloc(0))
      const err = /** @type {number} */ (
        binding.pngcompress(path.join(dir, 'empty.png'), path.join(dir, 'empty-out.png'), {
          num_iterations: 1,
        })
      )
      return err !== 0
    },
    expect: true,
    info: 'a zero-byte PNG fails with a non-zero error code',
  },
  {
    info: 'a PNG with a tEXt chunk compresses to a valid PNG',
    fn: () => {
      const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
      const ihdr = Buffer.alloc(13)
      ihdr.writeUInt32BE(1, 0)
      ihdr.writeUInt32BE(1, 4)
      ihdr[8] = 8
      ihdr[9] = 2
      const png = Buffer.concat([
        sig,
        chunk('IHDR', ihdr),
        chunk('tEXt', Buffer.from('Comment\0made by tests', 'latin1')),
        chunk('IDAT', zlib.deflateSync(Buffer.from([0, 10, 20, 30]))),
        chunk('IEND', Buffer.alloc(0)),
      ])
      const input = path.join(dir, 'text.png')
      fs.writeFileSync(input, png)
      const output = path.join(dir, 'text-out.png')
      const err = /** @type {number} */ (binding.pngcompress(input, output, { num_iterations: 1 }))
      return err === 0 && isValidPng(fs.readFileSync(output), 1, 1)
    },
    expect: true,
  },
  {
    info: '1x1 8-bit grayscale PNG compresses to a valid PNG',
    fn: () => {
      const input = path.join(dir, 'gray1.png')
      fs.writeFileSync(input, makePng(1, 1, 8, 0, Buffer.from([0, 0x80])))
      const output = path.join(dir, 'gray1-out.png')
      const err = /** @type {number} */ (binding.pngcompress(input, output, { num_iterations: 1 }))
      return err === 0 && isValidPng(fs.readFileSync(output), 1, 1)
    },
    expect: true,
  },
]
