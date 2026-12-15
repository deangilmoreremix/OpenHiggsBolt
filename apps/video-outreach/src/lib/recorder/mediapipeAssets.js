// The MediaPipe wasm files, bundled by Vite (`?url`). Kept in its own file so effects.js can be unit tested without the bundler.
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';

export { wasmLoaderPath, wasmBinaryPath };
