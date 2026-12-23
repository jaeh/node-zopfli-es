// Mirror the hand-written native addon typings into the emitted types/
// directory, so the declarations tsc produces for lib/binding.js resolve
// standalone (they reference ./binding/zopfli.node).
import { copyFileSync, mkdirSync } from 'fs'

mkdirSync('types/binding', { recursive: true })
copyFileSync('lib/binding/zopfli.node.d.ts', 'types/binding/zopfli.node.d.ts')
