'use client';

// Mounts the real SmartSales page without the Clerk wrapper. Only reachable in a build made with SMARTSALES_E2E_HARNESS=1.
import { SmartSalesPage } from '@/src/components/SmartSales/SmartSalesPage';

export default function Harness() {
  return (
    <main className="min-h-screen bg-black text-white" data-testid="e2e-smartsales">
      <SmartSalesPage customerId="e2e-production-customer" />
    </main>
  );
}
