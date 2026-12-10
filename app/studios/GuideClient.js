'use client';
import { useEffect } from 'react';
import { wireTourVideo, wireWalkthrough } from '../../src/studioGuides/renderGuide.js';

// The guide HTML is server-rendered; this only attaches the play-button behaviour once it is in the page.
export default function GuideClient() {
  useEffect(() => {
    wireTourVideo(document);
    wireWalkthrough(document);
  }, []);
  return null;
}
