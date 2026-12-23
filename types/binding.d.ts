declare namespace _default {
    export { deflate };
    export { deflateSync };
    export { pngcompress };
}
export default _default;
import { deflate } from "./binding/zopfli.node";
import { deflateSync } from "./binding/zopfli.node";
import { pngcompress } from "./binding/zopfli.node";
export { deflate, deflateSync, pngcompress };
