#!/usr/bin/env node

import fs from 'fs'

import { cli } from '@magic/cli'

import { positionalArgs } from '../lib/cli.js'
import zopfli, { defaultOptions } from '../lib/zopfli.js'

const { version } = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

/**
 * Flags that consume a value (cannot be treated as boolean).
 * Everything else starting with `-` is a boolean flag.
 */
const VALUE_FLAGS = new Set(['-i', '--iterations', '--iter', '--iters', '-e', '--ext'])

const files = positionalArgs(VALUE_FLAGS, process.argv.slice(2))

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
    name: `node-zopfli-es v${version} - zopfli`,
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

// The format flags are mutually exclusive; combining them is an error
// (previously the last one silently won).
/** @type {string[]} */
const formatFlags = []
if (parsed.args.deflate) {
  formatFlags.push('--deflate')
}
if (parsed.args.zlib) {
  formatFlags.push('--zlib')
}
if (parsed.args.gzip) {
  formatFlags.push('--gzip')
}
if (formatFlags.length > 1) {
  console.error(`Format flags are mutually exclusive, got: ${formatFlags.join(', ')}`)
  process.exit(1)
}

const options = {
  ...defaultOptions,
  verbose: !!parsed.args.verbose,
  verbose_more: !!parsed.args.verboseMore,
  numiterations: Number(parsed.args.iterations) || 15,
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
