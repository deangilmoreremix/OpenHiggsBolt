-- Reserve /white-label (a route folder that arrived on main after the earlier slug migrations were applied) so a Video Page
-- cannot claim it as a link name. Full list = RESERVED_SLUGS in src/lib/landingPages/enhance/publishing.js. Safe to re-run.
-- NOT applied by the code change: apply it when approved. Check first: select slug from public.landing_pages where lower(slug) = 'white-label';
alter table public.landing_pages drop constraint if exists landing_pages_slug_not_reserved;
alter table public.landing_pages add constraint landing_pages_slug_not_reserved
  check (slug is null or slug <> all (array[
    'api', 'admin', 'studio', 'p', 'sign-in', 'sign-up', 'login', 'logout', 'dashboard', 'pricing', 'academy', 'static', 'assets', 'public', 'new', 'edit', 'embed', 'preview', 'www', 'app', 'help', 'support', 'null', 'undefined',
    'account', 'actions', 'agents', 'assistant', 'demo', 'env-error', 'forgot-password', 'go-ai-viral', 'how-to-create', 'personalization-demo', 'reseller', 'vfx', 'vidbee', 'white-label', 'smartwarmupai-app', 'smartwarmupai-help', 'workflow',
    'animate', 'asset', 'brand', 'brand-studio', 'campaign', 'photo-studio',
    'caption-looks', 'deep-dives', 'demos', 'fonts', 'landing', 'landing-art', 'layers-demo', 'lottie', 'media', 'mediapipe', 'motion-studio', 'thumbnails', 'vfx-effects', 'vfx-thumbs', 'vsl', 'zackd', 'hyperframes', 'occ-templates', 'sound-effects', 'thumbnail-fonts',
    'signed-out', 'email-warmup', 'sitemap', 'robots', 'favicon', 'manifest', 'studios', 'studio-guides', 'video-outreach-app'
  ]));
