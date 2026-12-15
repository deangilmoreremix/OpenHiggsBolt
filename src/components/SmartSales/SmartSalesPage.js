'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth, useUser } from '@clerk/nextjs';
import { useSmartVideoAccess, ENTITLEMENTS } from '@/access/SmartVideoAccessProvider';
import { UpgradeModal } from '@/access/UpgradeModal';
import { ModeSelector } from './ModeSelector';
import { FreePractice } from './FreePractice';
import { LocalAI } from './LocalAI';
import { AdvancedAI } from './AdvancedAI';
import { SmartSalesAcademy } from './SmartSalesAcademy';
import { SmartSalesPracticeLibrary } from './SmartSalesPracticeLibrary';
import { SmartSalesDashboard } from './SmartSalesDashboard';

export function SmartSalesPage() {
  const { isSignedIn, isLoaded } = useAuth();
  const { user } = useUser();
  const { accessState, isLoading, requireEntitlement, openUpgradeModal, upgradeModal } = useSmartVideoAccess();

  const [mode, setMode] = useState<'free' | 'local' | 'advanced' | 'academy' | 'library' | 'dashboard'>('free');
  const [mounted, setMounted] = useState(false);

  // Persist mode selection in localStorage
  useEffect(() => {
    const saved = localStorage.getItem('smartsales:mode');
    if (saved && ['free', 'local', 'advanced', 'academy', 'library', 'dashboard'].includes(saved)) {
      setMode(saved);
    }
    setMounted(true);
  }, []);

  const saveMode = useCallback((m: 'free' | 'local' | 'advanced' | 'academy' | 'library' | 'dashboard') => {
    setMode(m);
    localStorage.setItem('smartsales:mode', m);
  }, []);

  const isSuperUser = Boolean(accessState?.isSuperUser);
  const hasAccess = isSuperUser || Boolean(accessState?.hasSmartSalesAI);

  const handleDenied = () => {
    openUpgradeModal(ENTITLEMENTS.SMART_SALES_AI);
  };

  if (isLoading || !isSignedIn) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0b0b0e]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-4 border-primary/30 border-t-primary animate-spin"></div>
          <p className="text-sm text-a100">Loading SmartSales AI…</p>
        </div>
      </div>
    );
  }

  if (!hasAccess) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center p-8 bg-[#0b0b0e] text-a100">
        <div className="max-w-md text-center">
          <h1 className="text-2xl font-bold mb-2">SmartSales AI</h1>
          <p className="text-white/60 mb-6">
            SmartSales AI is sold as its own plan. Purchase it to practise sales calls with AI customers, run the academy and use the practice library.
          </p>
          <button
            className="w-full px-6 py-3 bg-primary text-black font-semibold rounded-lg hover:bg-primary/90 transition-colors"
            onClick={() => openUpgradeModal(ENTITLEMENTS.SMART_SALES_AI)}
          >
            Unlock SmartSales AI
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col bg-[#0b0b0e] text-a100 overflow-hidden">
      <header className="h-16 border-b border-white/5 flex items-center justify-between px-6 bg-black/30 backdrop-blur bg-opacity-80 z-10">
        <div className="flex items-center gap-3">
          <div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center text-black text-xs font-bold">
            SS
          </div>
          <h1 className="text-lg font-bold tracking-tight">SmartSales AI</h1>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-a400">
            {user?.emailAddresses?.[0]?.emailAddress || 'Guest'}
          </span>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-4 md:p-6">
        <section className="mb-6">
          <h2 className="text-xl font-bold mb-2">SmartSales AI</h2>
          <p className="text-sm text-a400 mb-4">
            Rehearse sales calls with AI customers, get scored on every conversation, and level up through a 22-module academy.
          </p>
          <ModeSelector mode={mode} onModeChange={saveMode} />
        </section>

        {mode === 'free' && <FreePractice />}
        {mode === 'local' && <LocalAI />}
        {mode === 'advanced' && <AdvancedAI onUpgradeModal={openUpgradeModal} />}
        {mode === 'academy' && <SmartSalesAcademy onPractice={() => setMode('free')} />}
        {mode === 'library' && <SmartSalesPracticeLibrary onPractice={() => setMode('free')} />}
        {mode === 'dashboard' && <SmartSalesDashboard onPractice={() => setMode('free')} />}
      </main>

      {upgradeModal.isOpen && <UpgradeModal source={upgradeModal.source} onClose={() => openUpgradeModal(undefined)} />}
    </div>
  );
}

export default SmartSalesPage;
