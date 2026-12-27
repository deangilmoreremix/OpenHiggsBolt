// Ported from Remotion Recorder (https://github.com/remotion-dev/recorder, commit 4c09934),
// src/helpers/start-media-recorder.ts: one recorder per source, saved every 10 s, stopped as soon
// as any of its tracks ends (otherwise the file's timestamps come out corrupt).
import { findGoodSupportedCodec, getExtension } from './codec.js';
import { createFileStorage } from './fileStorage.js';
import { startJournal } from './recoveryJournal.js';

export const MEDIA_RECORDER_OPTIONS = {
  audioBitsPerSecond: 128000,
  videoBitsPerSecond: 8 * 4000000,
  videoKeyFrameIntervalDuration: 2 * 1000,
};
// A piece every 5 s: that is also how much of a take a crash can cost (each piece is copied to the recovery journal).
export const SAVE_EVERY_MS = 5_000;

export async function startMediaRecorder({ prefix, timestamp, stream, audioOnly = false, Recorder = globalThis.MediaRecorder, storage, recorderOptions = {}, journalIdb, onJournalError = null }) {
  const mimeType = findGoodSupportedCodec(stream.getAudioTracks().length > 0, { audioOnly, Recorder });
  const extension = audioOnly ? 'webm' : getExtension(mimeType);
  const filename = `${prefix}${timestamp}.${extension}`;
  // recorderOptions lets a caller with a size budget (e.g. a visitor's video reply) lower the bitrates.
  const options = audioOnly ? { audioBitsPerSecond: MEDIA_RECORDER_OPTIONS.audioBitsPerSecond, mimeType, ...recorderOptions } : { ...MEDIA_RECORDER_OPTIONS, mimeType, ...recorderOptions };
  const recorder = new Recorder(stream, options);
  const stored = await createFileStorage(filename, mimeType, { storage });
  // Every piece is also copied into IndexedDB, because the file above is only committed when the take is closed:
  // after a crash or a closed tab the journal is what lets the take be recovered (recoveryJournal.js).
  const journal = await startJournal({ id: filename, prefix, mimeType, startedAt: timestamp, idb: journalIdb, onError: onJournalError });
  const writer = {
    ...stored,
    write: (data) => { journal.add(data); return stored.write(data); },
    release: async () => { await journal.remove(); return stored.release(); },
  };

  const periodic = new AbortController();
  recorder.addEventListener('dataavailable', ({ data }) => { if (data?.size) writer.write(data); }, { signal: periodic.signal });

  let stopped = null;
  const stopAndWaitUntilDone = () => {
    if (stopped) return stopped;
    periodic.abort();
    const controller = new AbortController();
    stopped = new Promise((resolve, reject) => {
      recorder.addEventListener('error', () => reject(new Error(`Error recording ${prefix}`)), { once: true, signal: controller.signal });
      recorder.addEventListener('dataavailable', ({ data }) => {
        writer.write(data).then(() => resolve({
          prefix, mimeType, endDate: Date.now(),
          data: () => writer.save(),
          releaseData: () => writer.release(),
        })).catch(reject);
      }, { once: true, signal: controller.signal });
      if (recorder.state === 'inactive') reject(new Error(`Recorder for ${prefix} already stopped`));
      else recorder.stop();
    });
    stopped.finally(() => controller.abort()).catch(() => {});
    return stopped;
  };

  for (const track of stream.getTracks()) track.addEventListener('ended', () => { stopAndWaitUntilDone().catch(() => {}); }, { once: true });

  recorder.start(SAVE_EVERY_MS);
  // Save what has been recorded so far now (the page is being hidden or closed, or something went wrong), instead of waiting for the next piece.
  const checkpoint = () => { try { if (recorder.state === 'recording') recorder.requestData(); } catch { /* the recorder is stopping */ } };
  return { recorder, stream, mimeType, stopAndWaitUntilDone, checkpoint };
}
