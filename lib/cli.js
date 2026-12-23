'use strict'

/**
 * Extract positional (non-flag) arguments from an argv array.
 *
 * Flags listed in `valueFlags` consume the next argument as their value, so
 * both the flag and its value are skipped. Every other argument starting with
 * `-` is treated as a boolean flag and skipped.
 *
 * @param {Set<string>} valueFlags Flags that consume the next argument as a value.
 * @param {string[]} argv Arguments to parse, e.g. process.argv.slice(2).
 * @returns {string[]} The positional arguments, in order.
 */
export const positionalArgs = (valueFlags, argv) => {
  /** @type {string[]} */
  const out = []
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (valueFlags.has(arg)) {
      i++ // skip the value
    } else if (!arg.startsWith('-')) {
      out.push(arg)
    }
  }
  return out
}
