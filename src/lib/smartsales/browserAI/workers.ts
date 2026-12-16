/**
 * Worker factories. The `new Worker(new URL(...))` expressions must stay inline so Next/webpack can bundle each worker.
 *
 * ONNX Runtime's .wasm/.mjs files default to transformers.js' CDN (cdn.jsdelivr.net, static runtime code, no user data).
 * Set NEXT_PUBLIC_SMARTSALES_ORT_PATH to a same-origin folder holding ort-wasm-simd-threaded.jsep.{mjs,wasm} to remove that host.
 */
import type { WorkerFactory } from './workerClient';

export const ortWasmPaths = (): string | undefined => (typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_SMARTSALES_ORT_PATH : undefined) || undefined;

export const llmWorkerFactory: WorkerFactory = () => new Worker(new URL('./llm.worker.ts', import.meta.url), { type: 'module' }) as never;
export const kokoroWorkerFactory: WorkerFactory = () => new Worker(new URL('./kokoro.worker.ts', import.meta.url), { type: 'module' }) as never;
export const whisperWorkerFactory: WorkerFactory = () => new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module' }) as never;
