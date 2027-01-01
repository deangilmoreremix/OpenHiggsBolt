'use client';
import type { SyntheticEvent } from 'react';

type Testimonial = { id: string; name: string; result: string };

// One story at a time.
function pauseOthers(event: SyntheticEvent<HTMLDivElement>) {
  const playing = event.target;
  event.currentTarget.querySelectorAll('video').forEach((video) => {
    if (video !== playing) video.pause();
  });
}

/** Customer testimonial videos. Each result is what that customer reported; keep the disclaimer with them. */
export default function TestimonialVideos({ testimonials }: { testimonials: Testimonial[] }) {
  return (
    <div>
      <h2 className="text-center text-4xl font-black tracking-tight md:text-5xl">What customers reported after using personalized video</h2>
      <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3" onPlayCapture={pauseOthers}>
        {testimonials.map((t) => (
          <figure key={t.id} className="landing-card overflow-hidden rounded-3xl">
            <video
              className="aspect-video w-full bg-black"
              controls
              playsInline
              preload="none"
              poster={`/testimonials/${t.id}.jpg`}
              src={`/testimonials/${t.id}.mp4`}
              aria-label={`${t.name}: ${t.result}`}
            >
              <track kind="captions" srcLang="en" label="English" src={`/testimonials/${t.id}.vtt`} />
            </video>
            <figcaption className="p-5">
              <div className="font-bold text-white">{t.name}</div>
              <div className="text-sm text-white/60">{t.result}</div>
            </figcaption>
          </figure>
        ))}
      </div>
      <p className="mt-8 text-center text-sm text-white/60">Results reported by customers using VideoRemix. They are not typical, and individual results vary.</p>
    </div>
  );
}
