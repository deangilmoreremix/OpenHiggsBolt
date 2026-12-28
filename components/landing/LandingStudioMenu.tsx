'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  TAB_GROUPS,
  TAB_LABELS,
  TAB_DESCRIPTIONS,
  TAB_BADGES,
  landingHrefFor,
} from '../studioMenuGroups';
import { WHITE_LABEL_PATH, WHITE_LABEL_PRICE_LABEL } from '../../src/data/whiteLabel';

type Group = (typeof TAB_GROUPS)[number];
type Section = { label: string | null; items: string[] };

const sectionsOf = (group: Group): Section[] =>
  'sections' in group && group.sections
    ? (group.sections as Section[])
    : [{ label: null, items: (group as { items: string[] }).items }];

function Item({ id, onPick }: { id: string; onPick: () => void }) {
  const badge = (TAB_BADGES as Record<string, string>)[id];
  return (
    <a
      href={landingHrefFor(id)}
      onClick={onPick}
      className="block rounded-lg px-2.5 py-1.5 transition hover:bg-white/5 focus-visible:bg-white/5"
    >
      <span className="flex items-center gap-2 text-[13px] font-medium text-white/90">
        {(TAB_LABELS as Record<string, string>)[id] ?? id}
        {badge && (
          <span className={`flex-shrink-0 whitespace-nowrap rounded-full border px-1.5 py-px text-[10px] font-bold uppercase tracking-wide ${badge === 'Bonus' ? 'border-amber-400 bg-amber-400 text-black' : 'border-purple-400/50 text-purple-300'}`}>
            {badge}
          </span>
        )}
      </span>
      <span className="block text-[11px] leading-snug text-white/40">
        {(TAB_DESCRIPTIONS as Record<string, string>)[id]}
      </span>
    </a>
  );
}

/** Tag icon for the White Label link (decorative; the text names the link). */
function WhiteLabelIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" data-testid="white-label-icon">
      <path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V4h9l8.6 8.6a2 2 0 0 1 0 2.8z" />
      <circle cx="7.5" cy="8.5" r="1.3" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** The White Label page link: a highlighted row, first in the desktop panel and in the mobile sheet. */
function WhiteLabelLink({ onPick }: { onPick: () => void }) {
  return (
    <a
      href={WHITE_LABEL_PATH}
      onClick={onPick}
      data-testid="white-label-link"
      className="flex items-center gap-3 rounded-xl border border-cyan-400/30 bg-cyan-400/[0.07] px-3 py-2.5 transition hover:bg-cyan-400/[0.14] focus-visible:bg-cyan-400/[0.14]"
    >
      <span className="grid h-8 w-8 flex-shrink-0 place-items-center rounded-lg bg-cyan-400/20 text-cyan-300">
        <WhiteLabelIcon />
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-2 text-[13px] font-bold text-white">
          White Label
          <span className="whitespace-nowrap rounded-full border border-cyan-300/50 px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-cyan-200">{WHITE_LABEL_PRICE_LABEL}</span>
        </span>
        <span className="block text-[11px] leading-snug text-white/50">Put your brand on SmartVideo GO and sell it. Watch the film.</span>
      </span>
    </a>
  );
}

function GroupBody({ group, onPick }: { group: Group; onPick: () => void }) {
  return (
    <>
      {sectionsOf(group).map((section) => (
        <div key={section.label ?? group.id}>
          {section.label && (
            <div className="px-2.5 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wider text-white/30">
              {section.label}
            </div>
          )}
          {section.items.map((id) => (
            <Item key={id} id={id} onPick={onPick} />
          ))}
        </div>
      ))}
    </>
  );
}

/**
 * Landing header menu: every studio, grouped the way a user makes a video
 * (Plan, Images, Video & Audio, Finish, Automate). Each link jumps to that
 * studio's deep-dive video further down the page, so no sign-in is needed.
 * Desktop: one "All studios" button opens a panel of columns. Mobile: a full-screen sheet.
 */
export default function LandingStudioMenu({ variant }: { variant: 'desktop' | 'mobile' }) {
  const [open, setOpen] = useState(false);
  const [sheetGroup, setSheetGroup] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // The panel is wider than the space left of the button, so shift it to stay inside the window.
  const [shift, setShift] = useState(0);
  useLayoutEffect(() => {
    if (!open || variant !== 'desktop' || !rootRef.current || !panelRef.current) return;
    const root = rootRef.current.getBoundingClientRect();
    const width = panelRef.current.offsetWidth;
    const margin = 12;
    const centered = root.left + root.width / 2 - width / 2;
    const left = Math.min(Math.max(centered, margin), window.innerWidth - width - margin);
    setShift(left - centered);
  }, [open, variant]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const onDown = (e: MouseEvent) => {
      if (variant === 'desktop' && rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
    };
  }, [open, variant]);

  const close = () => setOpen(false);

  if (variant === 'desktop') {
    return (
      <div ref={rootRef} className="relative">
        <button
          type="button"
          aria-haspopup="true"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className={`flex items-center gap-1 py-1 transition hover:text-white ${open ? 'text-white' : ''}`}
        >
          All studios
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
        {open && (
          <div
            ref={panelRef}
            style={{ marginLeft: shift }}
            role="region"
            aria-label="All studios, in the order you make a video"
            className="absolute left-1/2 top-full z-50 mt-3 w-[min(66rem,calc(100vw-1.5rem))] -translate-x-1/2 rounded-2xl border border-white/10 bg-[#070707] p-4 shadow-2xl max-h-[calc(100vh-5.5rem)] overflow-y-auto overscroll-contain"
          >
            <div className="px-1 pb-3">
              <WhiteLabelLink onPick={close} />
            </div>
            <p className="px-2.5 pb-3 text-xs text-white/40">
              The order you make a video: plan it, make the images, make the video and its sound, then finish and publish.
            </p>
            <div className="grid grid-cols-4 gap-x-3 gap-y-4 lg:grid-cols-6">
              {TAB_GROUPS.map((group) => (
                <div key={group.id} className={group.id === 'video' ? 'lg:col-span-2' : ''}>
                  <div className="px-2.5 pb-1 text-[12px] font-bold text-cyan-300">{group.label}</div>
                  <GroupBody group={group} onPick={close} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="relative block py-1 transition hover:text-white"
      >
        All studios
      </button>
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[70] flex flex-col bg-[#050505]" role="dialog" aria-modal="true" aria-label="All studios">
            <div className="flex h-14 flex-shrink-0 items-center justify-between border-b border-white/10 px-4">
              <span className="text-sm font-bold text-white">All studios</span>
              <button type="button" onClick={close} className="rounded-md px-3 py-1.5 text-[13px] font-bold text-white/80 hover:bg-white/10">
                Close
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3">
              <div className="mb-2">
                <WhiteLabelLink onPick={close} />
              </div>
              {TAB_GROUPS.map((group) => {
                const isOpen = sheetGroup === group.id;
                return (
                  <div key={group.id} className="mb-1 rounded-xl border border-white/5">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setSheetGroup(isOpen ? null : group.id)}
                      className="flex w-full items-center justify-between px-4 py-3 text-left"
                    >
                      <span>
                        <span className="block text-[14px] font-semibold text-white">{group.label}</span>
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
                        <GroupBody group={group} onPick={close} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
