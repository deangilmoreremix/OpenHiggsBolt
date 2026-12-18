'use client';
import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';

/**
 * Calls `onFrame` from requestAnimationFrame at most `fps` times a second.
 * Returns a function that stops the loop.
 */
export function startFrameCap(fps: number, onFrame: () => void): () => void {
  const step = 1000 / fps;
  let last = -Infinity;
  let id = 0;
  const tick = (now: number) => {
    // 1 ms of slack so a 60 Hz display (16.7 ms frames) lands on every second frame.
    if (now - last >= step - 1) {
      last = now;
      onFrame();
    }
    id = requestAnimationFrame(tick);
  };
  id = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(id);
}

/**
 * Caps a `frameloop="demand"` Canvas at `fps`. The landing scenes move slowly,
 * so 30 fps looks the same as 60 and halves the GPU work. Mount it only while
 * the scene is on screen.
 */
export default function FrameCap({ fps = 30 }: { fps?: number }) {
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => startFrameCap(fps, () => invalidate()), [fps, invalidate]);
  return null;
}
