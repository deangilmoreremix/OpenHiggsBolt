---
title: AI prompts and chat
description: Summaries, chapters, FAQ, mind maps, translation and chat on a transcript.
order: 3
---

# AI prompts and chat

Once a video has a transcript, the AI tabs work on that text.

## Built-in tabs

| Tab | You get |
| --- | --- |
| **Overview** | A short summary of the video |
| **Chapters** | Titled sections; click a chapter or a quote to jump to that moment |
| **Generate FAQ** | Questions and answers drawn from what was said |
| **Create a mindmap** | A diagram of the topics |

Open **All prompts** for more: bullet points, statistics, grammar clean-up, paraphrase, key moments with times, a quiz, show notes, social posts and a web fact-check that lists its sources.

When a result is ready you can **Copy** it, **Save as image**, **Copy image** or **Share**, or press **Run again**.

## Your own prompts

**Edit prompts** opens the list. Use **Add prompt** to write your own, **Edit** to change a built-in one (**Reset** puts it back), and the **Tab** checkbox to pin a prompt to the tab row. **Run on a sample** tries a prompt on a built-in sample interview first, and nothing is saved.

## Chat

Ask questions about the video. The assistant reads the transcript and cites moments such as `[2:15]`. Tick **Let the assistant search the web** only when you want facts the video does not contain; those answers end with a list of sources. **Clear** starts over.

## Translate

Type a target language and press **Translate**. Each caption is translated on its own, so timing stays the same. Choose the translation from the player's **Captions** menu or use it for the subtitle export.

## Which AI runs this?

The AI features need an AI provider and its API key.

- In the **Smartvid Downloader** studio, open **Settings → Providers**, add a provider (OpenAI or another preset or compatible service), paste its key and choose a model. Use **Test connection** before you save. Until a provider is set up, the AI tabs tell you so.
- In the **web edition**, open the **AI summary** tab and press **OpenAI settings**. Paste an OpenAI key, check **Test connection**, then **Save**. Your administrator can also set the key on the server.

Your provider bills you for what you run. Only the transcript text and your question are sent to the AI service. The video and audio files stay on the server.
