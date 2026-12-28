---
title: Sites that need a sign-in
description: Why some links need a sign-in and how to give the downloader a cookies file.
order: 6
---

# Sites that need a sign-in

Some videos only play when you are signed in to the site: private or members-only videos, age-restricted videos, and some sites that ask every visitor to log in. Without your sign-in, the download fails with a message such as "This download needs a signed-in session".

## Why

Downloads run on the SmartVideo GO server, not on your computer, so the downloader cannot see the accounts you are signed in to in your own browser. The browser options in **Settings → Cookies** (such as reading cookies from Chrome) cannot reach your computer either. What works is a **cookies file** that you export yourself.

## Add a cookies file

1. Sign in to the site in your own browser.
2. Export your cookies for that site as a **Netscape-format `cookies.txt`** file, with a cookies-export extension you trust.
3. Open **Settings → Cookies** and press **Choose cookies file**. The app checks the file and shows its status.
4. Retry the download.

Cookies expire, so export a fresh file when downloads start failing again.

## Keep it safe

- A cookies file lets whoever has it act as you on that site. Only use accounts you are allowed to use, and consider a separate account.
- The file is stored on the server. Anyone who can use this Smartvid Downloader shares its settings, so do not add cookies you do not want shared.
- Press **Clear cookies** in **Settings → Cookies** when you are done.

## Other reasons a link fails

- The site blocks cloud servers. Try again later, or try another link to the same video.
- The link is a direct file (`.mp4`). Use the page link that contains the video instead.
- The video is private or deleted. Check it in a private browser window first.

If it still fails, press **Show details** next to the item and send the message to support: [support@smartvid.app](mailto:support@smartvid.app).
