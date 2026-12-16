/**
 * MediaPipe Tasks Vision runtime (Apache-2.0), loaded on demand. The WASM
 * engine is bundled from node_modules (same `new URL(..., import.meta.url)` pattern as the LaMa
 * worker), so it always matches the installed @mediapipe/tasks-vision version
 * and nothing is fetched from a third-party host.
 */
// `new URL(path, import.meta.url)` names the file for the bundler (Next/webpack and Vite alike) and yields its served address.
const wasmLoaderUrl = new URL('../../../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js', import.meta.url).href;
const wasmBinaryUrl = new URL('../../../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm', import.meta.url).href;

let visionPromise = null;

/** @returns {Promise<{ vision: typeof import('@mediapipe/tasks-vision'), fileset: { wasmLoaderPath: string, wasmBinaryPath: string } }>} */
export function loadMediaPipe() {
  if (!visionPromise) {
    visionPromise = import('@mediapipe/tasks-vision').then((vision) => ({
      vision,
      fileset: {
        wasmLoaderPath: new URL(wasmLoaderUrl, self.location.href).href,
        wasmBinaryPath: new URL(wasmBinaryUrl, self.location.href).href,
      },
    }));
    visionPromise.catch(() => { visionPromise = null; });
  }
  return visionPromise;
}
