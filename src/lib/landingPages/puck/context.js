import { createContext, useContext, useId } from 'react';

/** What every Puck component needs from the page it is on: the page row, contact tokens, event handlers. */
export const PageContext = createContext(/** @type {any} */ ({ page: null, tokens: {}, handlers: {}, preview: true }));
export const usePage = () => useContext(PageContext);

/** The message shown after a visitor signs up with an email box (edited on the page settings, "Thank-you message"). */
export const ThanksContext = createContext('Thanks! Check your inbox.');
export const useThanks = () => useContext(ThanksContext);

/** What happens after a form is sent: the thank-you message (default) or a redirect to an https page. Set on the page settings. */
export const FormSettingsContext = createContext({ action: 'message', url: '' });
export const useFormSettings = () => useContext(FormSettingsContext);

/** Options of the video viewer (start/stop times, subtitles, text and a button on the video...), handed down by the component that holds the video slot. */
export const ViewerContext = createContext(/** @type {any} */ ({}));
export const useViewer = () => useContext(ViewerContext);

/** Counts the pictures of one page in render order, so the first is loaded eagerly and the rest lazily (see ImageScope). */
export const ImageRegistry = createContext(/** @type {Map<string, number>|null} */ (null));
export function useImageIndex() {
  const reg = useContext(ImageRegistry);
  const id = useId();
  if (!reg) return -1;
  if (!reg.has(id)) reg.set(id, reg.size);
  return reg.get(id);
}

/** Counts the video players of one page in render order (the first loads its metadata at once, later ones wait until they are near the screen). */
export const VideoRegistry = createContext(/** @type {Map<string, number>|null} */ (null));
export function useVideoIndex() {
  const reg = useContext(VideoRegistry);
  const id = useId();
  if (!reg) return -1;
  if (!reg.has(id)) reg.set(id, reg.size);
  return reg.get(id);
}

/** The business pictures the owner approved (see enhance/profileImages.js): offered at the top of every picture field's library. */
export const ProfileImagesContext = createContext(/** @type {{id:string,url:string,name:string,alt:string,category:string,kind:string}[]} */ ([]));
export const useProfileImages = () => useContext(ProfileImagesContext);

/** The business videos the owner approved with a rights decision (see enhance/profileVideos.js): offered in the video fields' library. */
export const ProfileVideosContext = createContext(/** @type {{id:string,url:string,title:string,thumbnail:string,kind:string,provider:string,playable:boolean,name:string}[]} */ ([]));
export const useProfileVideos = () => useContext(ProfileVideosContext);
