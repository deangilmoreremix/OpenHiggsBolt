import React, { useLayoutEffect, useRef } from 'react';
import { holdReferrer } from './videoReferrer';

// A video's first frame, asked for the way its host accepts.
export default function FirstFrame({ url, onError, className }) {
  const release = useRef(() => {});
  useLayoutEffect(() => {
    release.current = holdReferrer(url);
    return () => release.current();
  }, [url]);
  return (
    <video src={`${url}#t=0.1`} muted playsInline preload="metadata" className={className}
      onLoadedData={() => release.current()} onError={() => { release.current(); onError?.(); }} />
  );
}
