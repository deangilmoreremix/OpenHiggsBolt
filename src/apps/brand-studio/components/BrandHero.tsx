'use client';

// Empty-state hero shared by every studio: tilted sample cards, kicker, cyan studio name, one line of copy.
// Markup mirrors packages/studio/src/components/LipSyncStudio.jsx (empty state).
const SAMPLES = [
  'https://d3adwkbyhxyrtq.cloudfront.net/webassets/videomodels/sdxl-image.avif',
  'https://d3adwkbyhxyrtq.cloudfront.net/webassets/videomodels/chroma-image.avif',
  'https://d3adwkbyhxyrtq.cloudfront.net/webassets/videomodels/neta-lumina.avif',
  'https://d3adwkbyhxyrtq.cloudfront.net/webassets/videomodels/perfect-pony-xl.avif',
];
const CARD = [
  'w-[4.5rem] h-[5.5rem] sm:w-24 sm:h-28 rounded-2xl -rotate-[12deg]',
  'w-[4.5rem] h-[5.5rem] sm:w-24 sm:h-28 rounded-2xl -rotate-[4deg] -ml-3 sm:-ml-4',
  'w-[4.5rem] h-[4.5rem] sm:w-24 sm:h-24 rounded-full rotate-[6deg] -ml-3 sm:-ml-4',
  'w-[4.5rem] h-[5.5rem] sm:w-24 sm:h-28 rounded-2xl rotate-[12deg] -ml-3 sm:-ml-4',
];

export default function BrandHero({ title = 'Brand Studio', subtitle }: { title?: string; subtitle: string }) {
  return (
    <div className="flex flex-col items-center justify-center w-full min-h-full pt-6 pb-72 sm:pb-52 lg:pb-32 animate-fade-in-up">
      <div className="flex items-center justify-center gap-1.5 md:gap-3 mb-10 select-none">
        {SAMPLES.map((src, i) => (
          <div key={src} className={`${CARD[i]} border border-white/10 shadow-2xl hover:rotate-0 hover:scale-110 hover:z-20 transition-all duration-300 overflow-hidden bg-white/[0.01] flex-shrink-0`}>
            <img src={src} alt="" className="w-full h-full object-cover" />
          </div>
        ))}
      </div>
      <h1 className="text-2xl sm:text-4xl md:text-5xl font-extrabold tracking-tight mb-4 text-center px-4 flex flex-col items-center">
        <span className="text-white font-black uppercase text-xl sm:text-3xl tracking-wide mb-1 opacity-90">Start creating with</span>
        <span className="text-[#22d3ee] font-black uppercase text-2xl sm:text-4xl sm:mt-1 tracking-tight">{title}</span>
      </h1>
      <p className="text-white/40 text-xs sm:text-sm font-medium tracking-wide text-center max-w-lg leading-relaxed px-4">{subtitle}</p>
    </div>
  );
}
