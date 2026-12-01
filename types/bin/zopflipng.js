#!/usr/bin/env node
import fs from 'fs';
import { cli } from '@magic/cli';
import zopfli from '../lib/zopfli.js';
/**
 * Flags that consume a value (cannot be treated as boolean).
 * Everything else starting with `-` is a boolean flag.
 */
const VALUE_FLAGS = new Set(['-i', '--iterations', '-l', '--iterations_large']);
/**
 * Extract positional (non-flag) arguments from process.argv.
 * Skips the value following a value-accepting flag.
 */
const positional = (() => {
    const slice = process.argv.slice(2);
    const out = [];
    for (let i = 0; i < slice.length; i++) {
        const arg = slice[i];
        if (VALUE_FLAGS.has(arg)) {
            i++; // skip the value
        }
        else if (!arg.startsWith('-')) {
            out.push(arg);
        }
    }
    return out;
})();
const parsed = cli({
    options: [
        ['--lossy_transparent'],
        ['--lossy'],
        ['--iterations', '-i'],
        ['--iterations_large', '-l'],
    ],
    default: {
        '--iterations': 15,
        '--iterations_large': 5,
    },
    single: ['--iterations', '--iterations_large'],
    pureArgv: true,
    help: {
        name: `node-zopfli-es v${process.env.npm_package_version || '1.0.0'} - zopflipng`,
        text: 'Compress PNG images.',
        options: {
            '--lossy_transparent': 'allow altering hidden colors of fully transparent pixels',
            '--lossy': 'convert 16-bit per channel images to 8-bit per channel',
            '--iterations': 'number of iterations for small images < 200 KiB',
            '--iterations_large': 'number of iterations for large images > 200 KiB',
            '--help': 'show help and exit',
        },
    },
});
const options = {
    // Native pngcompress expects numbers (0/1) for boolean flags, not JS booleans.
    lossy_transparent: parsed.args.lossy_transparent ? 1 : 0,
    lossy_8bit: parsed.args.lossy ? 1 : 0,
    filter_strategies: [],
    auto_filter_strategy: 1,
    use_zopfli: 1,
    num_iterations: Number(parsed.args.iterations) || 15,
    num_iterations_large: Number(parsed.args.iterations_large) || 5,
    // block_split_strategy intentionally omitted: the native parser for this
    // option is broken (always throws "Wrong value"); the native default
    // (1 = "first") applies instead.
};
if (typeof positional[0] !== 'string') {
    console.log('You must provide a file to compress');
    process.exit(1);
}
if (typeof positional[1] !== 'string') {
    console.log('You must provide a destination file');
    process.exit(1);
}
if (fs.existsSync(positional[0])) {
    const err = zopfli.pngcompress(positional[0], positional[1], options);
    if (err) {
        console.error(`pngcompress failed with error code ${err}`);
        process.exit(1);
    }
}
else {
    console.log('File ' + positional[0] + " doesn't exist");
    process.exit(1);
}
