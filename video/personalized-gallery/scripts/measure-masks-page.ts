// Runs inside Chromium for measure-masks.cjs: measures a clip's presenter masks with the app's own segmentation (MediaPipe selfie model)
// and hands them back in the saved-file form (cutout/maskFile.ts).
import { ensureMasks, getMaskResult } from '@/shared/personalization/preview/cutout/maskStore';
import { encodeMaskFile } from '@/shared/personalization/preview/cutout/maskFile';

(window as unknown as { measure: (url: string) => Promise<unknown> }).measure = async (url: string) => {
  await ensureMasks(url);
  const result = getMaskResult(url);
  if (!result) throw new Error(`no masks for ${url}`);
  return encodeMaskFile(result);
};
