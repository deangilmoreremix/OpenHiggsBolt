'use client';
import { useCallback, useRef, useState, type RefObject } from 'react';
import { VSL, type VslVideo } from '@/data/vsl';

const fmt = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

/**
 * The main overview video for the hero. A big play-arrow overlay makes it obvious this is a video,
 * and disappears once playing. preload="none": nothing downloads until play. Chapters seek and play.
 */
export default function VslPlayer({ vsl = VSL, sectionId = 'vsl' }: { vsl?: VslVideo; sectionId?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);

  const chapterAt = useCallback(
    (t: number) => {
      let idx = 0;
      vsl.chapters.forEach((c, i) => {
        if (t >= c.startSec - 0.25) idx = i;
      });
      return idx;
    },
    [vsl.chapters],
  );

  const play = useCallback(() => {
    const v = videoRef.current;
    if (v) void Promise.resolve(v.play()).catch(() => {});
  }, []);

  const seek = useCallback(
    (index: number) => {
      const v = videoRef.current;
      if (!v) return;
      const start = vsl.chapters[index].startSec;
      const go = () => {
        v.currentTime = start;
        void Promise.resolve(v.play()).catch(() => {});
      };
      setActive(index);
      if (v.readyState >= 1) go();
      else {
        v.addEventListener('loadedmetadata', go, { once: true });
        v.load();
      }
    },
    [vsl.chapters],
  );

  return (
    <div id={sectionId} className="scroll-mt-24">
      <div className="landing-frame relative bg-black">
        <video
          ref={videoRef as RefObject<HTMLVideoElement>}
          className="block aspect-video w-full bg-black"
          controls={started}
          playsInline
          preload="none"
          poster={vsl.posterSrc}
          aria-label="SmartVideo GO overview video"
          onPlay={() => {
            setPlaying(true);
            setStarted(true);
          }}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onTimeUpdate={(e) => {
            const idx = chapterAt(e.currentTarget.currentTime);
            setActive((prev) => (prev === idx ? prev : idx));
          }}
        >
          <source src={vsl.videoSrc} type="video/mp4" />
          {vsl.captionsSrc ? (
            <track kind="captions" src={vsl.captionsSrc} srcLang="en" label="English" />
          ) : null}
        </video>
        {!playing && (
          <button
            type="button"
            onClick={play}
            aria-label="Play the overview video"
            data-vsl-play
            className="group absolute inset-0 grid place-items-center bg-black/30 transition hover:bg-black/20"
          >
            <span className="grid h-20 w-20 place-items-center rounded-full bg-gradient-to-br from-cyan-400 to-purple-500 shadow-2xl shadow-cyan-500/30 transition group-hover:scale-110 md:h-28 md:w-28">
              <svg viewBox="0 0 24 24" className="ml-1 h-9 w-9 fill-black md:h-12 md:w-12" aria-hidden="true">
                <path d="M8 5v14l11-7z" />
              </svg>
            </span>
            <span className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-4 py-1.5 text-xs font-semibold text-white backdrop-blur md:text-sm">
              Watch the {Math.round(vsl.seconds / 60)}-minute overview
            </span>
          </button>
        )}
      </div>

      <ol className="mt-4 flex flex-wrap justify-center gap-2" aria-label="Video chapters">
        {vsl.chapters.map((chapter, i) => {
          const isActive = i === active && started;
          return (
            <li key={chapter.title}>
              <button
                type="button"
                onClick={() => seek(i)}
                aria-current={isActive ? 'true' : undefined}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  isActive ? 'border-transparent bg-gradient-to-r from-cyan-400 to-purple-500 text-black' : 'border-white/15 bg-white/[0.04] text-white/70 hover:bg-white/[0.08]'
                }`}
              >
                {chapter.title} <span className={isActive ? 'text-black/60' : 'text-white/40'}>{fmt(chapter.startSec)}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-center text-xs text-white/40">{vsl.extraNote ? `${vsl.extraNote} ` : null}The studio results shown are real MuAPI output from this account: new runs made for this video, and finished runs shown in the studio's history. The SmartDownloader scene is the live app fetching, downloading and transcribing a free, openly licensed film. The personalization walkthrough uses a sample business. Generating your own uses your own MuAPI key.</p>
    </div>
  );
}
