# node-zopfli-es

---

[![NPM version][npm-image]][npm-url]
[![CI][ci-image]][ci-url]

Node.js bindings for [Zopfli](https://en.wikipedia.org/wiki/Zopfli) compression library.
Compress gzip files 5% better compared to gzip.

It is considerably slower than gzip (~100x) so you may want to use it only for static content and cached resources.

Requires Node.js `>=22.22.2`, matching the node-gyp 13 toolchain used when building from source. Prebuilt N-API binaries are ABI-stable across Node versions.

## Prerequisites for building

- Python 3
- GCC and Make (Unix) or Visual Studio (Windows), see [Node Building tools](https://github.com/nodejs/node-gyp#installation)

## Install

```shell
npm install node-zopfli-es
```

or if you want the CLIs globally

```shell
npm install -g node-zopfli-es
```

Prebuilt N-API binaries ship for linux x64 (glibc + musl), linux arm64
(glibc), macOS arm64 and Windows x64 — on those platforms no compiler is
needed, even with `--ignore-scripts`. macOS x64 is best effort; if its
prebuild is unavailable it falls back to a source build like other
unsupported platforms, which compile via node-gyp on install (see build
prerequisites below).

## Usage examples

### Binary (from command line)

To gzip a file

```shell
zopfli file.txt
```

Flags:

```shell
--deflate          raw deflate (without container)
--zlib             deflate using zlib container
--gzip             deflate using gzip container
--ext, -e          overwrite default file extension
--iterations, -i   number of iterations (higher = smaller = slower, default 15)
                   (aliases: --iter, --iters)
--verbose, -v      verbose output
--verbose_more     verbose output including every iteration cost
```

The format flags (`--deflate`, `--zlib`, `--gzip`) are mutually exclusive;
combining them is an error. Default: gzip.

Multiple files can be given in one invocation: `zopfli a.txt b.txt`.

To compress a png file

```shell
zopflipng file.png out.png
```

Flags:

```shell
--lossy_transparent  allow altering hidden colors of fully transparent pixels
--lossy              convert 16-bit per channel images to 8-bit per channel
--iterations, -i     number of iterations for small images < 200 KiB (default 15)
--iterations_large, -l
                     number of iterations for large images > 200 KiB (default 5)
```

#### Stream (async):

```js
import fs from 'fs'

import zopfli from 'node-zopfli-es'

fs.createReadStream('file.js')
  .pipe(zopfli.createGzip(options))
  .pipe(fs.createWriteStream('file.js.gz'))
```

Instead of `zopfli.createGzip`, you can also use

```js
new Zopfli('gzip', options)
```

#### Buffer (async):

```js
import zopfli from 'node-zopfli-es'

const input = Buffer.from('I want to be compressed')
zopfli.deflate(input, options, function (err, deflated) {})
zopfli.zlib(input, options, function (err, zlibed) {})
zopfli.gzip(input, options, function (err, gziped) {})
```

#### Buffer (sync):

```js
import zopfli from 'node-zopfli-es'

const input = Buffer.from('I want to be compressed')
const deflated = zopfli.deflateSync(input, options)
const zlibed = zopfli.zlibSync(input, options)
const gziped = zopfli.gzipSync(input, options)
```

### API

#### compress(input, [format = 'deflate', options = {}, callback])

`input` is the input buffer (or string)

`format` can be one of `deflate`, `zlib` and `gzip`, `deflate` is the default if omitted

`callback`, if present, gets two arguments
`(err, buffer)` where `err` is an error object, if any, and `buffer` is the compressed data.

If format is a function and callback is not, format is set to `deflate` and callback gets set
If options is a function and callback is not, options are set to `{}` and callback gets set

If no callback is provided, it returns an A+ Promise.

Note: if `input` is missing or falsy, the functions **return** an `Error` object
(synchronously) instead of throwing or rejecting — check the return value if
you pass user input.

##### aliases

`deflate`, `zlib` and `gzip` methods are aliases on `compress` without `format` argument.

#### deflate(input, [options = {}, callback])

#### zlib(input, [options = {}, callback])

#### gzip(input, [options = {}, callback])

#### Options

Here are the options with defaults values you can pass to zopfli:

```js
{
  verbose: false,
  verbose_more: false,
  numiterations: 15,
  blocksplitting: true,
  blocksplittinglast: false,
  blocksplittingmax: 15,
}
```

#### PNG

```js
// Synchronous PNG compression. Returns a native error code (0 = success).
// Options are the zopflipng options as numbers/arrays, see bin/zopflipng.js.
const err = zopfli.pngcompress(inputFile, outputFile, {
  lossy_transparent: 0,
  lossy_8bit: 0,
  auto_filter_strategy: 1,
  use_zopfli: 1,
  num_iterations: 15,
  num_iterations_large: 5,
})
```

##### numiterations

Maximum amount of times to rerun forward and backward pass to optimize LZ77 compression cost. Good values: 10, 15 for small files, 5 for files over several MB in size or it will be too slow.

##### blocksplitting

If true, splits the data in multiple deflate blocks with optimal choice for the block boundaries. Block splitting gives better compression.

##### blocksplittinglast

If true, chooses the optimal block split points only after doing the iterative LZ77 compression. If false, chooses the block split points first, then does iterative LZ77 on each individual block. Depending on the file, either first or last gives the best compression.

##### blocksplittingmax

Maximum amount of blocks to split into (0 for unlimited, but this can give extreme results that hurt compression on some files).

## Build from sources

```shell
git clone https://github.com/jaeh/node-zopfli-es --recursive
cd node-zopfli-es
npm install
```

`npm install` loads a bundled prebuild when one matches your platform, and
otherwise compiles the addon via node-gyp (triggered by `binding.gyp`).
Releases are cut by tagging `v*`: the release workflow builds the prebuilds
for all supported platforms and publishes to npm with provenance (trusted
publishing must be enabled once for this package on npmjs.com).

## Tests

[@magic/test](https://github.com/magic/test) is used. `npm test` runs the suite
with coverage over `lib` (the CLIs are exercised by the suite, but they run
as child processes and are not part of the coverage table).

```shell
npm test
```

Fast testing without coverage:

```shell
npx t -p
```

## Formatting

[@magic/format](https://github.com/magic/format) wraps
[oxfmt](https://github.com/oxc-project/oxfmt):

```shell
# format files in place
npm run format

# list files that need formatting (exit 1 if any)
npm run format:check
```

## Typescript

Type definitions are bundled with the package, generated from the JSDoc
annotations in `lib/` (`npm run types`, run automatically on publish). No
`@types` package needed — the old `@types/node-zopfli-es` on DefinitelyTyped
is no longer required (and was missing `pngcompress` and string inputs).

```ts
import Zopfli from 'node-zopfli-es'

const gz: Buffer | null = await Zopfli.gzip('data', { numiterations: 10 })
```

[npm-image]: https://img.shields.io/npm/v/node-zopfli-es.svg
[npm-url]: https://www.npmjs.com/package/node-zopfli-es
[ci-image]: https://github.com/jaeh/node-zopfli-es/actions/workflows/ci.yml/badge.svg
[ci-url]: https://github.com/jaeh/node-zopfli-es/actions/workflows/ci.yml
