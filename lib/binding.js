import { deflate, deflateSync, pngcompress } from './binding/zopfli.node'

export { deflate, deflateSync, pngcompress }

export default {
  deflate,
  deflateSync,
  pngcompress,
}
