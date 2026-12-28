'use client';

// Ends the SmartChat editor's own session when the viewer signs out or changes account (src/lib/smartcutSession.js). Renders nothing.
// It is mounted by app/layout.js inside ClerkProvider, so it works on every page, with SmartChat open or not.
import { useEffect } from 'react';
import { useAuth } from '@clerk/nextjs';
import { smartcutUserChanged } from '../src/lib/smartcutSession';

export default function SmartCutSignOut() {
  const { userId } = useAuth();
  useEffect(() => { smartcutUserChanged(userId); }, [userId]);
  return null;
}
