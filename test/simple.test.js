'use strict'

import path from 'path'

import { exec } from '@magic/cli'
import { is, tryCatch, fs } from '@magic/test'

const binary = `node ${path.join(process.cwd(), 'bin', 'zopflipng.js')}`
const fixture = path.join(process.cwd(), 'test', '.fixtures', 'test.png')
const cssFixture = path.join(process.cwd(), 'test', '.fixtures', 'test.css')
const dest = path.join(process.cwd(), 'test', '.fixtures', 'test-compressed.png')
const dest2 = path.join(process.cwd(), 'test', '.fixtures', 'test-compressed2.png')
const dest3 = path.join(process.cwd(), 'test', '.fixtures', 'test-compressed3.png')
const dest4 = path.join(process.cwd(), 'test', '.fixtures', 'test-compressed4.png')

export default [
  // zopflipng requires both a source and a destination file
  {
    fn: tryCatch(() => exec(binary), ''),
    expect: is.error,
    info: 'command without arguments should fail',
  },
  // A single argument (source only) is not enough
  {
    fn: tryCatch(() => exec(`${binary} ${fixture}`), ''),
    expect: is.error,
    info: 'command without destination file should fail',
  },
  // Non-existent source file
  {
    fn: tryCatch(() => exec(`${binary} ${path.join(process.cwd(), 'nope.png')} ${dest}`), ''),
    expect: is.error,
    before: () => () => fs.rmrf(dest),
    info: 'non-existent source file should fail',
  },
  // Source file that is not a PNG
  {
    fn: tryCatch(() => exec(`${binary} ${cssFixture} ${dest} -i 1`), ''),
    expect: is.error,
    before: () => () => fs.rmrf(dest),
    info: 'non-PNG source file should fail',
  },
  // Destination in a directory that does not exist
  {
    fn: tryCatch(
      () => exec(`${binary} ${fixture} ${path.join(process.cwd(), 'no-such-dir', 'out.png')} -i 1`),
      '',
    ),
    expect: is.error,
    info: 'destination in a missing directory should fail',
  },
  // Lossy flags are passed through as numbers
  {
    fn: tryCatch(
      () => exec(`${binary} ${fixture} ${dest2} --lossy_transparent --lossy -i 1 -l 2`),
      '',
    ),
    expect: () => fs.exists(dest2),
    before: () => () => fs.rmrf(dest2),
    info: 'lossy flags work',
  },
  // Non-numeric iteration values fall back to the defaults
  {
    fn: tryCatch(() => exec(`${binary} ${fixture} ${dest3} -i abc -l abc`), ''),
    expect: () => fs.exists(dest3),
    before: () => () => fs.rmrf(dest3),
    info: 'non-numeric iteration values fall back to the defaults',
  },
  // Version falls back when npm_package_version is unset (npm sets it in the env)
  {
    fn: tryCatch(() => exec(`env -u npm_package_version ${binary} ${fixture} ${dest4} -i 1`), ''),
    expect: () => fs.exists(dest4),
    before: () => () => fs.rmrf(dest4),
    info: 'version falls back when npm_package_version is unset',
  },
  // Compress the fixture PNG into an explicit destination file
  {
    fn: tryCatch(() => exec(`${binary} ${fixture} ${dest} -i 3`), ''),
    expect: () => fs.exists(dest),
    before: () => () => fs.rmrf(dest),
    info: 'compressed file exists after zipping',
  },
]
