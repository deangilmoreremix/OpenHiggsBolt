import type { Provider } from './types';

export const isOfficialRelay = (provider?: Partial<Provider> | null) => provider?.providerCode === 'visual_aid_official';

export type ProviderCategory = 'AID' | 'AGGREGATOR' | 'OFFICIAL';
export const PROVIDER_CATEGORIES: { value: ProviderCategory; label: string; description: string }[] = [
  { value: 'AID', label: 'AID official service', description: 'Uses the Relay station' },
  { value: 'AGGREGATOR', label: 'Third-party aggregator', description: 'Access models via an aggregator' },
  { value: 'OFFICIAL', label: 'Official vendors', description: 'Connect directly to the model vendor' }
];

export function providerCategory(provider?: Partial<Provider> | null): ProviderCategory {
  if (isOfficialRelay(provider)) return 'AID';
  return provider?.providerCategory === 'OFFICIAL' ? 'OFFICIAL' : 'AGGREGATOR';
}

export function providerCategoryLabel(provider?: Partial<Provider> | null): string {
  return PROVIDER_CATEGORIES.find((category) => category.value === providerCategory(provider))!.label;
}

export function compareProviders(a: Provider, b: Provider): number {
  const rank = (provider: Provider) => PROVIDER_CATEGORIES.findIndex((group) => group.value === providerCategory(provider));
  const group = rank(a) - rank(b);
  return group || (a.displayOrder ?? 100) - (b.displayOrder ?? 100) || a.id - b.id;
}
