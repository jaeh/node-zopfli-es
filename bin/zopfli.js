#!/usr/bin/env node

import fs from 'fs'

import { cli } from '@magic/cli'

import zopfli from '../lib/zopfli.js'

/**
 * Flags that consume a value (cannot be treated as boolean).
 * Everything else starting with `-` is a boolean flag.
 */
const VALUE_FLAGS = new Set(['-i', '--iterations', '--iter', '--iters', '-e', '--ext'])

/**
 * Extract positional (non-flag) arguments from process.argv.
 * Skips the value following a value-accepting flag.
 */
const files = (() => {
  const slice = process.argv.slice(2)
  const out = []
  for (let i = 0; i < slice.length; i++) {
    const arg = slice[i]
    if (VALUE_FLAGS.has(arg)) {
      i++ // skip the value
    } else if (!arg.startsWith('-')) {
      out.push(arg)
    }
  }
  return out
})()

const parsed = cli({
  options: [
    ['--deflate'],
    ['--zlib'],
    ['--gzip'],
    ['--ext', '-e'],
    ['--iterations', '-i', '--iter', '--iters'],
    ['--verbose', '-v'],
    ['--verbose_more'],
  ],
  default: {
    '--iterations': 15,
  },
  single: ['--iterations', '--ext'],
  pureArgv: true,
  help: {
    name: `node-zopfli-es v${process.env.npm_package_version || '1.0.0'} - zopfli`,
    text: 'Compress gzip files 5% better than gzip.',
    options: {
      '--deflate': 'raw deflate (without container)',
      '--zlib': 'deflate using zlib container',
      '--gzip': 'deflate using gzip container',
      '--ext': 'overwrite default file extension',
      '--iterations': 'number of iterations (higher = smaller = slower)',
      '--verbose': 'verbose output',
      '--verbose_more': 'verbose output including every iteration cost',
      '--help': 'show help and exit',
    },
  },
})

const options = {
  verbose: !!parsed.args.verbose,
  verbose_more: !!parsed.args.verboseMore,
  numiterations: Number(parsed.args.iterations) || 15,
  blocksplitting: true,
  blocksplittinglast: false,
  blocksplittingmax: 15,
}

let method = zopfli.createGzip
let extension = 'gz'

if (parsed.args.deflate) {
  method = zopfli.createDeflate
  extension = 'deflate'
}
if (parsed.args.zlib) {
  method = zopfli.createZlib
  extension = 'zlib'
}
if (parsed.args.gzip) {
  method = zopfli.createGzip
  extension = 'gz'
}
if (parsed.args.ext) {
  extension = parsed.args.ext
}

if (files.length === 0) {
  console.error('You must provide at least one file to compress.')
  process.exit(1)
}

/** @param {string} item */
const mapper = item =>
  new Promise((resolve, reject) =>
    fs
      .createReadStream(item)
      .on('error', reject)
      .pipe(method(options))
      .on('error', reject)
      .pipe(fs.createWriteStream(item + '.' + extension))
      .on('error', reject)
      .on('finish', resolve),
  )

Promise.all(files.map(mapper)).catch(err => {
  console.error('Error compressing files:', err.message)
  process.exit(1)
})
