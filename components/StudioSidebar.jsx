'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AppWindow, AudioLines, Bot, ChartColumn, ChevronDown, ChevronsLeft, ChevronsRight, Clapperboard, Download,
  Film, FolderOpen, GraduationCap, Image as ImageIcon, Images, Layers, Mail, Megaphone, MessageSquare, Mic,
  Move, Palette, Pencil, PersonStanding, Phone, Scissors, Send, Sparkles, TrendingUp, UserRound, Users,
  Video, Wand2, Workflow, Zap,
} from 'lucide-react';
import { TAB_BADGES, TAB_LABELS, TAB_GROUPS, groupIdForTab, groupItemIds } from './studioMenuGroups';

const STORAGE_KEY = 'sv:sidebar';
const NARROW_WIDTH = 76;
const WIDE_WIDTH = 232;

export const STUDIO_ICONS = {
  'brand-studio': Palette, storyboard: Clapperboard, 'design-agent': MessageSquare, 'go-ai-viral': TrendingUp,
  image: ImageIcon, 'ai-influencer': UserRound, layers: Layers,
  video: Video, cinema: Film, 'vfx-studio': Wand2, marketing: Megaphone, zackd: Zap, microdrama: Images,
  'motion-director': Sparkles, 'motion-control': Move, recast: PersonStanding, lipsync: Mic, audio: AudioLines,
  smartdownloader: Download, clipping: Scissors, edit: Pencil, smartchat: MessageSquare,
  'thumbnail-studio': ImageIcon, smartwarmupai: Mail, 'video-outreach': Send, smartreports: ChartColumn,
  agentsdr: Users, smartsales: Phone,
  workflows: Workflow, agents: Bot, 'muapi-studio': Sparkles, apps: AppWindow,
};

// Long product names may only wrap between their words in the narrow menu, never mid-word.
const narrowLabel = (label) => label.replace(/^Smart(?=[A-Z])/, 'Smart\u200b').replace(/(?=SDR$)/, '\u200b');

// Menu state (wide or narrow, and which groups are folded) is remembered per browser.
const loadState = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return { wide: !!saved.wide, collapsed: Array.isArray(saved.collapsed) ? saved.collapsed : [] };
  } catch {
    return { wide: false, collapsed: [] };
  }
};

export default function StudioSidebar({ activeTab, onSelect, showLibrary = false, academyActive = false, mobileOpen = false, onCloseMobile = () => {} }) {
  const [{ wide, collapsed }, setState] = useState(loadState);
  const scroller = useRef(null);
  const isWide = wide || mobileOpen; // the phone drawer always shows full names

  const update = (change) => setState((current) => {
    const next = { ...current, ...change(current) };
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* blocked storage: the menu just forgets */ }
    return next;
  });
  const toggleGroup = (id) => update((s) => ({ collapsed: s.collapsed.includes(id) ? s.collapsed.filter((g) => g !== id) : [...s.collapsed, id] }));

  // The group holding the open studio is unfolded, and the studio is scrolled into view (never the page itself).
  useEffect(() => {
    const owner = groupIdForTab(activeTab);
    if (owner) update((s) => ({ collapsed: s.collapsed.filter((g) => g !== owner) }));
  }, [activeTab]);
  useEffect(() => {
    const box = scroller.current;
    const current = box?.querySelector(`[data-tab="${activeTab}"]`);
    if (!current) return;
    const top = current.offsetTop - box.offsetTop;
    if (top < box.scrollTop || top + current.offsetHeight > box.scrollTop + box.clientHeight) {
      box.scrollTop = Math.max(0, top - box.clientHeight / 2);
    }
  }, [activeTab, collapsed, mobileOpen]);

  const itemClass = (active) => `flex w-full flex-shrink-0 cursor-pointer rounded-xl transition-colors ${
    isWide ? 'flex-row items-center gap-3 px-3 py-2 text-left' : 'flex-col items-center gap-1 px-0.5 py-2 text-center'
  } ${active ? 'bg-[#22d3ee]/10 text-[#22d3ee]' : 'text-white/50 hover:bg-white/5 hover:text-white'}`;
  const labelClass = isWide ? 'min-w-0 flex-1 truncate text-xs font-semibold' : 'w-full break-words text-[8px] font-bold uppercase leading-tight';

  const content = (id, label, Icon, badge) => (
    <>
      <Icon size={18} className="shrink-0" aria-hidden="true" />
      <span className={labelClass}>{isWide ? label : narrowLabel(label)}</span>
      {isWide && badge && <span className="shrink-0 rounded-full border border-amber-400/40 px-1.5 text-[9px] font-bold uppercase text-amber-300">{badge}</span>}
    </>
  );

  const studioButton = (id, label, Icon) => (
    <button
      key={id}
      type="button"
      data-tab={id}
      aria-label={label}
      aria-current={activeTab === id ? 'page' : undefined}
      onClick={() => { onSelect(id); onCloseMobile(); }}
      className={itemClass(activeTab === id)}
    >
      {content(id, label, Icon, TAB_BADGES[id])}
    </button>
  );

  return (
    <>
      {mobileOpen && <div data-testid="studio-menu-backdrop" onClick={onCloseMobile} className="fixed inset-0 z-[60] bg-black/60 md:hidden" />}
      <aside
        style={{ width: isWide ? WIDE_WIDTH : NARROW_WIDTH }}
        className={`flex-shrink-0 flex-col border-r border-white/5 bg-[#0a0a0a] ${mobileOpen ? 'fixed inset-y-0 left-0 z-[70] flex' : 'hidden md:flex'}`}
      >
        {!mobileOpen && (
          <button
            type="button"
            aria-expanded={wide}
            aria-label={wide ? 'Collapse menu' : 'Expand menu'}
            onClick={() => update((s) => ({ wide: !s.wide }))}
            className={`mx-1 mt-2 ${itemClass(false)}`}
            style={{ width: 'auto' }}
          >
            {content(null, wide ? 'Collapse menu' : 'Expand', wide ? ChevronsLeft : ChevronsRight)}
          </button>
        )}
        <nav ref={scroller} aria-label="Studios" className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-1 pb-4 pt-1">
          {TAB_GROUPS.map((group) => {
            const closed = collapsed.includes(group.id);
            return (
              <div key={group.id} role="group" aria-label={group.label}>
                <button
                  type="button"
                  aria-expanded={!closed}
                  onClick={() => toggleGroup(group.id)}
                  className={`mt-2 flex w-full items-center justify-center gap-1 border-t border-white/5 pt-3 pb-1 text-[8px] font-black uppercase text-white/30 hover:text-white/70 ${isWide ? 'tracking-[0.14em]' : 'tracking-normal'}`}
                >
                  <span className="min-w-0 text-center">{isWide ? group.label : group.short || group.label}</span>
                  <ChevronDown size={12} aria-hidden="true" className={`shrink-0 transition-transform ${closed ? '-rotate-90' : ''}`} />
                </button>
                {!closed && groupItemIds(group).map((id) => studioButton(id, TAB_LABELS[id] || id, STUDIO_ICONS[id] || Sparkles))}
              </div>
            );
          })}
          <div className="mt-2 border-t border-white/5 pt-2">
            <Link href="/academy" aria-label="Academy" aria-current={academyActive ? 'page' : undefined} onClick={onCloseMobile} className={itemClass(academyActive)}>
              {content(null, 'Academy', GraduationCap)}
            </Link>
            {showLibrary && studioButton('library', 'Library', FolderOpen)}
          </div>
        </nav>
      </aside>
    </>
  );
}
