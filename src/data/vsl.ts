import data from './vslChapters.json';
import dataV36 from './vslV36Chapters.json';
import dataV37 from './vslV37Chapters.json';
import dataV38 from './vslV38Chapters.json';

export type VslChapter = { title: string; startSec: number };

/** Shape any VslPlayer video must have. `extraNote` is shown above the standard footnote. */
export type VslVideo = {
  videoSrc: string;
  posterSrc: string;
  seconds: number;
  chapters: VslChapter[];
  extraNote?: string;
  /** Optional English captions (WebVTT) offered in the player's captions menu, off by default. */
  captionsSrc?: string;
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

/**
 * The v3.7 VSL (16:25): v3.6 with three b-roll swaps (a person scrolling a phone under the opening
 * words, a handshake under "you land a client", a tired man at a late-night desk under "three
 * clients, five clients, ten"). Same audio, length and chapters as v3.6. Kept as a separate video:
 * <VslPlayer vsl={VSL_V37} sectionId="vsl-v37" />. Files: public/vsl/smartvideo-go-vsl-v3.7.mp4
 * and .jpg; chapters in vslV37Chapters.json.
 */
export const VSL_V37: VslVideo = {
  videoSrc: '/vsl/smartvideo-go-vsl-v3.7.mp4',
  posterSrc: '/vsl/smartvideo-go-vsl-v3.7.jpg',
  seconds: dataV37.seconds as number,
  chapters: dataV37.chapters as VslChapter[],
  extraNote: 'The cutaway scenes are AI-generated MuAPI footage that illustrates each line.',
};

/**
 * The v3.8 VSL (16:26): v3.7 after the first full watch-through review. Balance and credit amounts
 * are masked everywhere they showed, the white page-load flashes are gone, a visible "&amp;" is
 * covered, the handshake and late-night b-roll clips are replaced (AI artifacts in the old ones),
 * and the last line is complete ("Click the button on this page", it used to stop after "Click
 * the"), and the "different business, different logo" line (6:27) is re-voiced because the screen still
 * shows the first business. Chapters are unchanged (the last second is a held end card). Kept as a separate video:
 * <VslPlayer vsl={VSL_V38} sectionId="vsl-v38" />. Files: public/vsl/smartvideo-go-vsl-v3.8.mp4
 * and .jpg; chapters in vslV38Chapters.json.
 */
export const VSL_V38: VslVideo = {
  videoSrc: '/vsl/smartvideo-go-vsl-v3.8.mp4',
  posterSrc: '/vsl/smartvideo-go-vsl-v3.8.jpg',
  seconds: dataV38.seconds as number,
  chapters: dataV38.chapters as VslChapter[],
  captionsSrc: '/vsl/smartvideo-go-vsl-v3.8.vtt',
  extraNote: 'The cutaway scenes are AI-generated MuAPI footage that illustrates each line.',
};
