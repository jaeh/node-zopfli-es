'use strict'

import path from 'path'

import { exec } from '@magic/cli'
import { is, tryCatch, fs } from '@magic/test'

const binary = `node ${path.join(process.cwd(), 'bin', 'zopflipng.js')}`
const fixture = path.join(process.cwd(), 'test', '.fixtures', 'test.png')
const dest = path.join(process.cwd(), 'test', '.fixtures', 'test-compressed.png')

export default [
  // zopflipng requires both a source and a destination file
  {
    fn: tryCatch(() => exec(binary), ''),
    expect: is.error,
    info: 'command without arguments should fail',
  },
  // Compress the fixture PNG into an explicit destination file
  {
    fn: tryCatch(() => exec(`${binary} ${fixture} ${dest} -i 3`), ''),
    expect: () => fs.exists(dest),
    before: () => () => fs.rmrf(dest),
    info: 'compressed file exists after zipping',
  },
]
