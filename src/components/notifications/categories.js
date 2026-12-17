// Leaf module: imports nothing. NotificationCenter, NotificationSettings and NotificationPreferences all need these, and
// Settings/Preferences read CATEGORY_LABELS at module level. Defining them in NotificationCenter made a circular import
// (Center -> Settings -> Center) that crashed the server handler with "Cannot access before initialization".

export const CATEGORY_LABELS = {
  leads: 'Lead',
  hot_prospects: 'Hot prospect',
  video_engagement: 'Video',
  personalization: 'Personalization',
  video_production: 'Video',
  image_production: 'Image',
  audio: 'Audio',
  social: 'Publishing',
  email_outreach: 'Email',
  analytics: 'Analytics',
  workflows: 'Workflow',
  account: 'Account',
  system: 'Alert',
};

export const CATEGORY_TINT = {
  leads: 'border-[#22d3ee]/30 bg-[#22d3ee]/10 text-[#22d3ee]',
  hot_prospects: 'border-[#a855f7]/30 bg-[#a855f7]/10 text-[#a855f7]',
  video_engagement: 'border-[#22d3ee]/30 bg-[#22d3ee]/10 text-[#22d3ee]',
  personalization: 'border-[#a855f7]/30 bg-[#a855f7]/10 text-[#a855f7]',
  video_production: 'border-[#22d3ee]/30 bg-[#22d3ee]/10 text-[#22d3ee]',
  image_production: 'border-[#22d3ee]/30 bg-[#22d3ee]/10 text-[#22d3ee]',
  audio: 'border-[#22d3ee]/30 bg-[#22d3ee]/10 text-[#22d3ee]',
  social: 'border-[#a855f7]/30 bg-[#a855f7]/10 text-[#a855f7]',
  email_outreach: 'border-[#22d3ee]/30 bg-[#22d3ee]/10 text-[#22d3ee]',
  analytics: 'border-[#a855f7]/30 bg-[#a855f7]/10 text-[#a855f7]',
  workflows: 'border-[#22d3ee]/30 bg-[#22d3ee]/10 text-[#22d3ee]',
  account: 'border-[#a855f7]/30 bg-[#a855f7]/10 text-[#a855f7]',
  system: 'border-red-500/30 bg-red-500/10 text-red-300',
};
