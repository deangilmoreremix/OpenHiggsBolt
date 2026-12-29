import { describe, expect, it } from 'vitest';

describe('Task 03: wording the owner changed is never ticked by default', () => {
  it('warns on a changed headline when the original design is given, and keeps old behaviour without it', async () => {
    const { buildProposals, defaultSelection } = await import('../enhance/profilePatch.js');
    const { TEMPLATES } = await import('../templates.js');
    const t = TEMPLATES.find((x) => x.id === 'puck-pd-restaurant');
    const hero = (t.puckData.content || []).find((c) => c.type === 'Hero');
    const mine = JSON.parse(JSON.stringify(t.puckData)); mine.content.find((c) => c.type === 'Hero').props.headline = 'My own words';
    const profile = { business: { name: { value: 'Luna', approved: true }, tagline: { value: 'Fresh pasta daily', approved: true } } };
    const find = (r) => r.proposals.find((p) => p.path === `${hero.props.id}#headline`);
    const withOrig = find(buildProposals(profile, mine, { original: t.puckData }));
    const without = find(buildProposals(profile, mine));
    expect(withOrig.warnings.join(' ')).toMatch(/You changed these words/);
    expect(defaultSelection([withOrig])).toEqual([]);
    expect(without.warnings.join(' ')).not.toMatch(/You changed these words/);
    const fresh = find(buildProposals(profile, t.puckData, { original: t.puckData }));
    expect(fresh.warnings.join(' ')).not.toMatch(/You changed these words/);
  });
});
