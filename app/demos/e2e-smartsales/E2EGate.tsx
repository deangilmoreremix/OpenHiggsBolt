'use client';

import dynamic from 'next/dynamic';

// The condition is a build-time constant (next.config.mjs `env`), so webpack drops the import() below from builds without the flag.
const Harness = process.env.SMARTSALES_E2E_HARNESS === '1' ? dynamic(() => import('./Harness'), { ssr: false }) : () => null;

export default function E2EGate() {
  return <Harness />;
}
