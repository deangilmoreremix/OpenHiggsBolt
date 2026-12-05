export const HERO_ANIMATED_CREATION_TYPES = [
  'Personalized AI Content',
  'Personalized AI Videos',
  'Viral Video Campaigns',
  'Viral Image Campaigns',
  'Scroll-Stopping Ads',
  'Branded Social Content',
  'Local Business Commercials',
  'Product Marketing Content',
  'Complete AI Campaigns',
  'Personalized AI Images',
  'Personalized Marketing Campaigns',
  'Business Promotional Videos',
  'Branded Product Videos',
  'Personalized Service Campaigns',
  'Customer Acquisition Campaigns',
];

export const HERO_AUDIENCE_PHRASES = [
  'Creators',
  'Freelancers',
  'Agencies',
  'Social Media Managers',
  'Marketing Consultants',
  'AI Entrepreneurs',
  'Local Marketers',
  'Business Consultants',
  'Local Business Owners',
];

export const HERO_BUSINESS_TYPE_PHRASES = [
  'Local Businesses',
  'Service Businesses',
  'Restaurants',
  'Realtors',
  'Contractors',
  'Professional Services',
  'E-Commerce Brands',
  'Personal Brands',
  'Online Businesses',
  'Almost Any Business',
];

export const HERO_WORKFLOW_STEPS = [
  'Business Discovery',
  'Website Assets',
  'AI Image Editing',
  'Personalization',
  'GO AI Viral',
  '20+ Studios',
  'Social Publishing',
];

export const HERO_CREATION_PHRASE_INTERVAL_MS = 2800;
export const HERO_AUDIENCE_PHRASE_INTERVAL_MS = 2700;
export const HERO_BUSINESS_TYPE_PHRASE_INTERVAL_MS = 3400;
export const HERO_PHRASE_TRANSITION_MS = 400;

// ── Personalization research statistics (independently verified) ──────────
export const PERSONALIZATION_STATS = [
  {
    value: '71%',
    label: 'of consumers expect personalized interactions from businesses',
    source: 'McKinsey, Next in Personalization 2021 Report',
    sourceDate: 'November 2021',
    sourceUrl:
      'https://www.mckinsey.com/capabilities/growth-marketing-and-sales/our-insights/the-value-of-getting-personalization-right-or-wrong-is-multiplying',
  },
  {
    value: '76%',
    label: 'of consumers become frustrated when personalization is absent',
    source: 'McKinsey, Next in Personalization 2021 Report',
    sourceDate: 'November 2021',
    sourceUrl:
      'https://www.mckinsey.com/capabilities/growth-marketing-and-sales/our-insights/the-value-of-getting-personalization-right-or-wrong-is-multiplying',
  },
  {
    value: '10–15%',
    label: 'typical revenue lift associated with effective marketing personalization',
    source: 'McKinsey, "The value of getting personalization right—or wrong—is multiplying"',
    sourceDate: 'November 2021',
    sourceUrl:
      'https://www.mckinsey.com/capabilities/growth-marketing-and-sales/our-insights/the-value-of-getting-personalization-right-or-wrong-is-multiplying',
  },
  {
    value: '10–30%',
    label: 'potential improvement in marketing ROI through personalization',
    source: 'McKinsey, "What is personalization?"',
    sourceDate: 'May 2023',
    sourceUrl:
      'https://www.mckinsey.com/featured-insights/mckinsey-explainers/what-is-personalization',
  },
];

export const PERSONALIZATION_RESEARCH_DISCLOSURE =
  'Independent industry research on marketing personalization. Results vary by business and campaign.';

// ── Personalized AI video research (Marketing Science, 2025) ─────────────
export const PERSONALIZED_VIDEO_RESEARCH = {
  headline:
    'Personalized AI Videos Aren\'t Just More Relevant — Research Shows They Can Perform Better.',
  body:
    'A randomized field experiment involving more than 21,000 consumers found that AI-generated personalized video advertisements achieved higher click-through rates than both generic video advertisements and personalized image advertisements.',
  source: 'Marketing Science, 2025',
  sourceUrl:
    'https://pubsonline.informs.org/doi/abs/10.1287/mksc.2023.0494',
  sampleSize: '21,328 consumers',
  vsPersonalizedImage: '+9.4 percentage points (click-through rate)',
  vsGenericVideo: '+6.5 percentage points (click-through rate)',
  measurementUnit: 'percentage points',
  disclosure:
    'Independent academic research. Results reflect consumer-level personalization based on purchase history — not simply adding a business logo. Not SmartVideo GO customer results.',
};

// ── Business ROI illustrative examples (hypothetical) ────────────────────
export const BUSINESS_ROI_EXAMPLE = {
  type: 'Restaurant campaign',
  bookings: '100 additional table bookings',
  avgSpend: '$60 average table spend',
  grossSales: '$6,000 additional gross sales',
  disclosure:
    'Hypothetical illustrative scenario, not measured customer performance. Actual results vary.',
};

// ── Creator / agency revenue illustrative examples (hypothetical) ────────
export const CREATOR_REVENUE_EXAMPLES = [
  {
    videosPerMonth: 4,
    pricePerVideo: 500,
    monthlyRevenue: '$2,000',
    annualRevenue: '$24,000',
  },
  {
    videosPerMonth: 8,
    pricePerVideo: 500,
    monthlyRevenue: '$4,000',
    annualRevenue: '$48,000',
  },
];

export const CREATOR_REVENUE_DISCLOSURE =
  'Suggested service pricing examples and hypothetical gross revenue, before expenses, assuming continued client retention. Not a guarantee of earnings.';

// ── Credit-free personalization ──────────────────────────────────────────
export const CREDIT_FREE_FEATURES = {
  aiPowered: [
    'AI video generation',
    'AI image generation',
    'Generative image editing',
    'Full Body Recast',
    'Generative scene transformations',
    'Other supported AI-powered features',
  ],
  browserBased: [
    'Logo replacement',
    'Brand colors',
    'Business names',
    'Headlines and text overlays',
    'Product and service photos',
    'Promotional offers',
    'Contact details',
    'Animated designs',
    'Supported transitions',
    'Opening and closing scenes',
    'Layout personalization',
    'Branded end screens',
    'Supported local rendering',
  ],
};

export const CREDIT_FREE_DISCLOSURE =
  'Only browser-based operations performed locally without a paid model call are credit-free. Features requiring external model calls may use AI generation credits.';

// ── Creator revenue calculator defaults ──────────────────────────────────
export const CALCULATOR_DEFAULTS = {
  clients: 5,
  videosPerClient: 4,
  pricePerVideo: 500,
  monthlyDeliveryCostPerClient: 0,
};

export const CALCULATOR_DISCLOSURE =
  'Hypothetical revenue estimates. Actual earnings depend on client retention, pricing, delivery costs, and market conditions. Not a guarantee of income.';
