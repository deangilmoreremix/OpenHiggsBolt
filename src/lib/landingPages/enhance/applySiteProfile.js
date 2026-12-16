/**
 * "Create from website", last step: write the APPROVED part of a business profile into a fresh page config.
 *
 *   site profile (reviewed by the owner) -> approvedView -> buildProposals -> default (safe) proposals -> existing Puck
 *   components' props (and a ProfileCards / ImageGallery section where the design has no place) -> brand kit on the root.
 *
 * Unapproved facts never get here (approvedView drops them), proposals with warnings, suggestions and blocked items are not
 * applied by default, and the whole profile stays on `config.businessProfile` (private; never rendered). Pure; nothing is
 * published. The picker modal and the tests call this one function.
 */
import { approvedView } from './approvedView.js';
import { catalogSelections } from './catalogItems.js';
import { buildProposals, applyProposals, defaultSelection, restoreSenderOwned } from './profilePatch.js';
import { brandKitFrom, applyBrandKitToRoot } from './brand.js';

/**
 * @param {object} cfg   a page config (defaultConfig output) with `puck`
 * @param {object} site  the owner-reviewed business profile
 * @param {string} [tone]
 * @param {{prefer?:{locationId?:string, branch?:string, city?:string}, catalog?:Record<string,{ids?:string[],pin?:string[]|string|false,limit?:number}>}} [opts]  the page's chosen branch / city: the matching approved location is the primary one;
 *   `catalog`: which approved products / services fill their sections, in what order, which keyword is pinned first and how many show (VP-017/018)
 */
export function applySiteProfile(cfg, site, tone = '', opts = {}) {
  const view = approvedView(site);
  let puck = cfg.puck;
  if (puck) {
    const { proposals } = buildProposals(view, puck, { insert: true, prefer: { locationId: site?.locationId, ...(opts.prefer || {}) }, catalog: catalogSelections(view, opts.catalog) });
    puck = applyProposals(puck, proposals, defaultSelection(proposals)).data;
    puck = { ...puck, root: { ...(puck.root || {}), props: applyBrandKitToRoot(puck.root?.props, brandKitFrom(view)) } };
    // The sender's own booking links, button and form destinations and phone/email are never changed by what was found on the prospect's site.
    puck = restoreSenderOwned(cfg.puck, puck);
  }
  // The kit kept with the page: approved name, tagline and logo, the site's colours and fonts, and the tone the owner chose.
  return { ...cfg, ...(puck ? { puck } : {}), brandKit: brandKitFrom(view, { tone: tone || undefined }), businessProfile: site };
}
