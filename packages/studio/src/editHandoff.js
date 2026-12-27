// "Edit video" in the Library: opens a finished video in one of the editors.
// The Library stores it, the editor picks it up once when it opens (useEditVideo).
import { useEffect, useRef } from "react";

const KEY = "sv_edit_video";
const TTL = 10 * 60 * 1000;

export const EDIT_GROUPS = [
  { title: "Cut and arrange", editors: [
    { id: "clipping", label: "AI Clipping" },
  ] },
  { title: "Change with AI", editors: [
    { id: "video", label: "Video Studio" },
    { id: "lipsync", label: "Lip Sync" },
    { id: "recast", label: "Body Swap" },
    { id: "motion-control", label: "Motion Control" },
  ] },
];

export function stageEditVideo(editor, item) {
  try {
    const name = String(item.prompt || "My video").slice(0, 80);
    const { url, regenerate, prompt, aspectRatio } = item;
    const extra = regenerate ? { regenerate, prompt, aspectRatio } : {};
    sessionStorage.setItem(KEY, JSON.stringify({ editor, url, name, at: Date.now(), ...extra }));
  } catch { /* storage blocked: the editor still opens, empty */ }
}

/** The video waiting for this editor, or null. Reading it clears it. */
export function takeEditVideo(editor) {
  try {
    const pending = JSON.parse(sessionStorage.getItem(KEY) || "null");
    if (!pending || pending.editor !== editor) return null;
    sessionStorage.removeItem(KEY);
    return Date.now() - pending.at > TTL ? null : pending;
  } catch {
    return null;
  }
}

/**
 * Calls apply(video) if a video is waiting. Deferred so a studio's saved draft is restored first.
 * `scope` is the account key the draft is saved under: when it arrives after the studio opened, the draft
 * is restored again, so the same video is applied again.
 */
export function useEditVideo(editor, apply, scope) {
  const latest = useRef(apply);
  latest.current = apply;
  const taken = useRef(null);
  const seenScope = useRef(scope);
  useEffect(() => {
    const keyArrived = !seenScope.current && !!scope;
    const timer = setTimeout(() => {
      seenScope.current = scope;
      const fresh = takeEditVideo(editor);
      if (fresh) taken.current = fresh;
      const replay = keyArrived && taken.current && Date.now() - taken.current.at <= TTL;
      const video = fresh || (replay ? taken.current : null);
      if (video) latest.current(video);
    }, 0);
    return () => clearTimeout(timer);
  }, [editor, scope]);
}
