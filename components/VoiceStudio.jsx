'use client';

// Voice Studio tab: VoiceStudio's own screens (public/voice-studio, built from our fork by scripts/update-voice-studio.mjs), framed from
// this origin so they use this app's Clerk session. They talk to /api/voice; opening them never starts the GPU.
export default function VoiceStudio() {
  return (
    <iframe
      title="Voice Studio"
      src="/voice-studio/index.html"
      allow="microphone; clipboard-read; clipboard-write; fullscreen; autoplay"
      className="absolute inset-0 h-full w-full border-0 bg-[#050505]"
    />
  );
}
