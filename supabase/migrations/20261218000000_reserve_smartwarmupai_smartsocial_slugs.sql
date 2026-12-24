-- Reserve seven more top-level routes so a Video Page cannot claim them as a link name:
-- smartwarmupai-app and smartwarmupai-help (public/ folders served by the SmartWarmupAI redirects), smartsocial, smartsocial-demo,
-- social, social-preview (SmartSocial) and smartsales-ort (public/).
-- Same list as RESERVED_SLUGS in src/lib/landingPages/enhance/publishing.js (a unit test compares the two).
-- NOT applied by the code change: apply it with the other migrations.
-- Existing rows: a page that already holds one of these names would make this fail; check first with
--   select id, slug from public.landing_pages where lower(slug) in ('smartwarmupai-app', 'smartwarmupai-help', 'smartsocial', 'smartsocial-demo', 'social', 'smartsales-ort', 'social-preview');
-- Rollback: re-run the constraint from 20261217000000_reserve_notifications_slug.sql.
alter table public.landing_pages drop constraint if exists landing_pages_slug_not_reserved;
alter table public.landing_pages add constraint landing_pages_slug_not_reserved
  check (slug is null or slug <> all (array[

    'api', 'admin', 'studio', 'p', 'sign-in', 'sign-up', 'login', 'logout', 'dashboard', 'pricing', 'academy', 'static', 'assets', 'public', 'new', 'edit', 'embed', 'preview', 'www', 'app', 'help', 'support', 'null', 'undefined',
    'account', 'actions', 'agents', 'assistant', 'demo', 'env-error', 'forgot-password', 'go-ai-viral', 'how-to-create', 'personalization-demo', 'reseller', 'vfx', 'vidbee', 'workflow',
    'animate', 'asset', 'brand', 'brand-studio', 'campaign', 'photo-studio',
    'caption-looks', 'deep-dives', 'demos', 'fonts', 'landing', 'landing-art', 'layers-demo', 'lottie', 'media', 'mediapipe', 'motion-studio', 'thumbnails', 'vfx-effects', 'vfx-thumbs', 'vsl', 'zackd', 'hyperframes', 'occ-templates', 'sound-effects', 'thumbnail-fonts',
    'signed-out', 'email-warmup', 'sitemap', 'robots', 'favicon', 'manifest', 'studios', 'studio-guides', 'video-outreach-app',
    'white-label', 'notifications', 'smartwarmupai-app', 'smartwarmupai-help', 'smartsocial', 'smartsocial-demo', 'social', 'smartsales-ort', 'social-preview'
  ]));
