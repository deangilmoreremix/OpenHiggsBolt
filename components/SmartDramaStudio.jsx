'use client';

// AI Micro Drama tab: SmartDrama (apps/smartdrama, built from AID Studio), exported to public/smartdrama-app by
// `pnpm run build:smartdrama` and framed from the same origin, so it signs in with this app's Clerk session.
export default function SmartDramaStudio() {
  return (
    <iframe
      title="AI Micro Drama"
      src="/smartdrama-app/"
      allow="clipboard-read; clipboard-write; fullscreen; microphone; camera; autoplay"
      className="absolute inset-0 h-full w-full border-0 bg-[#030303]"
    />
  );
}
