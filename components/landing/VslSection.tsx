'use client';
import { useCallback, useRef, useState, type RefObject } from 'react';
import Reveal from './Reveal';
import { VSL } from '@/data/vsl';

const fmt = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

/**
 * "Watch first": the main video, with chapters. The video uses preload="none" so nothing downloads until play.
 * The video shows sample results; generating your own needs your own MuAPI key (said in the note below it).
 */
export default function VslSection({ vsl = VSL, sectionId = 'vsl' }: { vsl?: typeof VSL; sectionId?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [active, setActive] = useState(0);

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
    <section id={sectionId} aria-labelledby={`${sectionId}-title`} className="relative scroll-mt-24 px-4 py-16 md:py-24">
      <div className="mx-auto max-w-6xl">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.3em] text-cyan-300">Watch first</p>
          <h2 id={`${sectionId}-title`} className="mt-3 text-3xl font-black tracking-tight md:text-5xl">
            The whole platform, in one watch.
          </h2>
          <p className="mt-4 text-base leading-7 text-white/60">
            {Math.round(vsl.seconds / 60)} minutes. See the free personalization first, then a fast pass through the studios. Jump to any chapter.
          </p>
        </div>

        <Reveal className="mt-10">
          <div className="landing-card grid gap-8 rounded-3xl p-5 md:p-7 lg:grid-cols-[1.45fr_1fr] lg:items-center">
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-black">
              <video
                ref={videoRef as RefObject<HTMLVideoElement>}
                className="aspect-video w-full bg-black"
                controls
                playsInline
                preload="none"
                poster={vsl.posterSrc}
                aria-label="SmartVideo GO overview video"
                onTimeUpdate={(e) => {
                  const idx = chapterAt(e.currentTarget.currentTime);
                  setActive((prev) => (prev === idx ? prev : idx));
                }}
              >
                <source src={vsl.videoSrc} type="video/mp4" />
              </video>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-white/40">Chapters</p>
              <ol className="mt-3">
                {vsl.chapters.map((chapter, i) => {
                  const isActive = i === active;
                  return (
                    <li key={chapter.title} className="border-b border-white/10 last:border-0">
                      <button
                        type="button"
                        onClick={() => seek(i)}
                        aria-current={isActive ? 'true' : undefined}
                        className="group flex w-full items-center gap-3 py-3 text-left"
                      >
                        <span
                          className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-black ${
                            isActive ? 'bg-gradient-to-br from-cyan-400 to-purple-500 text-black' : 'bg-white/10 text-white/70 group-hover:bg-white/15'
                          }`}
                        >
                          {i + 1}
                        </span>
                        <span className={`flex-1 text-sm font-semibold ${isActive ? 'text-white' : 'text-white/75 group-hover:text-white'}`}>
                          {chapter.title}
                        </span>
                        <span className="text-xs tabular-nums text-white/40">{fmt(chapter.startSec)}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>
        </Reveal>

        <p className="mx-auto mt-6 max-w-3xl text-center text-xs leading-6 text-white/40">
          Results in the video are sample content. Generating your own uses your own MuAPI key.
        </p>
      </div>
    </section>
  );
}
