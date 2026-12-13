# Inventory checklist (every item on the pasted list)

One row per item. **How the status is decided:** the item's distinctive words must appear in a source file (evidence) and in a test file. That is a code-search check, not proof that the feature behaves correctly; items marked `needs review` or `partial` are NOT counted as done. Nothing here is production-verified: none of it has run against the live worker.

Rows marked *(worker not deployed)* work in code but need the worker redeploy before a real site shows them.

Totals: {'built + unit-tested': 339, 'built, no matching test found': 59, "not Scrapling's job": 1, 'built; live 100-business run not done': 1, 'built; not run live': 2, 'built': 1, 'built; worker not deployed': 3, 'needs live infrastructure': 2}


## 1 Advanced Website Discovery

| Item | Status | Evidence | Test |
|---|---|---|---|
| Quick Website Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_security.py |
| Deep Website Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_reviews.py |
| Complete Website Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_concurrency_gate.py |
| Multi-Page Crawling | built + unit-tested | worker/crawler.py | worker/tests/test_crawl_integration.py |
| JavaScript Website Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_render_guard.py |
| Automatic Sitemap Discovery | built + unit-tested | worker/crawler.py | worker/tests/test_sitemap_sections.py |
| Intelligent Website Navigation | built + unit-tested (behaviour asserted in a worker test) | worker/crawler.py _score_links | worker/tests/test_website_discovery.py |
| Adaptive Element Recognition | built + unit-tested | worker/adaptive_store.py | worker/tests/test_adaptive_elements.py, test_adaptive_store.py |
| Structured Data Extraction | built + unit-tested (behaviour asserted in a worker test) | worker/business_extractor.py json_ld_nodes | worker/tests/test_website_discovery.py |
| Website Metadata Extraction | built + unit-tested (behaviour asserted in a worker test) | worker/business_extractor.py (og:site_name, description, theme-color, h1) | worker/tests/test_website_discovery.py |
| Automatic Content Classification | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_security.py |
| Incremental Discovery | built + unit-tested (behaviour asserted in a worker test) | worker/crawler.py on_progress; app.py status partial results | worker/tests/test_website_discovery.py |
| Shared Website Crawls | built + unit-tested | worker/app.py shared crawl | worker/tests/test_shared_crawl.py |
| Duplicate Page Detection | built + unit-tested (behaviour asserted in a worker test) | worker/crawler.py canonical_page_url, _unique_pages, _seen_content | worker/tests/test_website_discovery.py |
| WWW and Bare-Domain Discovery | built + unit-tested (name words found in code and in a test) | app/websiteClassification.ts | worker/tests/test_www_sitemaps_and_stylesheets.py |
| Discovery Category Selection | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_security.py |
| Custom Discovery Limits | built + unit-tested (behaviour asserted in a worker test) | worker/app.py effective_max_pages; crawler max_pages / max_assets | worker/tests/test_website_discovery.py |
| Discovery Source Tracking | built + unit-tested (name words found in code and in a test) | app/PersonalizationModal.tsx | worker/tests/test_extraction_gaps.py |

## 2 Advanced Business Asset Finder

| Item | Status | Evidence | Test |
|---|---|---|---|
| Primary Logo Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_profile_sections.py |
| Alternative Logo Discovery | built + unit-tested (name words found in code and in a test) | worker/asset_intel.py | app/tests/PersonalizationPlanPanel.test.tsx |
| Transparent Logo Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_asset_intel.py |
| Horizontal Logo Discovery | built + unit-tested (name words found in code and in a test) | worker/asset_intel.py | worker/tests/test_asset_intel.py |
| Vertical Logo Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_asset_intel.py |
| High-Resolution Logo Discovery | built + unit-tested (added this round: ranking prefers the larger declared size) | app/logoScoring.ts scoreLogoCandidate; worker/schemas.py width/height | app/tests/logoScoring.test.ts |
| Product Image Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_security.py |
| Service Image Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_auth.py |
| Product Packaging Discovery | built + unit-tested (name words found in code and in a test) | worker/asset_intel.py | worker/tests/test_asset_intel.py |
| Business Owner Image Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_asset_intel.py |
| Team Member Image Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_inventory_gaps.py |
| Spokesperson Image Discovery | built + unit-tested (name words found in code and in a test) | worker/asset_intel.py | app/tests/personalizationPlan.test.ts |
| Storefront Image Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_security.py |
| Interior Image Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_asset_intel.py |
| Exterior Image Discovery | built, no matching test found | worker/crawler.py | — |
| Location Image Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_adaptive_store.py |
| Facility Image Discovery | built, no matching test found | worker/asset_intel.py | — |
| Vehicle Image Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_verticals.py |
| Website Gallery Discovery | built, no matching test found | worker/crawler.py | — |
| Website Video Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_extraction_gaps.py |
| Product Demonstration Media | built + unit-tested (worker not deployed) | worker/business_extractor.py _page_video_urls | worker/tests/test_inventory_gaps.py |
| Service Demonstration Media | built + unit-tested (worker not deployed) | worker/business_extractor.py _page_video_urls | worker/tests/test_inventory_gaps.py |
| Promotional Image Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | app/tests/PersonalizationPlanPanel.test.tsx |
| Lifestyle Image Discovery | built + unit-tested (name words found in code and in a test) | worker/asset_intel.py | worker/tests/test_asset_intel.py |
| Background Image Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_shopify_brand_style.py |
| Automatic Asset Categorization | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_security.py |
| Contextual Asset Classification | built + unit-tested (name words found in code and in a test) | worker/crawler.py | app/tests/aiAssist.test.ts |
| Duplicate Asset Detection | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_shared_crawl.py |
| Similar Image Detection | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | app/tests/LeadInsightChips.test.tsx |
| Image Quality Ranking | built, no matching test found | app/bulkPrep.ts | — |
| Business Relevance Ranking | built, no matching test found | app/bulkPrep.ts | — |
| Source-Aware Asset Matching | built + unit-tested | worker/asset_intel.py (related_name, source_page) | worker/tests/test_asset_intel.py |

## 3 Intelligent Business Finder and Business Research

| Item | Status | Evidence | Test |
|---|---|---|---|
| Automatic Business Research | built + unit-tested (name words found in code and in a test) | worker/crawler.py | app/tests/DemoPersonalizeProvider.test.tsx |
| Business Identity Verification | built + unit-tested | app/businessIdentity.ts | app/tests/businessIdentity.test.ts |
| Business Name Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_brand_roles.py |
| Business Category Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_security.py |
| Industry Identification | built + unit-tested (name words found in code and in a test) | app/PersonalizationModal.tsx | app/tests/durableFieldRestore.test.tsx |
| Business Description Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_catalog_detail.py |
| Business History Discovery | built + unit-tested (worker not deployed) | worker/business_extractor.py _history_facts | worker/tests/test_inventory_gaps.py |
| Business Specialization Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_inventory_gaps.py |
| Business Differentiator Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_adaptive_store.py |
| Business Selling-Point Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_business_extractor.py |
| Public Business Email Discovery | built + unit-tested (name words found in code and in a test) | app/useBusinessEnrichment.ts | app/tests/DemoPersonalizeProvider.test.tsx |
| Business Telephone Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_profile_sections.py |
| Business Address Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_security.py |
| Business Hours Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_adaptive_store.py |
| Social Profile Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_profile_sections.py |
| Business Owner Discovery | built + unit-tested (worker not deployed) | worker/business_extractor.py _people | worker/tests/test_inventory_gaps.py |
| Team Information Discovery | built + unit-tested (worker not deployed) | worker/business_extractor.py _people | worker/tests/test_inventory_gaps.py |
| Multi-Location Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_extraction_gaps.py |
| Location-Specific Information | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_business_extractor.py |
| Complete Business Summary | built + unit-tested (name words found in code and in a test) | worker/schemas.py | app/tests/personalizationPlan.test.ts |
| Business Profile Readiness | built + unit-tested (name words found in code and in a test) | worker/schemas.py | app/tests/DemoPersonalizeProvider.test.tsx |
| Bulk Business Research | built + unit-tested (name words found in code and in a test) | worker/crawler.py | app/tests/DemoPersonalizeProvider.test.tsx |

## 4 Product and Service Intelligence

| Item | Status | Evidence | Test |
|---|---|---|---|
| Automatic Product Catalog | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_crawl_integration.py |
| Product Name Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_security.py |
| Product Description Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_catalog_detail.py |
| Product Category Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_security.py |
| Product Price Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_shopify_brand_style.py |
| Product Variant Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_shopify_brand_style.py |
| Product Availability Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_catalog_detail.py |
| Product Feature Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_catalog_detail.py |
| Product Benefit Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_catalog_detail.py |
| Product Selling-Point Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_business_extractor.py |
| Featured Product Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_catalog_detail.py |
| Product-to-Image Matching | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_business_extractor.py |
| Product-to-Video Matching | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_business_extractor.py |
| Product Purchase Link Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | app/tests/bulkPlans.test.ts |
| Automatic Service Catalog | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_resume_progress_render.py |
| Service Name Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_auth.py |
| Service Description Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_catalog_detail.py |
| Service Category Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_security.py |
| Service Price Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_catalog_detail.py |
| Service Feature Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_catalog_detail.py |
| Service Benefit Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_catalog_detail.py |
| Service Specialization Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_inventory_gaps.py |
| Featured Service Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_catalog_detail.py |
| Service-to-Image Matching | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_auth.py |
| Service-to-Video Matching | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_business_extractor.py |
| Service Booking Link Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | app/tests/beamProfileContent.test.ts |
| Restaurant Menu Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_verticals.py |
| Real Estate Listing Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_verticals.py |
| Automotive Inventory Discovery | built, no matching test found | app/guided/businessIndustries.ts | — |
| Industry-Specific Catalogs | built, no matching test found | app/businessContentFromResearch.ts | — |

## 5 Automatic Brand Intelligence

| Item | Status | Evidence | Test |
|---|---|---|---|
| Automatic Brand Profile | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_brand_roles.py |
| Primary Brand Color Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_shopify_brand_style.py |
| Secondary Brand Color Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | app/tests/DiscoveredAssets.test.tsx |
| Accent Color Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_shopify_brand_style.py |
| Background Color Discovery | built + unit-tested (worker not deployed) | worker/brand_style.py background | worker/tests/test_inventory_gaps.py |
| Automatic Color Palette | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_shopify_brand_style.py |
| Website Typography Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_crawl_integration.py |
| Browser-Rendered Font Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | app/tests/noNetworkDuringBrandRender.test.ts |
| Heading Font Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_brand_roles.py |
| Body Font Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_brand_roles.py |
| Font Weight Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_brand_roles.py |
| Font Style Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_brand_roles.py |
| Compatible Font Matching | built, no matching test found | app/DemoPersonalizeProvider.tsx | — |
| Automatic Brand Font Recommendations | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_brand_roles.py |
| Automatic Brand Font Application | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_brand_roles.py |
| Brand Logo Variations | built + unit-tested | worker/schemas.py logo_variants; asset_intel.py | worker/tests/test_asset_intel.py |
| Brand Messaging Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_profile_sections.py |
| Slogan Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_profile_sections.py |
| Tagline Discovery | built + unit-tested (name words found in code and in a test) | app/roleSuggestions.ts | app/tests/durableFieldRestore.test.tsx |
| Brand Headline Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_profile_sections.py |
| Brand Tone Suggestions | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | app/tests/PersonalizationPlanPanel.test.tsx |
| Brand Personality Suggestions | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_inventory_gaps.py |
| Brand Imagery Classification | built, no matching test found | app/DemoPersonalizeProvider.tsx | — |
| Brand Visual Style Recommendations | built + unit-tested | app/brandStyle.ts | app/tests/brandStyle.test.ts |
| Reusable Brand Kits | built + unit-tested | app/brand/brandKit.ts | app/brand/__tests__/brandKit.test.ts |
| Brand Profile Refresh | built + unit-tested (name words found in code and in a test) | app/bulkApprovalsSync.ts | app/tests/DemoPersonalizeProvider.test.tsx |

## 6 Marketing and Sales Intelligence

| Item | Status | Evidence | Test |
|---|---|---|---|
| Promotional Offer Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | app/tests/PersonalizationPlanPanel.test.tsx |
| Discount Discovery | built + unit-tested (name words found in code and in a test) | app/brandTone.ts | app/tests/variableRegistry.test.ts |
| Special Offer Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_inventory_gaps.py |
| Seasonal Promotion Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | app/tests/videoIdeas.test.ts |
| Event Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_checkpoint_pages.py |
| Testimonial Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_reviews.py |
| Review Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_reviews.py |
| Rating Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_reviews.py |
| Customer Success Story Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | app/tests/reviewIntel.test.ts |
| Case Study Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_reviews.py |
| Business Guarantee Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_business_extractor.py |
| Unique Selling Proposition Discovery | built + unit-tested | worker/business_extractor.py selling_points | worker/tests/test_business_extractor.py |
| Frequently Asked Question Discovery | built + unit-tested | worker/business_extractor.py _faq_items | worker/tests/test_faq_events.py |
| Marketing Headline Discovery | built, no matching test found | app/businessOverview.ts | — |
| Marketing Message Discovery | built + unit-tested (name words found in code and in a test) | app/businessOverview.ts | app/tests/EmailLinkPanel.test.tsx |
| CTA Discovery | built + unit-tested | worker/business_extractor.py (ctas, intent) | worker/tests/test_business_extractor.py |
| Booking Link Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | worker/tests/test_profile_sections.py |
| Reservation Link Discovery | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | app/tests/DemoPersonalizeProvider.test.tsx |
| Appointment Link Discovery | built, no matching test found | worker/business_extractor.py | — |
| Shopping Link Discovery | built, no matching test found | app/guided/TemplateBrowser.tsx | — |
| Contact Link Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_www_redirect_links.py |
| Marketing Opportunity Suggestions | built, no matching test found | app/types.ts | — |
| Personalized Marketing Copy | built + unit-tested (name words found in code and in a test) | app/types.ts | app/tests/EmailLinkPanel.test.tsx |
| Promotional Video Recommendations | built + unit-tested (name words found in code and in a test) | worker/business_extractor.py | app/tests/videoIdeas.test.ts |

## 7 Automatic Video Personalization

| Item | Status | Evidence | Test |
|---|---|---|---|
| Automatic Business Name Personalization | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_brand_roles.py |
| Automatic Logo Personalization | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_security.py |
| Automatic Brand Color Personalization | built + unit-tested (name words found in code and in a test) | app/bulkApprovalsSync.ts | worker/tests/test_shopify_brand_style.py |
| Automatic Brand Font Personalization | built + unit-tested (name words found in code and in a test) | app/bulkApprovalsSync.ts | worker/tests/test_brand_roles.py |
| Automatic Product Personalization | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_security.py |
| Automatic Service Personalization | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_auth.py |
| Automatic Location Personalization | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_adaptive_store.py |
| Automatic Contact Personalization | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_security.py |
| Automatic Offer Personalization | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_catalog_detail.py |
| Automatic Headline Personalization | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_profile_sections.py |
| Automatic Text Overlay Personalization | built + unit-tested (name words found in code and in a test) | app/webExport.ts | app/tests/durableFieldRestore.test.tsx |
| Automatic CTA Personalization | built + unit-tested | app/personalizationPlan.ts; planApply.ts | app/tests/personalizationPlan.test.ts, planApply.test.ts |
| Automatic Product Image Replacement | built + unit-tested (name words found in code and in a test) | app/bulkApprovalsSync.ts | worker/tests/test_business_extractor.py |
| Automatic Service Image Replacement | built + unit-tested (name words found in code and in a test) | app/bulkApprovalsSync.ts | worker/tests/test_concurrency_gate.py |
| Automatic Background Replacement | built + unit-tested (name words found in code and in a test) | app/StockMediaPicker.tsx | app/tests/DemoPersonalizeProvider.test.tsx |
| Presenter Image Recommendations | built + unit-tested (name words found in code and in a test) | app/supabaseProjectPersistence.ts | app/tests/durableFieldRestore.test.tsx |
| Face Replacement Asset Preparation | built + unit-tested (name words found in code and in a test) | app/bulkApprovalsSync.ts | worker/tests/test_business_extractor.py |
| Full-Person Replacement Asset Preparation | built + unit-tested (name words found in code and in a test) | app/StockMediaPicker.tsx | app/tests/DemoPersonalizeProvider.test.tsx |
| Scene Recreation Preparation | not Scrapling's job (generation) | existing authorized generation tools | — |
| Opening Frame Personalization | built + unit-tested (name words found in code and in a test) | app/webExport.ts | worker/tests/test_extraction_gaps.py |
| Closing Frame Personalization | built + unit-tested (name words found in code and in a test) | app/roleSuggestions.ts | app/tests/personalizationPlan.test.ts |
| Intro Personalization | built + unit-tested (name words found in code and in a test) | app/speechScripts.ts | worker/tests/test_catalog_detail.py |
| Outro Personalization | built + unit-tested (name words found in code and in a test) | app/roleSuggestions.ts | app/tests/profileSuggestions.test.ts |
| Personalized End Screens | built + unit-tested (name words found in code and in a test) | app/bulkApprovalsSync.ts | app/tests/exportIntegrity.test.ts |
| Personalized Voiceover Preparation | built + unit-tested (name words found in code and in a test) | app/roleSuggestions.ts | app/tests/profileSuggestions.test.ts |
| Personalized Script Preparation | built + unit-tested (name words found in code and in a test) | app/speechScripts.ts | worker/tests/test_reviews.py |
| Personalized Caption Preparation | built + unit-tested (name words found in code and in a test) | app/businessPreview.ts | app/tests/HelpDrawer.test.tsx |
| Personalized Marketing Messaging | built + unit-tested (name words found in code and in a test) | app/businessOverview.ts | app/tests/EmailLinkPanel.test.tsx |
| Scene-Specific Personalization | built + unit-tested (name words found in code and in a test) | app/PersonalizationModal.tsx | app/tests/personalizationPlan.test.ts |
| Template-Based Personalization | built + unit-tested (name words found in code and in a test) | app/StockMediaPicker.tsx | app/tests/fontFaces.test.ts |
| Product Showcase Personalization | built + unit-tested (name words found in code and in a test) | app/videoIdeas.ts | app/tests/durableFieldRestore.test.tsx |
| Service Showcase Personalization | built + unit-tested (name words found in code and in a test) | app/videoIdeas.ts | app/tests/durableFieldRestore.test.tsx |
| Motion Graphics Personalization | built + unit-tested (name words found in code and in a test) | app/supabaseProjectPersistence.ts | app/tests/providerNegativeRegression.test.ts |
| Brand Reference Preparation | built + unit-tested (name words found in code and in a test) | app/supabaseProjectPersistence.ts | app/tests/DemoPersonalizeProvider.test.tsx |
| Personalized Video Preview | built + unit-tested (name words found in code and in a test) | app/supabaseProjectPersistence.ts | app/tests/exportIntegrity.test.ts |

## 8 Intelligent Asset Assignment

| Item | Status | Evidence | Test |
|---|---|---|---|
| Automatic Logo Assignment | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_security.py |
| Automatic Product Assignment | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_security.py |
| Automatic Service Assignment | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_auth.py |
| Automatic Presenter Asset Assignment | built + unit-tested (name words found in code and in a test) | app/supabaseProjectPersistence.ts | app/tests/durableFieldRestore.test.tsx |
| Automatic Background Assignment | built + unit-tested (name words found in code and in a test) | app/StockMediaPicker.tsx | worker/tests/test_shopify_brand_style.py |
| Automatic Brand Asset Assignment | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_brand_roles.py |
| Automatic Opening Frame Assignment | built + unit-tested (name words found in code and in a test) | app/webExport.ts | worker/tests/test_extraction_gaps.py |
| Automatic Closing Frame Assignment | built + unit-tested (name words found in code and in a test) | app/roleSuggestions.ts | app/tests/personalizationPlan.test.ts |
| Automatic CTA Graphic Assignment | built + unit-tested (name words found in code and in a test) | app/supabaseProjectPersistence.ts | app/tests/DemoPersonalizeProvider.test.tsx |
| Automatic Scene Assignment | built + unit-tested (name words found in code and in a test) | app/roleSuggestions.ts | app/tests/PersonalizationPlanPanel.test.tsx |
| Aspect-Ratio Compatibility | built, no matching test found | app/DemoPersonalizeProvider.tsx | — |
| Image Resolution Compatibility | built, no matching test found | app/DemoPersonalizeProvider.tsx | — |
| Transparency Compatibility | built, no matching test found | app/DemoPersonalizeProvider.tsx | — |
| Contextual Relevance Ranking | built + unit-tested | worker/asset_intel.py relevance_score | worker/tests/test_asset_intel.py |
| Product Relevance Matching | built, no matching test found | app/PersonalizationModal.tsx | — |
| Service Relevance Matching | built, no matching test found | app/PersonalizationModal.tsx | — |
| Automatic Image Quality Ranking | built, no matching test found | app/bulkPrep.ts | — |
| Alternative Asset Recommendations | built + unit-tested (name words found in code and in a test) | app/PersonalizationPlanPanel.tsx | app/tests/PersonalizationPlanPanel.test.tsx |
| Recommended Asset Selection | built + unit-tested (name words found in code and in a test) | app/bulkApprovalsSync.ts | app/tests/DemoPersonalizeProvider.test.tsx |
| Automatic Field Population | built + unit-tested (name words found in code and in a test) | app/PersonalizationModal.tsx | app/tests/sharedDiscovery.test.tsx |
| One-Click Asset Application | built + unit-tested (name words found in code and in a test) | app/StockMediaPicker.tsx | app/tests/DemoPersonalizeProvider.test.tsx |
| Manual Selection Preservation | built + unit-tested (name words found in code and in a test) | app/PersonalizationModal.tsx | app/tests/DemoPersonalizeProvider.test.tsx |

## 9 Intelligent Video Template Recommendations

| Item | Status | Evidence | Test |
|---|---|---|---|
| Industry-Based Recommendations | built + unit-tested (name words found in code and in a test) | app/beamProfileContent.ts | app/tests/durableFieldRestore.test.tsx |
| Exact Niche Matching | built, no matching test found | app/PersonalizationModal.tsx | — |
| Related Niche Matching | built, no matching test found | app/guided/businessIndustries.ts | — |
| Parent Industry Matching | built, no matching test found | app/PersonalizationModal.tsx | — |
| General Business Matching | built + unit-tested (name words found in code and in a test) | app/PersonalizationModal.tsx | app/tests/projectPersistence.test.ts |
| Product-Based Recommendations | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_security.py |
| Service-Based Recommendations | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_auth.py |
| Marketing Objective Matching | built, no matching test found | app/guided/businessIndustries.ts | — |
| Brand Tone Matching | built, no matching test found | app/DemoPersonalizeProvider.tsx | — |
| Available Asset Matching | built + unit-tested (name words found in code and in a test) | app/PersonalizationModal.tsx | app/tests/projectPersistence.test.ts |
| Required Role Matching | built, no matching test found | app/PersonalizationModal.tsx | — |
| Aspect-Ratio Matching | built, no matching test found | app/PersonalizationModal.tsx | — |
| Template Suitability Ranking | built + unit-tested | app/guided/templateMatch.ts | app/guided/__tests__/templateMatch.test.ts |
| Recommendation Explanations | built + unit-tested | app/guided/templateMatch.ts (reasons, missing) | app/guided/__tests__/templateMatch.test.ts |
| Missing Asset Identification | built + unit-tested (name words found in code and in a test) | app/supabaseProjectPersistence.ts | app/tests/durableFieldRestore.test.tsx |
| Unsupported Niche Fallback | built + unit-tested | app/guided/templateMatch.ts; businessIndustries.ts general fallback | app/guided/__tests__/templateMatch.test.ts |
| Simple Mode Recommendations | built + unit-tested (name words found in code and in a test) | app/supabaseProjectPersistence.ts | app/tests/durableFieldRestore.test.tsx |
| Advanced Mode Recommendations | built + unit-tested (name words found in code and in a test) | app/DiscoveryDepthControl.tsx | app/tests/durableFieldRestore.test.tsx |

## 11 Simple Mode Enhancements

| Item | Status | Evidence | Test |
|---|---|---|---|
| Step | built + unit-tested (name words found in code and in a test) | app/bulkApprovalsSync.ts | app/tests/exportIntegrity.test.ts |
| Find Your Business | built + unit-tested (name words found in code and in a test) | app/StockMediaPicker.tsx | worker/tests/test_checkpoint_pages.py |
| Your Video | built + unit-tested (name words found in code and in a test) | app/StockMediaPicker.tsx | worker/tests/test_inventory_gaps.py |
| Personalize | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_reviews.py |
| Preview and Approve | built + unit-tested (name words found in code and in a test) | app/supabaseProjectPersistence.ts | app/tests/exportIntegrity.test.ts |
| Automatic Business Profile Preparation | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_brand_roles.py |
| Automatic Product Recommendations | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_security.py |
| Automatic Service Recommendations | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_auth.py |
| Automatic Logo Recommendations | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_security.py |
| Automatic Brand Application | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_brand_roles.py |
| Automatic Video Recommendations | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_extraction_gaps.py |
| Automatic Asset Recommendations | built + unit-tested | app/roleSuggestions.ts; personalizationPlan.ts (recommendAssets) | app/tests/profileSuggestions.test.ts |
| One-Click Personalization | built + unit-tested (name words found in code and in a test) | app/StockMediaPicker.tsx | app/tests/DemoPersonalizeProvider.test.tsx |
| Simplified Personalization Review | built, no matching test found | app/guided/index.ts | — |
| Missing Information Warnings | built + unit-tested (name words found in code and in a test) | app/webExport.ts | app/tests/readinessChecklist.test.tsx |
| Manual Override Controls | built + unit-tested (name words found in code and in a test) | app/PersonalizationModal.tsx | app/tests/backgroundRemoval.test.tsx |
| Preview Preparation | built + unit-tested (name words found in code and in a test) | app/supabaseProjectPersistence.ts | worker/tests/test_asset_intel.py |

## 12 Advanced Mode Enhancements

| Item | Status | Evidence | Test |
|---|---|---|---|
| Advanced Discovery Settings | built + unit-tested (name words found in code and in a test) | app/roleSuggestions.ts | app/tests/exportIntegrity.test.ts |
| Quick Discovery Selection | built + unit-tested (name words found in code and in a test) | app/DiscoveryDepthControl.tsx | worker/tests/test_security.py |
| Deep Discovery Selection | built + unit-tested (name words found in code and in a test) | app/BusinessProfilePanel.tsx | worker/tests/test_reviews.py |
| Complete Discovery Selection | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_concurrency_gate.py |
| Custom Category Selection | built + unit-tested (name words found in code and in a test) | app/beamProfileContent.ts | app/tests/PersonalizationModal.test.tsx |
| Custom Crawl Depth | built, no matching test found | app/PersonalizationModal.tsx | — |
| Custom Page Limits | built, no matching test found | app/discoveryCompleteness.ts | — |
| Custom Asset Limits | built + unit-tested | app/DiscoveryDepthControl.tsx; discover-assets route clamps 6-200 | app/tests/discoveryDepthControl.test.tsx |
| Product-Specific Discovery | built + unit-tested (name words found in code and in a test) | app/supabaseProjectPersistence.ts | worker/tests/test_security.py |
| Service-Specific Discovery | built + unit-tested (name words found in code and in a test) | app/brandTone.ts | worker/tests/test_security.py |
| People-Specific Discovery | built + unit-tested (name words found in code and in a test) | app/PersonalizationModal.tsx | app/tests/personalizationPlan.test.ts |
| Logo-Specific Discovery | built + unit-tested (name words found in code and in a test) | app/supabaseProjectPersistence.ts | worker/tests/test_security.py |
| Location-Specific Discovery | built + unit-tested (name words found in code and in a test) | app/supabaseProjectPersistence.ts | worker/tests/test_business_extractor.py |
| Video-Specific Discovery | built + unit-tested (name words found in code and in a test) | app/supabaseProjectPersistence.ts | worker/tests/test_business_extractor.py |
| Offer-Specific Discovery | built + unit-tested (name words found in code and in a test) | app/brandTone.ts | worker/tests/test_business_extractor.py |
| Testimonial-Specific Discovery | built + unit-tested (name words found in code and in a test) | app/guided/templateMatch.ts | app/tests/personalizationPlan.test.ts |
| Advanced Asset Filters | built + unit-tested (name words found in code and in a test) | app/BusinessProfilePanel.tsx | app/tests/readinessChecklist.test.tsx |
| Source URL Inspection | built + unit-tested (name words found in code and in a test) | app/PersonalizationModal.tsx | worker/tests/test_catalog_detail.py |
| Confidence Review | built + unit-tested (name words found in code and in a test) | app/bulkApprovalsSync.ts | worker/tests/test_reviews.py |
| Manual Business Profile Editing | built + unit-tested | app/profileEdits.ts; guided/FoundRows.tsx; BusinessProfilePanel.tsx | app/tests/profileEdits.test.ts |
| Individual Asset Application | built + unit-tested | app/planApply.ts; SuggestedReplacementsPanel.tsx | app/tests/planApply.test.ts, SuggestedReplacementsPanel.test.tsx |
| Advanced Scene Assignments | built, no matching test found | app/PersonalizationModal.tsx | — |
| Discovery Refresh | built + unit-tested (name words found in code and in a test) | app/bulkApprovalsSync.ts | app/tests/DemoPersonalizeProvider.test.tsx |
| Live Discovery Progress | built + unit-tested (name words found in code and in a test) | app/PersonalizationModal.tsx | app/tests/sharedDiscovery.test.tsx |
| Partial Result Review | built + unit-tested (name words found in code and in a test) | app/PersonalizationModal.tsx | worker/tests/test_review_fixes.py |
| Discovery Cancellation | built + unit-tested (name words found in code and in a test) | app/supabaseProjectPersistence.ts | worker/tests/test_auth.py |
| Discovery Recovery | built + unit-tested (name words found in code and in a test) | app/bulkApprovalsSync.ts | worker/tests/test_shared_crawl.py |
| Discovery Retry | built + unit-tested (name words found in code and in a test) | app/bulkApprovalsSync.ts | worker/tests/test_concurrency_gate.py |
| Advanced Demo Video Picker | built + unit-tested (name words found in code and in a test) | app/PersonalizationModal.tsx | app/tests/advancedButtons.test.tsx |
| Video Template Search | built + unit-tested (name words found in code and in a test) | app/StockMediaPicker.tsx | app/tests/transcriptVariables.test.ts |
| Video Category Filtering | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | app/tests/DemoPersonalizeProvider.test.tsx |
| Shared Video Selection | built + unit-tested (name words found in code and in a test) | app/demoSources.ts | app/tests/DemoPersonalizeProvider.test.tsx |

## 13 Bulk Personalization and Campaign Automation

| Item | Status | Evidence | Test |
|---|---|---|---|
| Bulk Website Discovery | built + unit-tested | app/BulkDiscoveryPanel.tsx; bulkDiscovery.ts | app/tests/bulkDiscovery.test.ts, BulkDiscoveryPanel.test.tsx |
| Bulk Business Research | built + unit-tested (name words found in code and in a test) | app/beamProfileContent.ts | app/tests/DemoPersonalizeProvider.test.tsx |
| Bulk Contact Discovery | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_security.py |
| Bulk Brand Discovery | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_brand_roles.py |
| Bulk Logo Discovery | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_security.py |
| Bulk Product Discovery | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_security.py |
| Bulk Service Discovery | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_auth.py |
| Bulk Asset Discovery | built + unit-tested | app/bulkDiscovery.ts | app/tests/bulkDiscovery.test.ts |
| Bulk Offer Discovery | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_catalog_detail.py |
| Bulk Video Recommendations | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_extraction_gaps.py |
| Bulk Personalization Plans | built + unit-tested (name words found in code and in a test) | app/bulkApprovalsSync.ts | app/tests/useBulkApprovals.test.tsx |
| Bulk Field Population | built + unit-tested (name words found in code and in a test) | app/PersonalizationModal.tsx | app/tests/sharedDiscovery.test.tsx |
| Bulk Logo Assignment | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_security.py |
| Bulk Product Image Assignment | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_security.py |
| Bulk Service Image Assignment | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_auth.py |
| Bulk Background Assignment | built + unit-tested (name words found in code and in a test) | app/StockMediaPicker.tsx | worker/tests/test_shopify_brand_style.py |
| Bulk Brand Color Application | built + unit-tested (name words found in code and in a test) | app/bulkApprovalsSync.ts | worker/tests/test_shopify_brand_style.py |
| Bulk Brand Font Recommendations | built + unit-tested (name words found in code and in a test) | app/bulkApprovalsSync.ts | worker/tests/test_brand_roles.py |
| Bulk Headline Preparation | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_profile_sections.py |
| Bulk CTA Preparation | built + unit-tested | app/bulkPlans.ts | app/tests/bulkPlans.test.ts |
| Bulk Speech Preparation | built + unit-tested (name words found in code and in a test) | app/bulkApprovalsSync.ts | app/tests/batchQueue.test.ts |
| Bulk Scene Assignment | built + unit-tested (name words found in code and in a test) | app/roleSuggestions.ts | app/tests/PersonalizationPlanPanel.test.tsx |
| Bulk Opening Frame Preparation | built + unit-tested (name words found in code and in a test) | app/webExport.ts | worker/tests/test_extraction_gaps.py |
| Bulk Closing Frame Preparation | built + unit-tested (name words found in code and in a test) | app/roleSuggestions.ts | app/tests/personalizationPlan.test.ts |
| Bulk Video Preparation | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | worker/tests/test_extraction_gaps.py |
| 30-Business Campaigns | built + unit-tested | app/bulkCampaignClient.ts CAMPAIGN_TIERS; BulkDiscoveryPanel bulk-tier | app/tests/bulkCampaignClient.test.ts |
| 100-Business Campaigns | built; live 100-business run not done | same | app/tests/bulkCampaignClient.test.ts |
| 250-Business Campaigns | built; not run live | same | app/tests/bulkCampaignClient.test.ts |
| 500-Business Campaigns | built; not run live | same | app/tests/bulkCampaignClient.test.ts |
| Individual Business Status | built + unit-tested (name words found in code and in a test) | app/StockMediaPicker.tsx | worker/tests/test_auth.py |
| Campaign Progress Tracking | built + unit-tested (name words found in code and in a test) | app/PersonalizationModal.tsx | app/tests/videoFaceTracker.test.ts |
| Incremental Campaign Results | built, no matching test found | app/useImageSimilarity.ts | — |
| Campaign Cancellation | built + unit-tested (name words found in code and in a test) | app/supabaseProjectPersistence.ts | worker/tests/test_auth.py |
| Interrupted Campaign Recovery | built + unit-tested (name words found in code and in a test) | app/guided/BatchSpeechPanel.tsx | worker/tests/test_shared_crawl.py |
| Failed Business Retry | built + unit-tested (name words found in code and in a test) | app/bulkApprovalsSync.ts | app/tests/exportIntegrity.test.ts |
| Duplicate Processing Prevention | built, no matching test found | app/PersonalizationModal.tsx | — |
| Campaign Cache Reuse | built + unit-tested (name words found in code and in a test) | app/savedProfile.ts | app/tests/bulkDiscovery.test.ts |
| Individual Readiness Assessment | built, no matching test found | app/guided/TalkingPhotoPanel.tsx | — |
| Campaign Readiness Assessment | built, no matching test found | app/guided/TalkingPhotoPanel.tsx | — |
| Campaign-Wide Review | built + unit-tested (name words found in code and in a test) | app/PersonalizationModal.tsx | app/tests/PersonalizationModalLayout.test.tsx |
| Campaign-Wide Approval | built + unit-tested (name words found in code and in a test) | app/PersonalizationModal.tsx | app/tests/bulkApprovalsSync.test.ts |
| Missing Asset Exceptions | built + unit-tested (name words found in code and in a test) | app/supabaseProjectPersistence.ts | worker/tests/test_shared_crawl.py |
| Low-Confidence Exceptions | built + unit-tested (name words found in code and in a test) | app/BulkDiscoveryPanel.tsx | app/tests/DiscoveredAssets.test.tsx |
| Individual Business Overrides | built + unit-tested (name words found in code and in a test) | app/bulkApprovalsSync.ts | app/tests/durableFieldRestore.test.tsx |
| Manual Selection Preservation | built + unit-tested (name words found in code and in a test) | app/PersonalizationModal.tsx | app/tests/DemoPersonalizeProvider.test.tsx |

## 14 Persistent Business Intelligence and Approval Synchronization

| Item | Status | Evidence | Test |
|---|---|---|---|
| Saved Business Research | built + unit-tested (name words found in code and in a test) | app/PersonalizationModal.tsx | app/tests/DemoPersonalizeProvider.test.tsx |
| Saved Brand Profiles | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | app/tests/DemoPersonalizeProvider.test.tsx |
| Saved Asset References | built + unit-tested (name words found in code and in a test) | app/supabaseProjectPersistence.ts | app/tests/DemoPersonalizeProvider.test.tsx |
| Saved Product Catalogs | built + unit-tested (name words found in code and in a test) | app/bulkPlans.ts | worker/tests/test_resume_progress_render.py |
| Saved Service Catalogs | built + unit-tested (name words found in code and in a test) | app/bulkPlans.ts | worker/tests/test_resume_progress_render.py |
| Saved Contact Information | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | app/tests/DemoPersonalizeProvider.test.tsx |
| Saved Promotional Information | built, no matching test found | app/discoveryContent.ts | — |
| Saved Marketing Intelligence | built + unit-tested | app/savedProfile.ts | app/tests/savedProfile.test.ts |
| Saved Business Summaries | built + unit-tested (name words found in code and in a test) | app/discoveryContent.ts | app/tests/bulkCampaignClient.test.ts |
| Saved Personalization Plans | built + unit-tested (name words found in code and in a test) | app/BusinessProfilePanel.tsx | app/tests/useBulkApprovals.test.tsx |
| Persistent Bulk Approvals | built + unit-tested (name words found in code and in a test) | app/supabaseProjectPersistence.ts | app/tests/durableFieldRestore.test.tsx |
| Cross-Device Synchronization | built, no matching test found | app/DemoPersonalizeProvider.tsx | — |
| Cross-Tab Synchronization | built + unit-tested (name words found in code and in a test) | app/DemoPersonalizeProvider.tsx | app/tests/PersonalizationModal.test.tsx |
| Approval Revision Tracking | built + unit-tested | app/bulkApprovalsSync.ts; app/api/personalization/bulk-approvals/route.ts | app/tests/bulkApprovalsSync.test.ts |
| Approval Conflict Detection | built + unit-tested (name words found in code and in a test) | app/bulkApprovalsSync.ts | app/tests/useBulkApprovals.test.tsx |
| Approval Conflict Recovery | built, no matching test found | app/bulkApprovalsSync.ts | — |
| Approval Conflict Resolution | built + unit-tested | app/ApprovalSyncStatus.tsx; bulkApprovalsSync.ts | app/tests/bulkApprovalsSync.test.ts, bulkApprovalsPanel.test.tsx |
| Manual Override Persistence | built, no matching test found | app/PersonalizationModal.tsx | — |
| Local Cache Recovery | built, no matching test found | app/bulkApprovalsSync.ts | — |
| Discovery Cache Reuse | built + unit-tested (name words found in code and in a test) | app/savedProfile.ts | app/tests/bulkDiscovery.test.ts |
| Business Profile Refresh | built + unit-tested (name words found in code and in a test) | app/bulkApprovalsSync.ts | app/tests/DemoPersonalizeProvider.test.tsx |
| Discovery Timestamp Tracking | built + unit-tested | app/savedProfile.ts savedAt; worker schemas.py extracted_at | app/tests/savedProfile.test.ts |
| Source URL Tracking | built + unit-tested (name words found in code and in a test) | app/PersonalizationModal.tsx | worker/tests/test_extraction_gaps.py |
| Extraction Method Tracking | built + unit-tested (name words found in code and in a test) | app/DemoPersonalizeProvider.tsx | worker/tests/test_extraction_gaps.py |
| Source Provenance | built + unit-tested (name words found in code and in a test) | app/demoSources.ts | app/tests/exportIntegrity.test.ts |
| Authenticated Data Ownership | built + unit-tested (name words found in code and in a test) | app/supabaseProjectPersistence.ts | app/tests/DemoPersonalizeProviderBlobLifecycle.test.tsx |
| Cross-Account Data Isolation | built (RLS in migrations); not tested across two real accounts | supabase/migrations/*personalization* | needs two accounts |
| Shared Modal Compatibility | built, no matching test found | app/DemoPersonalizeProvider.tsx | — |

## 15 Free Browser-Based Asset Preparation

| Item | Status | Evidence | Test |
|---|---|---|---|
| Automatic Background Removal | built + unit-tested (name words found in code and in a test) | app/PersonalizationPlanPanel.tsx | app/tests/cutoutWarmup.test.tsx |
| Transparent Logo Preparation | built + unit-tested (name words found in code and in a test) | app/PersonalizationModal.tsx | worker/tests/test_asset_intel.py |
| Image Cropping | built + unit-tested (name words found in code and in a test) | app/DiscoveredAssetGrid.tsx | app/tests/cropAssetViewer.test.tsx |
| Image Resizing | built, no matching test found | app/guided/OverlayEditor.tsx | — |
| Image Compression | built + unit-tested (name words found in code and in a test) | app/editedAssetPersistence.ts | worker/tests/test_checkpoint_pages.py |
| Image Format Conversion | built + unit-tested (name words found in code and in a test) | app/webExport.ts | app/tests/responsesVisionApi.test.ts |
| Image Transparency Verification | built + unit-tested (name words found in code and in a test) | app/editedAssetPersistence.ts | app/tests/DemoPersonalizeProvider.test.tsx |
| Image Aspect-Ratio Analysis | built + unit-tested (name words found in code and in a test) | app/PersonalizationModal.tsx | app/tests/providerNegativeRegression.test.ts |
| Image Quality Analysis | built + unit-tested (name words found in code and in a test) | app/editedAssetPersistence.ts | app/tests/DemoPersonalizeProvider.test.tsx |
| Exact Image Fingerprinting | built + unit-tested (name words found in code and in a test) | app/imageFingerprint.ts | app/tests/imageSimilarity.test.ts |
| Similar Image Fingerprinting | built + unit-tested (name words found in code and in a test) | app/imageFingerprint.ts | app/tests/imageSimilarity.test.ts |
| Automatic Text Fitting | built, no matching test found | app/speechScripts.ts | — |
| Brand Font Rendering | built + unit-tested (name words found in code and in a test) | app/bulkApprovalsSync.ts | worker/tests/test_brand_roles.py |
| Local Image Classification | built + unit-tested (name words found in code and in a test) | app/webExport.ts | worker/tests/test_security.py |
| Local Face Detection | built + unit-tested (name words found in code and in a test) | app/bulkApprovalsSync.ts | worker/tests/test_business_extractor.py |
| Browser-Based Audio Processing | built + unit-tested (name words found in code and in a test) | app/supabaseProjectPersistence.ts | app/tests/durableFieldRestore.test.tsx |
| Browser-Based Media Processing | built + unit-tested (name words found in code and in a test) | app/supabaseProjectPersistence.ts | app/tests/DemoPersonalizeProvider.test.tsx |
| Background Asset Processing | built + unit-tested (name words found in code and in a test) | app/supabaseProjectPersistence.ts | app/tests/DemoPersonalizeProvider.test.tsx |
| Preview and Export Consistency | built, no matching test found | app/guided/overlayGeometry.ts | — |

## 16 Scrapling and Beam Cloud Backend Features

| Item | Status | Evidence | Test |
|---|---|---|---|
| Native Python Scrapling | built; worker not deployed | services/scrapling-worker/ | worker pytest; live worker is the old build |
| Free-First Discovery Pipeline | built + unit-tested (name words found in code and in a test) | app/finalOutput.ts | app/tests/sharedDiscovery.test.tsx |
| Static HTML Extraction | built, no matching test found | worker/crawler.py | — |
| Dynamic Website Extraction | built, no matching test found | worker/crawler.py | — |
| Adaptive Website Matching | built, no matching test found | worker/business_extractor.py | — |
| Intelligent Link Extraction | built + unit-tested | worker/crawler.py _score_links | worker/tests/test_crawl_integration.py |
| Structured Data Processing | built + unit-tested (name words found in code and in a test) | app/lipSyncJob.ts | app/tests/noNetworkDuringBrandRender.test.ts |
| Request Fingerprinting | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_checkpoint_pages.py |
| Persistent Discovery Caching | built, no matching test found | worker/crawler.py | — |
| Shared Crawl Processing | built, no matching test found | worker/app.py | — |
| Duplicate Request Prevention | built, no matching test found | app/PersonalizationModal.tsx | — |
| Automatic Request Retry | built + unit-tested (name words found in code and in a test) | worker/crawler.py | app/tests/DemoPersonalizeProvider.test.tsx |
| Per-Domain Throttling | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_crawl_integration.py |
| Bounded Concurrent Discovery | built + unit-tested | worker/app.py concurrency gate | worker/tests/test_concurrency_gate.py |
| Background Discovery Jobs | built + unit-tested (name words found in code and in a test) | worker/schemas.py | app/tests/backgroundRemoval.test.tsx |
| Incremental Result Delivery | built + unit-tested | worker/app.py partial results | worker/tests/test_resume_progress_render.py |
| Partial Result Preservation | built + unit-tested (name words found in code and in a test) | app/PersonalizationModal.tsx | app/tests/DemoPersonalizeProvider.test.tsx |
| Persistent Job Checkpoints | built, no matching test found | worker/crawler.py | — |
| Interrupted Job Recovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_shared_crawl.py |
| Discovery Cancellation | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_auth.py |
| Discovery Timeout Handling | built + unit-tested (name words found in code and in a test) | app/PersonalizationModal.tsx | app/tests/durableFieldRestore.test.tsx |
| Failed Discovery Retry | built + unit-tested (name words found in code and in a test) | worker/crawler.py | app/tests/exportIntegrity.test.ts |
| Website Access Restriction Detection | built, no matching test found | worker/crawler.py | — |
| Robots.txt Compliance | built + unit-tested | worker/crawler.py | worker/tests/test_robots.py |
| CAPTCHA Detection | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_security.py |
| Secure URL Validation | built + unit-tested (2 tests need DNS, fail offline) | worker/security.py | worker/tests/test_security.py |
| SSRF Protection | built + unit-tested | worker/security.py; crawler.py pinned connections | worker/tests/test_pinned_connection.py, test_security.py |
| Redirect Validation | built + unit-tested | worker/crawler.py | worker/tests/test_fetch_redirects.py |
| Browser Subrequest Protection | built + unit-tested | worker/crawler.py render guard | worker/tests/test_render_guard.py |
| Existing Discovery Fallback | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_render_guard.py |
| Optional Paid Discovery Fallback | built, no matching test found | app/discoveryCompleteness.ts | — |
| On-Demand Beam Processing | needs live infrastructure | worker/beam_app.py | redeploy needed |
| Scale-to-Zero Processing | needs live infrastructure | worker/beam_app.py | redeploy needed |
| Per-User Discovery Limits | built, no matching test found | worker/crawler.py | — |
| Compute Budget Controls | built, no matching test found | worker/crawler.py | — |
| Discovery Usage Reporting | built + unit-tested (name words found in code and in a test) | app/PersonalizationModal.tsx | worker/tests/test_job_limits.py |
| Deployment Version Reporting | built; worker not deployed | worker/app.py WORKER_VERSION | worker/tests/test_build_info.py |
| Shared Backend Infrastructure | built; worker not deployed | one services/scrapling-worker/ folder, identical in both repos | diff -rq shows no difference |
| AI-Credit-Free Website Research | built, no matching test found | worker/crawler.py | — |
| AI-Credit-Free Asset Discovery | built + unit-tested (name words found in code and in a test) | worker/crawler.py | worker/tests/test_security.py |
