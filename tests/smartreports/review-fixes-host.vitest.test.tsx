// @vitest-environment jsdom
// Host-side review findings: the thumbnail hand-over slot is cleared only once the designer tab has shown it, and the designer keeps the location and accent colour it is given.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useState } from 'react';
import { HANDOFF_SLOT, peekHandoffSlot, sanitizePayload, saveHandoffSlot, thumbDataFromHandoff, type HandoffPayload } from '../../src/lib/smartreports/handoff';
import { useConsumeHandoffSlot } from '../../src/lib/smartreports/useHandoffSlot';
import { handedFields } from '../../components/social-publishing/thumbnail/designer/PersonalizePanel';

const payload = () => sanitizePayload({ business: { name: 'Acme Plumbing', website: 'https://acme.example/', industry: 'Plumber', place: 'Austin, TX' }, brand: { colors: ['#0057b8', '#ffcc00'] } })!;
beforeEach(() => sessionStorage.clear());
afterEach(() => sessionStorage.clear());

function useStudio(initialTab: 'generate' | 'design') {
  const [from, setFrom] = useState<HandoffPayload | null>(() => peekHandoffSlot('thumbnail'));
  const [tab, setTab] = useState(initialTab);
  useConsumeHandoffSlot('thumbnail', tab === 'design', from, setFrom);
  return { from, tab, setTab };
}

describe('the one-use thumbnail slot', () => {
  it('survives a mount that never shows the designer, and is cleared once the designer tab shows it', () => {
    saveHandoffSlot(payload(), 'thumbnail');
    const first = renderHook(() => useStudio('generate'));
    expect(sessionStorage.getItem(HANDOFF_SLOT)).not.toBeNull();   // the old code cleared it on mount; a remount here would have lost the business
    first.unmount();
    const second = renderHook(() => useStudio('design'));
    expect(second.result.current.from?.business.name).toBe('Acme Plumbing');
    expect(sessionStorage.getItem(HANDOFF_SLOT)).toBeNull();        // shown, so now it is used up
    second.unmount();
  });
  it('picks up a hand-over that arrived while the studio was already mounted, when the designer tab opens', () => {
    const { result } = renderHook(() => useStudio('generate'));
    expect(result.current.from).toBeNull();
    saveHandoffSlot(payload(), 'thumbnail');
    act(() => result.current.setTab('design'));
    expect(result.current.from?.business.name).toBe('Acme Plumbing');
    expect(sessionStorage.getItem(HANDOFF_SLOT)).toBeNull();
  });
  it('leaves a slot meant for another studio alone', () => {
    saveHandoffSlot(payload(), 'thumbnail');
    const { result } = renderHook(() => { const [from, setFrom] = useState<HandoffPayload | null>(null); useConsumeHandoffSlot('personalize' as never, true, from, setFrom); return from; });
    expect(result.current).toBeNull(); expect(sessionStorage.getItem(HANDOFF_SLOT)).not.toBeNull();
  });
});

describe('what the designer keeps from the hand-over', () => {
  it('passes the audited place and second brand colour through, cleaned', () => {
    const d = thumbDataFromHandoff(payload());
    expect(handedFields(d as never)).toEqual({ location: 'Austin, TX', accentColor: '#ffcc00' });
    expect(handedFields({ location: '  Reno  ', accentColor: '#abc' })).toEqual({ location: 'Reno', accentColor: '#abc' });
    expect(handedFields({ accentColor: 'red' })).toEqual({ location: '', accentColor: '' });          // not a hex: no accent
    expect(handedFields(undefined)).toEqual({ location: '', accentColor: '' });                          // nothing handed in: blank, as before
  });
});
