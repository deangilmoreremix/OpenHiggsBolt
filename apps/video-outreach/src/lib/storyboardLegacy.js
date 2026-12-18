// One-time import of the projects the previous Storyboard planner saved (localStorage 'storyboard_context') into the
// remix studio's project list ('storyboard_projects_v1'), so existing users still see their storyboards after the switch.
// The old key is left in place, and a flag makes this run once.

export const LEGACY_KEY = 'storyboard_context';
export const PROJECTS_KEY = 'storyboard_projects_v1';
export const MIGRATED_FLAG = 'storyboard_context_migrated_v1';

const asArray = (v) => (Array.isArray(v) ? v : []);

/** A length in seconds from old saved data: finite, positive and at most ten minutes, otherwise the fallback. */
const seconds = (v, fallback) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(n, 600) : fallback; };

/** One legacy project -> the studio's saved-project record, or null when it holds nothing worth importing. */
export function legacyToRecord(p) {
  const shots = asArray(p.shots);
  const brief = typeof p.brief === 'string' ? p.brief.trim() : '';
  if (!shots.length && !brief) return null;
  const bible = asArray(p.characters)
    .filter((c) => c && c.name)
    .map((c) => (c.description ? `${c.name}: ${c.description}` : c.name))
    .join('\n');
  const ar = p.aspectRatio === '9:16' ? '9:16' : '16:9';
  return {
    frames: shots.map((s, i) => ({
      sceneNumber: i + 1,
      shotNumber: 1,
      prompt: String(s?.scene || ''),
      duration: seconds(s?.duration, 3),
      imageUrl: s?.frameUrl || null,
      shot: s?.camera?.shotType || 'Wide Shot',
      cameraMovement: s?.camera?.movement || 'Static',
      status: s?.frameUrl ? 'done' : 'idle',
    })),
    selectedAr: ar,
    brief: { subject: p.projectName || '', premise: brief, storyBible: bible, aspectRatio: ar, duration: seconds(p.episodeDuration, undefined) },
  };
}

/** Import every legacy project whose name is free; a clash gets " (imported)". Returns how many were added. */
export function migrateLegacyStoryboards(storage) {
  try {
    if (!storage || storage.getItem(MIGRATED_FLAG)) return 0;
    const raw = storage.getItem(LEGACY_KEY);
    if (!raw) return 0;
    const legacy = JSON.parse(raw);
    const others = asArray(legacy.projects).filter((p) => p && p.id !== legacy.projectId);
    // The active project's live data sits at the top level; the others keep their own copy in the list.
    const all = [{ projectName: legacy.projectName, ...legacy }, ...others];
    const projects = JSON.parse(storage.getItem(PROJECTS_KEY) || '{}') || {};
    let added = 0;
    all.forEach((p, i) => {
      const record = legacyToRecord(p);
      if (!record) return;
      let base = String(p.projectName || '').trim() || `Imported storyboard ${i + 1}`;
      if (base === '__proto__') base = 'Imported storyboard __proto__'; // as a key it would hit the prototype setter and vanish
      let name = base;
      for (let n = 2; Object.prototype.hasOwnProperty.call(projects, name); n += 1) name = `${base} (imported${n > 2 ? ` ${n}` : ''})`;
      projects[name] = { ...record, name, updatedAt: new Date().toISOString() };
      added += 1;
    });
    if (added) storage.setItem(PROJECTS_KEY, JSON.stringify(projects));
    storage.setItem(MIGRATED_FLAG, '1');
    return added;
  } catch {
    return 0;
  }
}
