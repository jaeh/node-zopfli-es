'use strict'

import crypto from 'crypto'
import os from 'os'
import path from 'path'

import { exec } from '@magic/cli'
import { fs, tryCatch } from '@magic/test'

const binary = `node ${path.join(process.cwd(), 'bin', 'zopfli.js')}`

// A repetitive, compressible file large enough that every container
// (deflate/zlib/gzip) is smaller than the original.
const compressible = (() => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zopfli-verbose-'))
  const file = path.join(dir, 'compressible.txt')
  fs.writeFileSync(file, 'the quick brown fox jumps over the lazy dog '.repeat(300))
  return file
})()

// Deterministic pseudo-random (incompressible) input: its compressed output is
// larger than the input, which used to underflow the unsigned percentage math
// in zopfli's verbose output.
const incompressible = (() => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zopfli-verbose-'))
  const file = path.join(dir, 'incompressible.bin')
  const chunks = []
  for (let i = 0; i < 128; i++) {
    chunks.push(crypto.createHash('sha256').update(String(i)).digest())
  }
  fs.writeFileSync(file, Buffer.concat(chunks))
  return file
})()

const SUMMARY = /^Original Size: (\d+), (\w+): (\d+), Compression: (\d+\.\d+)% (Removed|Added)$/gm

/**
 * Validate every verbose "Original Size" summary line: the Removed/Added label
 * must match the size relationship and the reported percentage must equal
 * |original - compressed| / original * 100.
 * @param {string} stderr
 * @returns {boolean}
 */
const checkSummaries = stderr => {
  const lines = [...stderr.matchAll(SUMMARY)]
  if (lines.length === 0) {
    return false
  }
  return lines.every(m => {
    const original = Number(m[1])
    const compressed = Number(m[3])
    const pct = Number(m[4])
    const kind = m[5]
    const expected = original === 0 ? 0 : (Math.abs(original - compressed) / original) * 100
    const label = compressed <= original ? 'Removed' : 'Added'
    return kind === label && Math.abs(pct - expected) < 0.001
  })
}

/**
 * Run the CLI with verbose output and capture stderr.
 * @param {string} file
 * @param {string} ext
 */
const run = (file, ext) =>
  exec(`${binary} ${file} --verbose --iterations 1 --ext ${ext}`, { stderrToStdout: true })

export default [
  {
    fn: tryCatch(() => run(compressible, 'verbose-removed'), ''),
    /** @param {unknown} out */
    expect: out =>
      typeof out === 'string' && checkSummaries(out) && /Removed/.test(out) && !/Added/.test(out),
    info: 'verbose reports correct percentage when output is smaller (Removed)',
  },
  {
    fn: tryCatch(() => run(incompressible, 'verbose-added'), ''),
    /** @param {unknown} out */
    expect: out => typeof out === 'string' && checkSummaries(out) && /Added/.test(out),
    info: 'verbose reports "Added" with correct percentage when output is larger (gzip)',
  },
  {
    fn: tryCatch(
      () =>
        exec(
          `${binary} ${incompressible} --deflate --verbose --iterations 1 --ext verbose-deflate`,
          {
            stderrToStdout: true,
          },
        ),
      '',
    ),
    /** @param {unknown} out */
    expect: out => typeof out === 'string' && checkSummaries(out) && /Added/.test(out),
    info: 'verbose reports "Added" for raw deflate when output is larger',
  },
  {
    fn: tryCatch(
      () =>
        exec(`${binary} ${compressible} --zlib --verbose --iterations 1 --ext verbose-zlib`, {
          stderrToStdout: true,
        }),
      '',
    ),
    /** @param {unknown} out */
    expect: out =>
      typeof out === 'string' && checkSummaries(out) && /Zlib:/.test(out) && /Removed/.test(out),
    info: 'verbose reports correct percentage for zlib container (Removed)',
  },
  {
    info: 'verbose reports 0% Added for an empty input file',
    fn: async () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zopfli-verbose-'))
      const file = path.join(dir, 'empty.txt')
      fs.writeFileSync(file, '')
      const out = await exec(`${binary} ${file} --verbose --iterations 1`, {
        stderrToStdout: true,
      })
      if (typeof out !== 'string') {
        return false
      }
      const line = [...out.matchAll(SUMMARY)].find(m => m[2] === 'Gzip')
      if (!line) {
        return false
      }
      return line[1] === '0' && Number(line[4]) === 0 && line[5] === 'Added' && checkSummaries(out)
    },
    expect: true,
  },
]
