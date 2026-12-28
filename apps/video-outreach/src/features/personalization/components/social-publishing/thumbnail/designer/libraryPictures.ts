'use client';

import { useEffect, useState } from 'react';
import type { LibraryItem } from './WebsitePictures';

/** The most library pictures offered at once (the website search is capped the same way). */
export const MAX_LIBRARY = 40;

type LibraryRow = { url: string; kind: string; name: string };

/** A library row as a picture choice: only pictures the browser can show, each address once, nothing else. */
export function libraryItems(rows: readonly LibraryRow[]): LibraryItem[] {
  const seen = new Set<string>();
  const out: LibraryItem[] = [];
  for (const r of rows) {
    if (r.kind !== 'image' || !/^(https:|data:image\/)/i.test(r.url) || seen.has(r.url)) continue;
    seen.add(r.url);
    // The library does not record which business a picture is for, so it is offered as "other"; the person still chooses where it goes.
    out.push({ url: r.url, kind: 'other', name: r.name || r.url.split('/').pop()?.split('?')[0]?.slice(0, 40) || 'Library picture' });
    if (out.length >= MAX_LIBRARY) break;
  }
  return out;
}

/**
 * The customer's own asset library (the same list the Video Pages picker reads: the asset library plus the account's finished
 * pictures), read once when the designer opens. A library that cannot be read leaves the website search working on its own.
 */
export function useLibraryPictures(): LibraryItem[] {
  const [items, setItems] = useState<LibraryItem[]>([]);
  useEffect(() => {
    let live = true;
    // The bundle reads its own asset library (the same list its Assets panel shows), as the signed-in caller.
    // @ts-ignore plain JS modules
    void Promise.all([import('../../../../../../lib/authContext.js'), import('../../../../../../lib/assetLibrary.js')])
      .then(async ([auth, lib]) => {
        const rows = await lib.listAssets(await auth.getAuthContext(), { type: 'image' });
        return (rows as Array<{ url?: string; name?: string }>).slice(0, MAX_LIBRARY).map((r) => ({ url: String(r.url || ''), kind: 'image', name: String(r.name || '') }));
      })
      .then((rows) => { if (live) setItems(libraryItems(rows)); })
      .catch(() => { /* not signed in, or the library is unavailable */ });
    return () => { live = false; };
  }, []);
  return items;
}
