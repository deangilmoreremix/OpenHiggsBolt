'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import Link from 'next/link';
import useHeroVideoReady from '@/components/landing/useHeroVideoReady';
import { useReducedMotion } from '@/components/landing/useReducedMotion';

/**
 * Shared look for the sign-in, sign-up, password-reset and signed-out pages:
 * the homepage video wall of our personalized business videos (blurred and
 * dimmed), a soft cyan/violet glow, the animated SmartVideo logo and a short
 * tagline above a glowing card.
 *
 * The wall only loads after the page and the form have loaded (its poster shows
 * first), and reduced-motion visitors get the poster and the still logo.
 */
export default function AuthShell({ tagline, children }: { tagline: ReactNode; children: ReactNode }) {
  const videoReady = useHeroVideoReady();
  const reducedMotion = useReducedMotion();
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!videoReady || !video) return;
    if (reducedMotion) {
      video.pause();
      return;
    }
    video.load();
    video.play?.()?.catch?.(() => {});
  }, [videoReady, reducedMotion]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#050505] px-4">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden" data-testid="auth-bg">
        <video
          ref={videoRef}
          className="h-full w-full scale-105 object-cover opacity-50 blur-[3px]"
          muted
          loop
          playsInline
          preload="none"
          poster="/landing/hero-bg-poster.jpg"
          tabIndex={-1}
        >
          {videoReady && <source src="/landing/hero-bg-sm.mp4" type="video/mp4" media="(max-width: 767px)" />}
          {videoReady && <source src="/landing/hero-bg.mp4" type="video/mp4" />}
        </video>
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(5,5,5,0.55)_0%,rgba(5,5,5,0.85)_60%,#050505_100%)]" />
        <div className="auth-glow auth-glow-cyan" />
        <div className="auth-glow auth-glow-violet" />
      </div>

      <div className="relative flex w-full max-w-[400px] flex-col items-center gap-4 py-10">
        <Link href="/" aria-label="SmartVideo GO home" className="auth-rise flex items-center mix-blend-screen">
          {reducedMotion ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/brand/logo-header.png" alt="SmartVideo GO" width={428} height={86} className="auth-logo h-11 w-auto mix-blend-screen" />
          ) : (
            <video
              src="/brand/logo-header.mp4"
              poster="/brand/logo-header.png"
              width={428}
              height={86}
              autoPlay
              muted
              playsInline
              aria-hidden="true"
              className="auth-logo h-11 w-auto mix-blend-screen"
            />
          )}
        </Link>
        <p className="auth-rise text-center text-[15px] text-white/70" style={{ animationDelay: '80ms' }}>
          {tagline}
        </p>
        <div className="auth-rise auth-card-glow w-full" style={{ animationDelay: '160ms' }}>
          {children}
        </div>
      </div>
    </div>
  );
}

/** Highlighted part of a tagline, in the brand gradient. */
export function AuthHighlight({ children }: { children: ReactNode }) {
  return <span className="bg-gradient-to-r from-cyan-300 to-purple-400 bg-clip-text font-semibold text-transparent">{children}</span>;
}

/**
 * Clerk appearance for the card inside AuthShell, layered on the root ClerkProvider look:
 * light text on the dark glass card (old and new Clerk variable names), no second logo
 * inside the card (the animated one sits above it), and a see-through footer.
 */
export const authCardAppearance = {
  variables: {
    colorText: '#ffffff',
    colorForeground: '#ffffff',
    colorTextSecondary: 'rgba(255,255,255,0.65)',
    colorMutedForeground: 'rgba(255,255,255,0.65)',
  },
  elements: {
    rootBox: 'w-full',
    cardBox: 'w-full !max-w-none !shadow-none ![background:transparent] !border-0',
    card: 'landing-card !bg-[rgba(12,12,16,0.72)] backdrop-blur-xl !shadow-none',
    logoBox: '!hidden',
    headerTitle: '!text-white',
    headerSubtitle: '!text-white/60',
    footer: '![background:transparent]',
    footerPagesLink: '!text-white/50',
    footerActionText: '!text-white/60',
    footerActionLink: '!text-cyan-300 hover:!text-cyan-200',
    dividerText: '!text-white/45',
    socialButtonsBlockButton: '!border-white/15 !bg-white/[0.03] !text-white/85',
    alertText: '!text-white/80',
    identityPreviewText: '!text-white',
  },
} as const;
