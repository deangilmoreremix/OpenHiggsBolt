import type { UpgradeOption, UpgradeProduct } from '@/data/upgradePricing';

/** Starts Stripe checkout for one option of one upgrade and sends the browser to it. Throws a readable message on failure. */
export async function startUpgradeCheckout(product: UpgradeProduct, option: UpgradeOption): Promise<void> {
  const reseller = product.checkout === 'reseller';
  const res = await fetch(reseller ? '/api/reseller/checkout' : '/api/stripe/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(reseller ? { package: option.id } : { product: product.id, billing: option.billing }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.url) {
    const msg = typeof data?.error === 'string' && !/^[A-Z_]+$/.test(data.error) ? data.error : '';
    throw new Error(msg || 'Checkout is unavailable right now. Please try again.');
  }
  window.location.href = data.url;
}
