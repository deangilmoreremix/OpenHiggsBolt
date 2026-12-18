'use client';

// SmartSales AI studio (/studio/smartsales). Sold as its own add-on (entitlement `smartsalesai`; the super user passes).
//
// Free Practice, Local AI, the Academy, the Library, Progress and Settings run in the browser. Only Advanced AI (a hosted, Beam-billed
// server vendored from apps/decroche) ever leaves this origin, and only after the customer clicks "Start Advanced AI"
// (see src/components/SmartSales/AdvancedAI.tsx and docs/features/apps/smartsales-ai.md).
import React from 'react';
import { useAuth } from '@clerk/nextjs';
import { useSmartVideoAccess } from '@/access/SmartVideoAccessProvider';
import SmartSalesPage from '@/src/components/SmartSales/SmartSalesPage';

const wrap = 'ss-theme flex h-full w-full items-center justify-center bg-ss-bg p-6 text-center text-ss-ink2';

export interface SmartSalesProps {
  onRequestApiKey?: () => void;
}

export default function SmartSales({ onRequestApiKey }: SmartSalesProps) {
  const { userId, isLoaded } = useAuth();
  const { hasSmartSalesAI, isSuperUser, openUpgradeModal } = useSmartVideoAccess();

  if (!isLoaded) return <div className={wrap}>Loading SmartSales AI…</div>;

  // Signed out, or no purchase: a locked card, and the shared UpgradeModal does the selling. Nothing else is mounted or requested.
  if (!userId || !(hasSmartSalesAI || isSuperUser)) {
    return (
      <div className={wrap}>
        <div className="max-w-md">
          <h1 className="mb-2 text-2xl font-bold text-ss-ink">SmartSales AI</h1>
          <p className="mb-6 text-sm leading-relaxed">
            Practise sales calls with AI customers, get scored on every conversation and work through a 22-module sales academy.
            SmartSales AI is an add-on.
          </p>
          <button type="button" onClick={() => openUpgradeModal('smartsales')} className="rounded-lg bg-ss-action px-6 py-3 text-sm font-semibold text-ss-onaction hover:opacity-90">
            Unlock SmartSales AI
          </button>
        </div>
      </div>
    );
  }

  // key={userId}: a different customer (or a sign-out and sign-in) remounts everything, so the frame and every panel's state are destroyed.
  return (
    <div className="absolute inset-0">
      <SmartSalesPage key={userId} customerId={userId} onOpenApiSettings={onRequestApiKey} onUpgrade={() => openUpgradeModal('smartsales')} />
    </div>
  );
}
