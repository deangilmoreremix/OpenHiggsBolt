// The deep links other studios use to send a customer into SmartSales AI (/studio/smartsales).
// Ported from the reference (#/smartsales became the Next route):
//   /studio/smartsales?intent=practice&source=leadfinder&businessId=…&businessName=…
//   /studio/smartsales?intent=practice&source=video&businessId=…&businessName=…&videoId=…
// Only identifiers the caller really has are sent. Never invent an id, and never copy the record: the studio reads the
// business through its own session, not through the URL.
export const SMARTSALES_ROUTE = '/studio/smartsales';

const clean = (value, max = 200) => {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text ? text.slice(0, max) : null;
};

export function smartsalesHref(params = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined && value !== '') query.set(key, String(value));
  }
  const qs = query.toString();
  return qs ? `${SMARTSALES_ROUTE}?${qs}` : SMARTSALES_ROUTE;
}

/** The id and name a Lead Finder record exposes, without guessing fields it does not have. */
export function practiceTargetFor(lead) {
  const business = lead?.business || {};
  const id = clean(lead?.id ?? lead?.leadId ?? lead?.lead_id ?? business.placeId ?? business.place_id ?? business.id, 120);
  const name = clean(business.name ?? lead?.name, 160);
  return { id, name };
}

export function leadPracticeParams(lead) {
  const { id, name } = practiceTargetFor(lead);
  const params = { intent: 'practice', source: 'leadfinder' };
  if (id) params.businessId = id;
  if (name) params.businessName = name;
  return params;
}

export function openLeadPractice(lead) {
  return smartsalesHref(leadPracticeParams(lead));
}

/** Either id may be missing. When only the profile id exists it keeps the single-id contract; a project id alone is `videoId` only. */
export function videoPracticeProfile({ clientId, videoId, businessName } = {}) {
  const profileId = clean(clientId, 120);
  const projectId = clean(videoId, 120);
  const name = clean(businessName, 160);
  const profile = {};
  if (profileId) {
    profile.id = profileId;
    profile.businessId = profileId;
  }
  if (projectId) profile.videoId = projectId;
  if (name) profile.businessName = name;
  return profile;
}

export function videoPracticeParams(profile = {}) {
  const id = clean(profile.id, 120);
  const businessId = clean(profile.businessId, 120) ?? id;
  const videoId = clean(profile.videoId, 120) ?? id;
  const name = clean(profile.businessName ?? profile.name, 160);
  const params = { intent: 'practice', source: 'video' };
  if (businessId) params.businessId = businessId;
  if (videoId) params.videoId = videoId;
  if (name) params.businessName = name;
  return params;
}

export function openVideoPractice(profile) {
  return smartsalesHref(videoPracticeParams(profile));
}

// ---- Cross-studio workflows (Phase 11) --------------------------------------------------------------------------------------
// The sources a briefing can come from. `leadfinder` and `video` are the original two; Scrapling (the website profile) and Asset Finder
// reuse the same contract. Only ids travel in the URL: the business facts go through src/lib/smartsales/briefing.ts (one local slot).
export const PRACTICE_SOURCES = ['leadfinder', 'scrapling', 'assetfinder', 'video', 'smartreports'];

/** Practice a sales call for a business whose facts a studio already holds. */
export function businessPracticeParams({ source = 'leadfinder', businessId, businessName, videoId } = {}) {
  const src = PRACTICE_SOURCES.includes(source) ? source : 'leadfinder';
  const params = { intent: 'practice', source: src };
  const id = clean(businessId, 120);
  const name = clean(businessName, 160);
  const vid = clean(videoId, 120);
  if (id) params.businessId = id;
  if (vid) params.videoId = vid;
  if (name) params.businessName = name;
  return params;
}
export const openBusinessPractice = (args) => smartsalesHref(businessPracticeParams(args));

/** Free Practice preloaded with an industry and an objection (the objections most relevant to that business). Never starts a call. */
export function objectionPracticeParams({ source = 'leadfinder', businessName, industryId, objectionId } = {}) {
  const params = { intent: 'objections', source: PRACTICE_SOURCES.includes(source) ? source : 'leadfinder' };
  const name = clean(businessName, 160);
  const industry = clean(industryId, 60);
  const objection = clean(objectionId, 60);
  if (name) params.businessName = name;
  if (industry) params.industryId = industry;
  if (objection) params.objectionId = objection;
  return params;
}
export const openObjectionPractice = (args) => smartsalesHref(objectionPracticeParams(args));

/** The studio's "Generate Sales Pitch" panel (local generator; no AI credits). */
export function pitchParams({ source = 'leadfinder', businessName, industryId } = {}) {
  const params = { intent: 'pitch', source: PRACTICE_SOURCES.includes(source) ? source : 'leadfinder' };
  const name = clean(businessName, 160);
  const industry = clean(industryId, 60);
  if (name) params.businessName = name;
  if (industry) params.industryId = industry;
  return params;
}
export const openPitch = (args) => smartsalesHref(pitchParams(args));
