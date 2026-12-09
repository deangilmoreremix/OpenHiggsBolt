'use client';
import type React from 'react';
import { useEffect, useState } from 'react';
import { useAuth } from '@clerk/nextjs';
import { DemoPersonalizeProvider } from '@/shared/personalization/DemoPersonalizeProvider';
import { isDemoAccessInBrowser } from '@/access/demoAccess';

// Same rule as LandingPageClient: Clerk hooks only run when a publishable key is configured.
const isClerkEnabled = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

/**
 * The landing page is open to signed-out visitors, so its Personalize modal must not assume an account.
 * Signed-in visitors get the full modal; everyone else gets the free preview (paid and AI steps hidden, "Sign in to create").
 * The server still enforces its own rules on every request: this only decides what the modal shows.
 */
function ClerkAccess({ children, demo }: { children: React.ReactNode; demo: boolean }) {
  const { isLoaded, isSignedIn } = useAuth();
  return (
    <DemoPersonalizeProvider access={demo || (isLoaded && isSignedIn) ? 'authenticated' : 'anonymous'}>
      {children}
    </DemoPersonalizeProvider>
  );
}

export function LandingDemoProvider({ children }: { children: React.ReactNode }) {
  // Local demo recording only (development, explicit flag, bypass cookie, localhost): behaves as a signed-in user.
  const [demo, setDemo] = useState(false);
  useEffect(() => { setDemo(isDemoAccessInBrowser()); }, []);
  if (!isClerkEnabled) {
    return <DemoPersonalizeProvider access={demo ? 'authenticated' : 'anonymous'}>{children}</DemoPersonalizeProvider>;
  }
  return <ClerkAccess demo={demo}>{children}</ClerkAccess>;
}
