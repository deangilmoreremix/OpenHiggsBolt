/**
 * The pictures of the owner's reviewed business profile that may be offered in the media pickers: only pictures the owner
 * approved, rights-cleared (own / licence), not rejected and not broken. Nothing unapproved is ever listed.
 *
 *   approvedProfileImages(profile)   -> [{ id, url, name, alt, category, kind: 'image' }], at most PROFILE_LIMITS.assets
 *
 * Pure. The editor hands the list to ImageField (the "Choose from my library" box of every picture field) and to the
 * MediaChooser of the page picker through ProfileImagesContext.
 */
import { publishable, PROFILE_LIMITS, linkedItemOf } from './businessProfile.js';

const LABEL = { logo: 'Logo', hero: 'Hero', gallery: 'Gallery', product: 'Product', service: 'Service', completed_work: 'Completed work', storefront: 'Storefront', office: 'Office', branded_vehicle: 'Vehicle', team: 'Team', person: 'People', brand: 'Brand', other: 'Picture' };

export function approvedProfileImages(profile) {
  if (!profile || typeof profile !== 'object') return [];
  return publishable(profile).assets
    .filter((a) => a.type === 'image' && /^https:\/\//i.test(a.url || ''))
    .slice(0, PROFILE_LIMITS.assets)
    .map((a) => {
      const link = linkedItemOf(profile, a);
      return { id: a.id, url: a.url, kind: 'image', category: a.category, alt: a.alt || '', name: link ? `${LABEL[a.category] || 'Picture'}: ${link.name}` : (a.alt || LABEL[a.category] || 'Picture') };
    });
}
