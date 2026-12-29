import data from './vslChapters.json';
import dataV36 from './vslV36Chapters.json';

export type VslChapter = { title: string; startSec: number };

/** Shape any VslPlayer video must have. `extraNote` is shown above the standard footnote. */
export type VslVideo = {
  videoSrc: string;
  posterSrc: string;
  seconds: number;
  chapters: VslChapter[];
  extraNote?: string;
};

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

/**
 * The v3.6 VSL (16:25), kept as a separate video so it can be placed on any landing page without
 * touching the main one: <VslPlayer vsl={VSL_V36} sectionId="vsl-v36" />. It has generated cutaway
 * b-roll matched to the narration (a cafe owner, a family-run restaurant, a realtor) and real studio
 * results. Files: public/vsl/smartvideo-go-vsl-v3.6.mp4 and .jpg; chapters in vslV36Chapters.json.
 */
export const VSL_V36: VslVideo = {
  videoSrc: '/vsl/smartvideo-go-vsl-v3.6.mp4',
  posterSrc: '/vsl/smartvideo-go-vsl-v3.6.jpg',
  seconds: dataV36.seconds as number,
  chapters: dataV36.chapters as VslChapter[],
  extraNote: 'The cutaway scenes are AI-generated MuAPI footage that illustrates each line.',
};
