import { createRequire } from 'module'

const require = createRequire(import.meta.url)

const { deflate, deflateSync, pngcompress } = require('./binding/zopfli.node')

export { deflate, deflateSync, pngcompress }

export default {
  deflate,
  deflateSync,
  pngcompress,
}
