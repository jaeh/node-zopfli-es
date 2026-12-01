import stream from 'stream'

import { is } from '@magic/test'

import binding from '../lib/binding.js'
import zopfli from '../lib/zopfli.js'

export default [
  { fn: () => zopfli, expect: is.function },
  { fn: () => zopfli.deflate, expect: is.function },
  { fn: () => zopfli.compress, expect: is.function },
  { fn: () => zopfli.zlib, expect: is.function },
  { fn: () => zopfli.gzip, expect: is.function },
  { fn: () => zopfli.createGzip, expect: is.function },
  { fn: () => zopfli.createDeflate, expect: is.function },
  { fn: () => zopfli.createZlib, expect: is.function },
  { fn: () => zopfli.gzipSync, expect: is.function },
  { fn: () => zopfli.deflateSync, expect: is.function },
  { fn: () => zopfli.zlibSync, expect: is.function },
  // The default export is the stream class itself; direct instantiation works
  { fn: () => new zopfli('gzip') instanceof stream.Transform, expect: true },
  // The broken native adler32 export was removed (it produced wrong checksums
  // and was unused; zopfli computes the zlib trailer itself in C).
  { fn: () => /** @type {Record<string, unknown>} */ (binding).adler32, expect: is.undef },
  { fn: () => binding.pngcompress, expect: is.function },
]
