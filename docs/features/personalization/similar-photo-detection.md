---
name: Same photo found twice
area: personalization
status: beta
added: 2026-12-11
pr: deangilmoreremix/OpenHiggsBolt#339
route: Personalization window > Find your business > photos found on the website
code:
  - src/shared/personalization/imageSimilarity.ts
  - src/shared/personalization/imageFingerprint.ts
  - src/shared/personalization/useImageSimilarity.ts
  - src/shared/personalization/assetSource.ts
  - src/shared/personalization/profileSuggestions.ts
  - src/shared/personalization/personalizationPlan.ts
---

## What it does
Websites often show the same photo more than once: a hero image repeated further down, or a resized copy in a gallery. After photos are found, the window checks them on the device for exact copies (the same file) and look-alikes (the same photo resized or recompressed). A later copy is marked in its tooltip and caption as "Same photo as another one" or "Looks like another photo", and the automatic suggestions for logos, products and scenes skip the later copy and use the first one. Nothing is hidden, deselected or deleted: the person can still pick a copy by hand.

A look-alike only counts when the two photos have nearly the same shape and neither is a flat color, so two different logos that are mostly white are never called copies. Photos that cannot be read (for example some vector files) are left alone.

## How it works
The browser reads each photo once (two at a time, through the same download path the background-removal queue uses), takes a SHA-256 of the file, and a 9 by 8 grayscale thumbnail for a difference hash. Two hashes within 5 of 64 bits are called the same photo. The original file is used, so removing a background never changes the answer.

## Depends on
The browser's own crypto, image decoding and canvas. No server, no model, no AI credits, no new library.

## How to test
Find a website that repeats a photo. The later copy's tooltip says it is a copy, and the suggestions use the first one.

Status: built and unit-tested (pure matching, the hook with the photo reads mocked, and the suggestion rules). Not run on real websites here.
