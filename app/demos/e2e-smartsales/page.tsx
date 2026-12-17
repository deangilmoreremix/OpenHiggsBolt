/**
 * TEST-ONLY harness page used by e2e/smartsales-production.spec.ts to drive the REAL SmartSales page (and its production-built
 * workers) in a production build, where Clerk is not available.
 *
 * It does not exist unless the build was made with SMARTSALES_E2E_HARNESS=1: next.config.mjs inlines that variable at build time, so
 * in every other build (Netlify never sets it, tests/smartsales/e2eHarnessGate.test.ts enforces that) the route answers 404 and the
 * harness component is not even bundled.
 */
import { notFound } from 'next/navigation';
import E2EGate from './E2EGate';

export const dynamic = 'force-dynamic';

export default function E2ESmartSalesPage() {
  if (process.env.SMARTSALES_E2E_HARNESS !== '1') notFound();
  return <E2EGate />;
}
