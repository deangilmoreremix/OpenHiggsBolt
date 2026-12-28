# Mixkit Stock Music Free License - verification record

> Record copied unchanged from the verification run of 2026-12-27; this heading note is the only addition.

Fetched: 2026-12-27 00:36 UTC (`date -u`)

## 1. License text

- https://mixkit.co/license/ itself only shows the heading "Stock Music Free License" and a "View License" link (WebFetch could not see the terms). The terms load in a modal from
  https://mixkit.co/license/modal/musicFree/ (fetched with curl, HTTP 200). Wayback was not needed (WebFetch blocks web.archive.org anyway). Verbatim text of that modal:

> Stock Music Free License
> Allowed: Podcasts; Social Media video posts; Online marketing ads; Educational Purposes; YouTube videos*
> Not Allowed: CDs & DVDs; TV & Radio Broadcasts; Video Games
>
> Items under the Mixkit Stock Music Free License can be used in your commercial and non-commercial projects for free.
>
> You're permitted to download, copy, modify, distribute and publicly perform the Music Items on any web or social media platform, including internet-based video on demand services, podcasts and advertisements.
>
> You're not allowed to use them in CDs or DVDs, video games or tv or radio broadcast. You're also not allowed to remix them (or incorporate in a music-only track), claim them as your own or register them on any rights management service.
>
> There are some important limits to these rights, described in our User Terms.
>
> \* If you receive a claim, please forward the details to team@mixkit.co for assistance.

- Attribution: the modal text says nothing about attribution. Mixkit's site metadata says assets can be used "in commercial and personal projects without attribution" (JSON-LD on https://mixkit.co/free-stock-music/house/). A search-result summary said attribution is "appreciated but not required"; I did not see that sentence on a page myself.
- NOT verified: the "User Terms" the license refers to for "important limits" were not fetched or read.
- Page intro: "On Mixkit, we have a specific license for each of our item types."

## 2. Claimed vs. listed on Mixkit

Claims come from .claude/skills/video-shotcraft/assets/audio/ATTRIBUTION.md (src/apps/motion-director/NOTICE.md gives no per-track titles; it only defers to upstream's ATTRIBUTION.md). Mixkit data comes from the JSON-LD on the listing pages (each entry: copyrightNotice "Mixkit Stock Music Free License", license https://mixkit.co/license/#musicFree).

| File | Claimed title / artist / URL | Found on Mixkit |
|---|---|---|
| cat-walk.mp3 | Cat Walk / Arulo / assets.mixkit.co/music/371/371.mp3 | Yes, https://mixkit.co/free-stock-music/house/ - exact title, artist, same asset URL (2:04) |
| g-eazy-nba-type.mp3 | G Eazy NBA type / Arulo / .../403/403.mp3 | Yes, https://mixkit.co/free-stock-music/hip-hop/ - exact title, artist, same asset URL (1:44) |
| house-vibez.mp3 | House Vibez / Lily J / .../745/745.mp3 | Yes, https://mixkit.co/free-stock-music/house/ - exact, same asset URL (1:51) |
| tonight-hiphop.mp3 | Tonight / Michael Ramir C. / .../841/841.mp3 | Yes, https://mixkit.co/free-stock-music/hip-hop/?page=2 - same asset URL (841) |

Not checked: that the bytes of our local mp3 files match the Mixkit downloads (no hash comparison; only title/artist/URL were matched). Also the older `bgm-tech-house.mp3` is noted in ATTRIBUTION.md as untraceable ("无法逐曲反查"); it is not one of the four and should not be used.

## 3. Verdicts

- cat-walk: listed on Mixkit under the Stock Music Free License.
- g-eazy-nba-type: listed on Mixkit under the Stock Music Free License.
- house-vibez: listed on Mixkit under the Stock Music Free License.
- tonight-hiphop: listed on Mixkit under the Stock Music Free License.

Restrictions that matter for our use (music under narration in promo/tutorial videos on our website): allowed - commercial use, modification, distribution and public performance on web/social platforms, advertisements, YouTube. Not allowed - CDs/DVDs, video games, TV or radio broadcast; remixing or putting the tracks in a music-only track; claiming them as our own; registering them with any rights-management service (so do not put them through Content ID or distributors). Practical points: do not offer the mp3s themselves as standalone downloads or in a music pack (the app's public/motion-studio/bgmlib/*.mp3 files are served from the site, so avoid presenting them as a downloadable library); if a claim arrives, forward it to team@mixkit.co. The User Terms limits remain unread.
