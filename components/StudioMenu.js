'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  TAB_GROUPS,
  TAB_DESCRIPTIONS,
  TAB_BADGES,
  groupIdForTab,
} from './studioMenuGroups';

const RECENT_KEY = 'studio_menu_recent_v1';
const MAX_RECENT = 3;

const loadRecent = () => {
  if (typeof window === 'undefined') return [];
  try {
    const list = JSON.parse(window.localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(list) ? list.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
};

const ACTIVE_UNDERLINE =
  'absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-[#22d3ee] to-[#a855f7] rounded-full shadow-[0_0_8px_rgba(34,211,238,0.5)]';

function StudioItem({ id, label, active, onPick }) {
  const badge = TAB_BADGES[id];
  return (
    <button
      type="button"
      role="menuitem"
      data-tab={id}
      aria-current={active ? 'page' : undefined}
      onClick={() => onPick(id)}
      className={`w-full text-left rounded-lg px-3 py-2 transition-colors ${
        active ? 'bg-[#22d3ee]/10' : 'hover:bg-white/5'
      }`}
    >
      <span className="flex items-center gap-2">
        <span className={`text-[13px] font-medium ${active ? 'text-[#22d3ee]' : 'text-white/90'}`}>{label}</span>
        {badge && (
          <span className="rounded-full border border-[#a855f7]/50 px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-[#c084fc]">
            {badge}
          </span>
        )}
      </span>
      {TAB_DESCRIPTIONS[id] && (
        <span className="mt-0.5 block text-[11px] leading-snug text-white/40">{TAB_DESCRIPTIONS[id]}</span>
      )}
    </button>
  );
}

function GroupBody({ group, labelFor, activeTab, onPick, recent }) {
  const sections = group.sections || [{ label: null, items: group.items }];
  const recentHere = recent.filter((id) => sections.some((s) => s.items.includes(id)));
  return (
    <div>
      {recentHere.length > 0 && (
        <div className="mb-2 border-b border-white/5 pb-2">
          <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-white/30">Recently used</div>
          {recentHere.map((id) => (
            <StudioItem key={`recent-${id}`} id={id} label={labelFor(id)} active={activeTab === id} onPick={onPick} />
          ))}
        </div>
      )}
      {sections.map((section) => (
        <div key={section.label || group.id} className="mb-1 last:mb-0">
          {section.label && (
            <div className="px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wider text-white/30">
              {section.label}
            </div>
          )}
          {section.items.map((id) => (
            <StudioItem key={id} id={id} label={labelFor(id)} active={activeTab === id} onPick={onPick} />
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * Header studio menu: one button per step (Plan, Images, Video, ...) that opens a panel
 * of studios on desktop, and a single Menu button with an accordion sheet on mobile.
 */
export default function StudioMenu({ activeTab, labelFor, onSelect, mobileFooter = null }) {
  const [openGroup, setOpenGroup] = useState(null); // desktop: group id
  const [sheetOpen, setSheetOpen] = useState(false); // mobile
  const [sheetGroup, setSheetGroup] = useState(null); // mobile accordion
  const [recent, setRecent] = useState([]);
  const rootRef = useRef(null);
  const activeGroupId = groupIdForTab(activeTab);

  useEffect(() => {
    setRecent(loadRecent());
  }, []);

  useEffect(() => {
    if (!openGroup && !sheetOpen) return undefined;
    const onDown = (e) => {
      if (openGroup && rootRef.current && !rootRef.current.contains(e.target)) setOpenGroup(null);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpenGroup(null);
        setSheetOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [openGroup, sheetOpen]);

  const pick = useCallback(
    (id) => {
      setRecent((prev) => {
        const next = [id, ...prev.filter((x) => x !== id)].slice(0, MAX_RECENT);
        try {
          window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
        } catch {
          /* storage unavailable: recents just won't persist */
        }
        return next;
      });
      setOpenGroup(null);
      setSheetOpen(false);
      onSelect(id);
    },
    [onSelect],
  );

  return (
    <div ref={rootRef} className="relative h-full flex items-center">
      {/* Desktop: one button per step */}
      <div role="menubar" aria-label="Studios" className="hidden md:flex items-center gap-1 h-full">
        {TAB_GROUPS.map((group) => {
          const isOpen = openGroup === group.id;
          const isActive = activeGroupId === group.id;
          return (
            <div key={group.id} className="relative h-full flex items-center">
              <button
                type="button"
                data-group={group.id}
                aria-haspopup="menu"
                aria-expanded={isOpen}
                onClick={() => setOpenGroup(isOpen ? null : group.id)}
                onMouseEnter={() => openGroup && setOpenGroup(group.id)}
                className={`relative h-full px-3 text-[13px] font-medium whitespace-nowrap transition-colors ${
                  isActive || isOpen ? 'text-[#22d3ee]' : 'text-white/50 hover:text-white'
                }`}
              >
                <span className="relative z-10 flex items-center gap-1">
                  {group.label}
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </span>
                {isActive && <div className={ACTIVE_UNDERLINE} />}
              </button>
              {isOpen && (
                <div
                  role="menu"
                  aria-label={group.label}
                  className="absolute left-0 top-full z-50 mt-px w-72 max-h-[calc(100vh-4rem)] overflow-y-auto rounded-xl border border-white/10 bg-[#0a0a0a] p-2 shadow-2xl"
                >
                  <div className="px-3 pb-1 pt-1 text-[11px] text-white/40">{group.hint}</div>
                  <GroupBody group={group} labelFor={labelFor} activeTab={activeTab} onPick={pick} recent={recent} />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Mobile: one Menu button */}
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={sheetOpen}
        onClick={() => setSheetOpen(true)}
        className="md:hidden flex items-center gap-2 px-3 py-1.5 rounded-md border border-white/10 bg-white/5 text-[13px] font-bold text-white/80"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M3 6h18M3 12h18M3 18h18" />
        </svg>
        <span>{labelFor(activeTab)}</span>
      </button>

      {sheetOpen && typeof document !== 'undefined' && createPortal(
        <div className="md:hidden fixed inset-0 z-[60] flex flex-col bg-[#050505]" role="dialog" aria-modal="true" aria-label="Studios">
          <div className="flex h-14 flex-shrink-0 items-center justify-between border-b border-white/10 px-4">
            <span className="text-sm font-bold text-white">Studios</span>
            <button
              type="button"
              onClick={() => setSheetOpen(false)}
              aria-label="Close menu"
              className="rounded-md px-3 py-1.5 text-[13px] font-bold text-white/80 hover:bg-white/10"
            >
              Close
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-3">
            {TAB_GROUPS.map((group) => {
              const isOpen = (sheetGroup ?? activeGroupId) === group.id;
              return (
                <div key={group.id} className="mb-1 rounded-xl border border-white/5">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setSheetGroup(isOpen ? '' : group.id)}
                    className="flex w-full items-center justify-between px-4 py-3 text-left"
                  >
                    <span>
                      <span className={`block text-[14px] font-semibold ${activeGroupId === group.id ? 'text-[#22d3ee]' : 'text-white'}`}>
                        {group.label}
                      </span>
                      <span className="block text-[11px] text-white/40">{group.hint}</span>
                    </span>
                    <svg
                      width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
                      className={`text-white/50 transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true"
                    >
                      <path d="M6 9l6 6 6-6" />
                    </svg>
                  </button>
                  {isOpen && (
                    <div className="px-2 pb-2">
                      <GroupBody group={group} labelFor={labelFor} activeTab={activeTab} onPick={pick} recent={recent} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {mobileFooter && (
            <div className="flex flex-shrink-0 flex-wrap items-center gap-2 border-t border-white/10 p-3" onClick={() => setSheetOpen(false)}>
              {mobileFooter}
            </div>
          )}
        </div>,
        document.body,
      )}
    </div>
  );
}
