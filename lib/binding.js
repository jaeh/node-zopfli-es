import { createRequire } from 'module'
import { fileURLToPath } from 'url'

/** @typedef {import('./binding/zopfli.node')} NativeBinding */

const require = createRequire(import.meta.url)

// Package root (this file lives in lib/).
const rootDir = fileURLToPath(new URL('..', import.meta.url))

// Resolution order:
// 1. node-gyp-build: prebuilds/<platform>-<arch>/ (bundled with the
//    published package, N-API so one build per platform covers all Node
//    versions) or build/Release (local node-gyp build)
// 2. legacy fallback: a binding copied next to this file by binding.gyp
let native
try {
  native = require('node-gyp-build')(rootDir)
} catch {
  native = require('./binding/zopfli.node')
}

const { deflate, deflateSync, pngcompress } = /** @type {NativeBinding} */ (native)

export { deflate, deflateSync, pngcompress }

export default {
  deflate,
  deflateSync,
  pngcompress,
}
