'use client';

// SmartSales AI studio (/studio/smartsales). Free for every signed-in SmartVideo customer: nothing to buy, no entitlement.
//
// Free Practice, Local AI, the Academy, the Library, Progress and Settings run in the browser. Only Advanced AI (a hosted, Beam-billed
// server vendored from apps/decroche) ever leaves this origin, and only after the customer clicks "Start Advanced AI"
// (see src/components/SmartSales/AdvancedAI.tsx and docs/features/apps/smartsales-ai.md).
import React from 'react';
import { useAuth, useClerk } from '@clerk/nextjs';
import SmartSalesPage from '@/src/components/SmartSales/SmartSalesPage';

const wrap = 'ss-theme flex h-full w-full items-center justify-center bg-ss-bg p-6 text-center text-ss-ink2';

export interface SmartSalesProps {
  onRequestApiKey?: () => void;
}

export default function SmartSales({ onRequestApiKey }: SmartSalesProps) {
  const { userId, isLoaded } = useAuth();
  const { openSignIn } = useClerk();

  if (!isLoaded) return <div className={wrap}>Loading SmartSales AI…</div>;

  // Signed out: a plain sign-in card (Clerk's own sign-in). Nothing else is mounted or requested.
  if (!userId) {
    return (
      <div className={wrap}>
        <div className="max-w-md">
          <h1 className="mb-2 text-2xl font-bold text-ss-ink">SmartSales AI</h1>
          <p className="mb-6 text-sm leading-relaxed">
            Practise sales calls with AI customers, get scored on every conversation and work through a 22-module sales academy.
            SmartSales AI is free with your SmartVideo account.
          </p>
          <button type="button" onClick={() => openSignIn()} className="rounded-lg bg-ss-action px-6 py-3 text-sm font-semibold text-ss-onaction hover:opacity-90">
            Sign in
          </button>
        </div>
      </div>
    );
  }

  // key={userId}: a different customer (or a sign-out and sign-in) remounts everything, so the frame and every panel's state are destroyed.
  return (
    <div className="absolute inset-0">
      <SmartSalesPage key={userId} customerId={userId} onOpenApiSettings={onRequestApiKey} />
    </div>
  );
}
