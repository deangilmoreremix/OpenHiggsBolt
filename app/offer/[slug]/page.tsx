import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import OfferPage from '@/components/landing/OfferPage';
import { UPGRADE_PRODUCTS, formatUpgradePrice } from '@/data/upgradePricing';

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return UPGRADE_PRODUCTS.map((p) => ({ slug: p.id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = UPGRADE_PRODUCTS.find((p) => p.id === slug);
  if (!product) return { title: 'Not found', robots: { index: false } };
  const lead = product.options.find((o) => o.highlight) ?? product.options[0];
  const price = `${formatUpgradePrice(lead.price)}${lead.billing === 'once' ? ' one time' : lead.period}`;
  const title = `${product.name} — ${price} | SmartVideo GO`;
  return {
    title,
    description: `${product.headline} ${product.sub}`,
    openGraph: { title, description: product.sub, type: 'website' },
    twitter: { card: 'summary_large_image', title, description: product.sub },
  };
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  const product = UPGRADE_PRODUCTS.find((p) => p.id === slug);
  if (!product) notFound();
  return <OfferPage product={product} />;
}
