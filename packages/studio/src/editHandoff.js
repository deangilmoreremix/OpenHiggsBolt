// "Edit video" in the Library: opens a finished video in one of the editors.
// The Library stores it, the editor picks it up once when it opens (useEditVideo).
import { useEffect, useRef } from "react";

const KEY = "sv_edit_video";
const TTL = 10 * 60 * 1000;

export const EDIT_GROUPS = [
  { title: "Cut and arrange", editors: [
    { id: "clipping", label: "AI Clipping" },
    { id: "smartchat", label: "SmartChat" },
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
    sessionStorage.setItem(KEY, JSON.stringify({ editor, url: item.url, name, at: Date.now() }));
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

/** Calls apply(video) once if a video is waiting. Deferred so a studio's saved draft is restored first. */
export function useEditVideo(editor, apply) {
  const latest = useRef(apply);
  latest.current = apply;
  useEffect(() => {
    const timer = setTimeout(() => {
      const video = takeEditVideo(editor);
      if (video) latest.current(video);
    }, 0);
    return () => clearTimeout(timer);
  }, [editor]);
}

/** Hands the video file to an editor running in an iframe (SmartChat) until it answers. */
export function sendVideoToFrame(iframe, video, { every = 1000, tries = 60 } = {}) {
  const id = `${video.at || Date.now()}`;
  let timer = 0;
  let stopped = false;
  const stop = () => {
    stopped = true;
    clearInterval(timer);
    window.removeEventListener("message", onReply);
  };
  function onReply(event) {
    if (event.source === iframe.contentWindow && event.data?.type === "smartvideo.media.imported" && event.data.id === id) stop();
  }
  window.addEventListener("message", onReply);
  const done = (async () => {
    const response = await fetch(video.url);
    if (!response.ok) throw new Error(`Could not read the video (${response.status})`);
    const blob = await response.blob();
    const ext = blob.type.includes("webm") ? "webm" : "mp4";
    const file = new File([blob], `${video.name}.${ext}`, { type: blob.type || "video/mp4" });
    if (stopped) return;
    let left = tries;
    timer = setInterval(() => {
      if (left-- <= 0) { stop(); return; }
      iframe.contentWindow?.postMessage({ type: "smartvideo.media.import", id, file }, new URL(iframe.src).origin);
    }, every);
  })();
  return { stop, done };
}
