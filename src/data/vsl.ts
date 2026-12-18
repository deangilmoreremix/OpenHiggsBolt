import data from './vslChapters.json';

export type VslChapter = { title: string; startSec: number };

/**
 * The main sales video. To replace it after a re-render: overwrite public/vsl/smartvideo-go-vsl.mp4
 * (and the .jpg poster), then update `seconds` and the chapter start times in vslChapters.json.
 */
export const VSL = {
  videoSrc: '/vsl/smartvideo-go-vsl.mp4',
  posterSrc: '/vsl/smartvideo-go-vsl.jpg',
  seconds: data.seconds as number,
  chapters: data.chapters as VslChapter[],
} as const;
