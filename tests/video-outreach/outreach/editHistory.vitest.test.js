// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { createEditHistory } from '@vo/lib/outreach/editHistory.js';

const E = (o = {}) => ({ trimStart: 0, cuts: [], finish: { bass: 0 }, before: null, after: null, ...o });

describe('edit undo / redo', () => {
  it('steps back and forward through recipe states', () => {
    const h = createEditHistory(); let e = E();
    h.push(e); e = E({ cuts: [[1, 2]] });
    h.push(e); e = E({ cuts: [[1, 2]], finish: { bass: 0.5 } });
    expect(h.canUndo()).toBe(true); expect(h.canRedo()).toBe(false);
    e = h.undo(e); expect(e.finish.bass).toBe(0);
    expect(e.cuts).toEqual([[1, 2]]);
    e = h.undo(e); expect(e.cuts).toEqual([]);
    expect(h.undo(e)).toBeNull();
    e = h.redo(e); expect(e.cuts).toEqual([[1, 2]]);
    e = h.redo(e); expect(e.finish.bass).toBe(0.5);
    expect(h.redo(e)).toBeNull();
  });
  it('a new change after an undo drops the redo branch', () => {
    const h = createEditHistory(); h.push(E()); let e = E({ trimStart: 1 });
    e = h.undo(e); expect(h.canRedo()).toBe(true);
    h.push(e); expect(h.canRedo()).toBe(false);
  });
  it('ignores identical snapshots and the local before/after clip files', () => {
    const h = createEditHistory();
    expect(h.push(E())).toBe(true);
    expect(h.push(E({ before: { name: 'intro.mp4' } }))).toBe(false); // before/after are not part of the saved recipe
    expect(h.undo(E())).toBeNull();
  });
  it('keeps a bounded history and clears', () => {
    const h = createEditHistory({ limit: 3 });
    for (let i = 0; i < 10; i += 1) h.push(E({ trimStart: i }));
    let n = 0; let e = E({ trimStart: 10 }); while ((e = h.undo(e))) n += 1;
    expect(n).toBe(3);
    h.push(E({ trimStart: 1 })); h.clear(); expect(h.canUndo()).toBe(false);
  });

  // VO-06 review: after an undo, the restored state was treated as "already remembered", so editing from it could not be undone.
  it('editing after an undo remembers the restored state, so the new change can be undone', () => {
    const h = createEditHistory(); let e = E({ trimStart: 0 });
    h.push(e); e = E({ trimStart: 1 });          // A -> B
    e = h.undo(e); expect(e.trimStart).toBe(0);   // back to A
    h.push(e); e = E({ trimStart: 2 });           // A -> C (A must be remembered again)
    expect(h.canUndo()).toBe(true);
    e = h.undo(e); expect(e.trimStart).toBe(0);
    expect(h.canRedo()).toBe(true);
  });
  it('with a longer history, editing after an undo does not skip the state it was made from', () => {
    const h = createEditHistory(); let e = E({ trimStart: 0 });
    h.push(e); e = E({ trimStart: 1 }); h.push(e); e = E({ trimStart: 2 }); // A, B remembered, now C
    e = h.undo(e); expect(e.trimStart).toBe(1);   // back to B
    h.push(e); e = E({ trimStart: 3 });           // B -> D
    e = h.undo(e); expect(e.trimStart).toBe(1);   // undo goes to B, not past it
    e = h.undo(e); expect(e.trimStart).toBe(0);
  });
  it('editing after a redo can be undone back to the redone state', () => {
    const h = createEditHistory(); let e = E({ trimStart: 0 });
    h.push(e); e = E({ trimStart: 1 });
    e = h.undo(e); e = h.redo(e); expect(e.trimStart).toBe(1);
    h.push(e); e = E({ trimStart: 2 });
    e = h.undo(e); expect(e.trimStart).toBe(1);
    e = h.undo(e); expect(e.trimStart).toBe(0);
  });
  it('redo respects the history limit', () => {
    const h = createEditHistory({ limit: 2 }); let e = E({ trimStart: 0 });
    for (let i = 1; i <= 3; i += 1) { h.push(e); e = E({ trimStart: i }); }   // stack holds the last 2 states
    const back = []; while (true) { const n = h.undo(e); if (!n) break; e = n; back.push(n.trimStart); }
    expect(back.length).toBe(2);
    while (true) { const n = h.redo(e); if (!n) break; e = n; }
    let steps = 0; while ((e = h.undo(e) || null) && steps < 10) steps += 1;
    expect(steps).toBeLessThanOrEqual(2);
  });
});
