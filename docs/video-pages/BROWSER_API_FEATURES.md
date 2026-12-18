# Browser-only features (no server, no AI credits)

Image optimisation (canvas, on request, aspect and transparency kept; falls back if the image host blocks it), broken-asset detection (https only, bounded), page diagnostics (Performance API; only measured values), QR codes (SVG/PNG), draft recovery and version history (localStorage, per user and page, cleared on request), picture-in-picture, playback speed, reduced-motion, IntersectionObserver lazy loading, Do-Not-Track respect for analytics.
Limits: local copies live only in that browser; cross-origin images cannot be re-encoded.
