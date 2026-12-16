/**
 * The only file that knows where this app keeps its on-device ML code. `engine.ts` is identical in both apps and loads
 * everything through these five functions. (remix-new-editor has its own copy that points at its editor's `lib/editor/ml`.)
 * Here the ML modules live next to the modal in `./ml/` and speech to text is the shared Caption Studio core.
 *
 * The modules are plain JS, so each interface below states exactly what `engine.ts` calls on it. TypeScript's own guess from the
 * JS is not used: it misses options that are destructured with defaults, which is how a wrong call would slip through.
 */
export interface MlProgress { stage?: string; progress?: number; message?: string }
export interface MlRunOptions { signal?: AbortSignal; transfer?: Transferable[]; onProgress?: (p: MlProgress) => void }

export interface MlClient {
  runLocalTask(task: string, input: unknown, opts?: MlRunOptions): Promise<unknown>
  preloadModel(key: string, opts?: { onProgress?: (p: MlProgress) => void; signal?: AbortSignal }): Promise<unknown>
  isModelCached(key: string): Promise<boolean>
  terminateLocalAI(): void
}
export interface MlRegistry { LOCAL_MODELS?: Record<string, { label: string; feature: string; sizeMB: number; license: string } | undefined> }
export interface MlFrames {
  grabFrame(src: string, sec: number, opts?: { maxSize?: number; image?: boolean; signal?: AbortSignal }): Promise<unknown>
  canvasImageData(canvas: unknown): { width: number; height: number; data: ArrayLike<number> }
}
export interface MlUpscale { upscaleImage(src: string, opts?: { maxInput?: number; tile?: number; onProgress?: (p: MlProgress) => void; signal?: AbortSignal }): Promise<Blob> }
export interface MlTranscribe {
  transcribeInBrowser(src: string, opts?: { model?: string; language?: string; onProgress?: (p: MlProgress) => void; signal?: AbortSignal }): Promise<{ text?: string; captions?: unknown[] }>
}

export const loadClient = (): Promise<MlClient> => import('./ml/mlClient.js') as unknown as Promise<MlClient>
export const loadRegistry = (): Promise<MlRegistry> => import('./ml/modelRegistry.js') as unknown as Promise<MlRegistry>
export const loadFrames = (): Promise<MlFrames> => import('./ml/frameGrab.js') as unknown as Promise<MlFrames>
export const loadUpscale = (): Promise<MlUpscale> => import('./ml/upscale.js') as unknown as Promise<MlUpscale>
export const loadTranscribe = (): Promise<MlTranscribe> => import('../../captionStudio/transcribeClient.js') as unknown as Promise<MlTranscribe>
