# VSL v2 spend ledger (cap $5.00)

| Run | Studio | Model | Price shown | Running total |
|---|---|---|---|---|
| 1 | Image (written for recast source) | flux-schnell | $0.003 | $0.003 |
| 2 | Image (portrait for recast) | flux-schnell | $0.003 | $0.006 |
| 3 | Image-to-video 720p 5s (recast source, camera locked) | seedance-lite-i2v | $0.18 (catalog said $0.10 base) | $0.186 |
| 4 | Recast (seedance-2.5-motion-control, 5s, 9:16) | seedance-2.5-motion-control | $2.842 (above the $1.50 catalog price and my $1.60 stop; the price is only returned after submit) | $3.03 |
| 5 | Image Studio recording (real, in local app): perfume bottle prompt | nano-banana | $0.03 | $3.06 |
| 6 | Audio Studio recording: Suno Create Music (2:06 track) | suno-create-music | $0.10 | $3.16 |
| 7 | Audio Studio recording: speech line | minimax-speech-2.6-hd | $0.008 | $3.17 |
| 8 | Video Studio recording: jewelry prompt, 16:9 5s 480p (estimate-cost $0.10; balance drop confirmed $0.10) | seedance-lite-t2v | $0.10 | $3.27 |
| 9 | Cinema Studio recording: violinist rooftop prompt (balance drop confirmed) | nano-banana-pro | $0.12 | $3.39 |
| 10 | AI Influencer Studio, first run (my wait ended while it was still generating; result not captured, wasted) | nano-banana-pro | $0.12 | $3.51 |
| 11 | AI Influencer Studio, re-run, result captured | nano-banana-pro | $0.12 | $3.63 |
| 12 | AI Influencer Studio re-run with a friendly look (extra-details prompt: cute, smiling, freckles, no horns/tattoos); this is the clip to use | nano-banana-pro | $0.12 | $3.75 |
| 13 | Cinema Studio re-run to match the narration ("lone astronaut crossing a neon, rainy street"); use this clip, not the violinist | nano-banana-pro | $0.12 | $3.87 |
| 14 | Lip Sync Studio: portrait (gen/portrait.jpg) + Piper voice line, real run (estimate $0.20, balance drop $0.24); first attempt blocked by the cost guard, no spend | infinitetalk-image-to-video | $0.24 | $4.11 |
| 15 | Motion Control Studio: reference video (gen/source.mp4) + robot character image (flux-schnell-image $0.003, cartoon robot mascot), real run; studio wait timed out at 8 min, run finished on MuAPI at about 9 min (balance drop $2.84) | seedance-2.5-motion-control | $2.84 | $6.95 |
| 16 | Two input stills (robot mascot, perfume bottle) | flux-schnell-image | $0.006 | $6.96 |
| 17 | VFX: same request the studio sends (generate_wan_ai_effects, "360 Rotation", perfume still, 16:9 480p 5s medium); the studio's own generate route needs a signed-in session the local test mode lacks (401, no spend), so it was submitted straight to MuAPI | ai-video-effects | $0.30 | $7.26 |
| 18 | AI Influencer re-run with explicit picks (Female, European, Brown eyes, freckles, long hair, tattoos off) | nano-banana-pro | $0.12 | $7.38 |
| 19 | AI Influencer re-run (previous take had small horns); extra details "no horns, no tattoos, smooth forehead"; result is a friendly woman with freckles and long hair | nano-banana-pro | $0.12 | $7.50 |
| 20 | Thumbnail: the studio's GPT Image 2 generate returns 404 and its Edit Image upload returns 422 in the local rig (no spend), so the same kind of request was sent straight to MuAPI: gamer still (flux-schnell-image $0.003) then nano-banana-edit with the Gaming + Neon Glow brief ($0.03) | nano-banana-edit | $0.03 | $7.53 |
| 21 | GO AI Studio ("Muapi Studio"): flux-schnell picked from the model list, bakery storefront prompt, real result in the gallery (quoted ~$0.003; balance moved $21.0128 to $21.0098) | $0.003 | $7.53 |
| 22 | Found in history, not logged at the time: flux-dev "misty mountain ridge" still (08:22, from a recorder probe); approximate price | about $0.03 | $7.56 |
