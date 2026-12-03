'use client';

import type { ReactNode } from 'react';

/** Scrolling results canvas — same container the package studios use above the floating prompt bar. */
export default function Canvas({ children, composer = true }: { children: ReactNode; composer?: boolean }) {
  return (
    <div className={`flex-1 w-full max-w-7xl mx-auto overflow-y-auto custom-scrollbar px-2 ${composer ? 'pb-40 lg:pb-32' : 'pb-8'}`}>
      {children}
    </div>
  );
}
