import { holdReferrer } from './videoReferrer';

// Tries each address as a video, in turn, and reports the first that is one. Returns the way to give up.
export function probeVideo(addressList, found) {
  let stopped = false;
  let stopCurrent = () => {};
  const attempt = ([address, ...rest]) => {
    if (stopped || !address) return;
    const video = document.createElement('video');
    video.muted = true;
    video.preload = 'metadata';
    const release = holdReferrer(address);
    stopCurrent = () => { release(); video.removeAttribute('src'); video.load(); };
    video.addEventListener('loadedmetadata', () => { release(); if (!stopped) found(address); }, { once: true });
    video.addEventListener('error', () => { release(); attempt(rest); }, { once: true });
    video.src = address;
  };
  attempt(addressList);
  return () => { stopped = true; stopCurrent(); };
}
