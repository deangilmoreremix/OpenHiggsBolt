'use client';

/**
 * Personalize for the studios that have no prompt bar or media of their own.
 * One button in the studio chrome hands the modal the user's newest saved image or video
 * (account library, plus this browser's studio history). See
 * docs/features/studio/prompt-bar-personalize-button.md.
 */

import { useEffect, useMemo, useState } from 'react';
import { PersonalizeToolbarAction } from '@/components/PersonalizeVideoAction';
import { ACCOUNT_LIBRARY_CHANGED, liveStudioHistory, listAccountGenerations } from '@/src/lib/accountGenerations.js';
import {
  LATEST_CREATION_EMPTY_HINT,
  PERSONALIZE_CHROME_STUDIOS,
  latestCreationToPersonalizeOptions,
} from '@/shared/personalization/latestCreation';

// The prompt-bar look, shared by the studios' own buttons and this one.
export const PERSONALIZE_TOOLBAR_CLASS =
  'h-[38px] px-2 flex items-center gap-1 shrink-0 rounded-md border border-[#22d3ee]/40 bg-[#16161a]/60 hover:bg-[#202026]/80 text-[#22d3ee]/80 hover:text-[#22d3ee] text-xs font-semibold whitespace-nowrap shadow-inner transition-all focus:outline-none focus-visible:ring-1 focus-visible:ring-[#22d3ee]/30';
export const PERSONALIZE_TOOLBAR_DISABLED_CLASS = 'opacity-50 cursor-not-allowed hover:bg-[#16161a]/60';

export const PersonalizeSparkIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" />
  </svg>
);

/** This browser's studio history plus the account library (the account call fails quietly when signed out). */
async function loadLatestCandidates() {
  let live = [];
  try { live = liveStudioHistory(); } catch { /* storage unavailable */ }
  let account = [];
  try { account = await listAccountGenerations(); } catch { /* offline: use this browser's history */ }
  return [...account, ...live];
}

/** The hand-off payload for the newest saved image/video, refreshed when the window regains focus. */
export function useLatestCreationOptions(studioTab, originStudio) {
  const [items, setItems] = useState([]);

  useEffect(() => {
    let cancelled = false;
    let latest = 0;
    const refresh = () => {
      // Only the newest request may set the list: a slower, older one must not overwrite a newer answer.
      const mine = ++latest;
      loadLatestCandidates().then((list) => { if (!cancelled && mine === latest) setItems(list); });
    };
    refresh();
    window.addEventListener('focus', refresh);
    // A save or removal in the Library tab (or a finished result) reloads the buttons without waiting for a focus change.
    window.addEventListener(ACCOUNT_LIBRARY_CHANGED, refresh);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', refresh);
      window.removeEventListener(ACCOUNT_LIBRARY_CHANGED, refresh);
    };
  }, [studioTab]);

  return useMemo(
    () => latestCreationToPersonalizeOptions(items, originStudio || PERSONALIZE_CHROME_STUDIOS[studioTab] || 'apps'),
    [items, studioTab, originStudio],
  );
}

/**
 * @param {object} props
 * @param {string} props.studioTab shell tab id (a key of PERSONALIZE_CHROME_STUDIOS), or any id when `originStudio` is given
 * @param {string} [props.originStudio] overrides the origin studio recorded on the project
 * @param {string} [props.className]
 * @param {string} [props.disabledClassName]
 */
export default function LatestCreationPersonalize({
  studioTab,
  originStudio,
  className = PERSONALIZE_TOOLBAR_CLASS,
  disabledClassName = PERSONALIZE_TOOLBAR_DISABLED_CLASS,
}) {
  const options = useLatestCreationOptions(studioTab, originStudio);

  return (
    <PersonalizeToolbarAction
      options={options}
      className={className}
      disabledClassName={disabledClassName}
      emptyHint={LATEST_CREATION_EMPTY_HINT}
    >
      <PersonalizeSparkIcon />
      Personalize
    </PersonalizeToolbarAction>
  );
}
