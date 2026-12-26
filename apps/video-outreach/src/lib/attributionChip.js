/**
 * Attribution Chip
 *
 * Renders a small attribution badge for Pexels media.
 * Use in studios to show "Photo by <name> on Pexels" with links.
 */

const OPEN_SOURCES = new Set(['openverse', 'wikimedia']);
const isOpen = (asset) => OPEN_SOURCES.has(String(asset?.provider || asset?.source || '').toLowerCase());
const httpsUrl = (u) => (typeof u === 'string' && /^https:\/\//i.test(u) ? u : '');

/** The ready-made credit line of an Openverse / Wikimedia asset ('' for others). */
export function creditText(asset) {
  return isOpen(asset) ? String(asset.attribution || asset.metadata?.attribution || '').trim() : '';
}

/** True when the asset is openly licensed and its licence needs a credit (an unknown licence counts as needing one). */
export function needsCredit(asset) {
  if (!isOpen(asset)) return false;
  const lic = asset.license;
  return !lic || lic.attributionRequired !== false;
}

/**
 * The credit record stored with a picked image (frame.referenceImages[].attribution).
 * Pexels keeps its photographer fields; Openverse / Wikimedia add the credit line, licence and source link.
 */
export function buildStockCredit(asset) {
  const out = {
    photographer: asset.photographer || asset.user?.name || '',
    photographerUrl: asset.photographer_url || asset.user?.url || '',
    pexelsUrl: asset.url || '',
  };
  if (isOpen(asset)) {
    const provider = String(asset.provider || asset.source).toLowerCase();
    const src = httpsUrl(asset.metadata?.sourcePage) || httpsUrl(asset.photographer_url);
    Object.assign(out, {
      provider,
      creditText: creditText(asset),
      creator: asset.photographer || asset.metadata?.user || '',
      sourceUrl: src,
      licenseLabel: asset.license?.label || '',
      licenseUrl: httpsUrl(asset.license?.url),
      attributionRequired: needsCredit(asset),
      pexelsUrl: '',
    });
  }
  return out;
}

export function renderAttributionChip(asset, container) {
  if (!container) return null;
  if (isOpen(asset)) return renderOpenCredit(asset, container);

  const chip = document.createElement('div');
  chip.className = 'flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-[11px] text-white/80';

  const icon = document.createElement('span');
  icon.textContent = '📷';
  chip.appendChild(icon);

  // Accepts both raw Pexels API objects and assets normalized by StockMediaBrowser.
  const meta = asset.metadata || {};
  const provider = (asset.provider || asset.source || 'pexels').toLowerCase() === 'pixabay' ? 'pixabay' : 'pexels';
  const site = provider === 'pixabay'
    ? { name: 'Pixabay', url: 'https://pixabay.com' }
    : { name: 'Pexels', url: 'https://www.pexels.com' };
  const safeHref = (u, fallback) => (typeof u === 'string' && /^https?:\/\//i.test(u) ? u : fallback);

  const photographer = asset.photographer || meta.photographer || meta.user || meta.userName || (asset.user && asset.user.name) || '';
  if (photographer) {
    const photographerUrl = asset.photographer_url || meta.photographerUrl || meta.userUrl || (asset.user && asset.user.url);
    const link = document.createElement('a');
    link.href = safeHref(photographerUrl, site.url);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.className = 'text-primary hover:underline font-medium';
    link.textContent = photographer;
    chip.appendChild(link);
  }

  const onSite = document.createElement('span');
  onSite.className = 'text-muted';
  onSite.textContent = 'on';
  chip.appendChild(onSite);

  const siteLink = document.createElement('a');
  siteLink.href = site.url;
  siteLink.target = '_blank';
  siteLink.rel = 'noopener noreferrer';
  siteLink.className = 'text-primary hover:underline font-medium';
  siteLink.textContent = site.name;
  chip.appendChild(siteLink);

  container.appendChild(chip);
  return chip;
}

function renderOpenCredit(asset, container) {
  const chip = document.createElement('div');
  chip.className = 'flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-[11px] text-white/80';
  chip.dataset.openCredit = String(asset.provider || asset.source);
  const text = document.createElement('span');
  text.textContent = creditText(asset) || `${asset.name || 'Image'} (${asset.license?.label || 'licence unknown'})`;
  chip.appendChild(text);
  const href = httpsUrl(asset.metadata?.sourcePage) || httpsUrl(asset.photographer_url);
  if (href) {
    const link = document.createElement('a');
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.className = 'text-primary hover:underline font-medium';
    link.textContent = 'Source';
    chip.appendChild(link);
  }
  container.appendChild(chip);
  return chip;
}
