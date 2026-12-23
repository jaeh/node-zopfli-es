declare namespace _default {
  export { deflate }
  export { deflateSync }
  export { pngcompress }
}
export default _default
export type NativeBinding = {
  deflate: (
    input: Buffer,
    format: string,
    options: Record<string, unknown>,
    callback: (err: Error | null, out: Buffer | null) => void,
  ) => void
  deflateSync: (input: Buffer, format: string, options: Record<string, unknown>) => Buffer
  pngcompress: (input: string, output: string, options: Record<string, unknown>) => number
}
export const deflate: (
  input: Buffer,
  format: string,
  options: Record<string, unknown>,
  callback: (err: Error | null, out: Buffer | null) => void,
) => void
export const deflateSync: (
  input: Buffer,
  format: string,
  options: Record<string, unknown>,
) => Buffer
export const pngcompress: (
  input: string,
  output: string,
  options: Record<string, unknown>,
) => number
