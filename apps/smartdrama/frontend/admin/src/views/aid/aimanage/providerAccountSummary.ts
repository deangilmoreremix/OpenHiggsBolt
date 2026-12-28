type RecordValue = Record<string, unknown>;
export const recordValue = (value: unknown): RecordValue =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as RecordValue : {};

export function accountNumber(value: unknown): number | undefined {
  if ((typeof value !== 'number' && typeof value !== 'string') || String(value).trim() === '') return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

const services: Record<string, string> = {
  text_to_music: 'Music from text', video_to_music: 'Music from video',
  video_to_video_music: 'Score video and output video', text_to_sfx: 'Sound effects from text',
  video_to_sfx: 'Sound effects from video', video_to_video_sfx: 'Video sound effects and output video',
  audio_ducking: 'Voice and background music mixing', video_to_sound: 'Video music and sound effects',
  video_to_video_sound: 'Full scoring and output video', video_analysis: 'Video analysis',
  dubbing: 'Video dubbing', proofread: 'Subtitle proofreading'
};

export function serviceTrialRows(details: unknown) {
  const source = recordValue(recordValue(details).services);
  const trials = recordValue(source.trial);
  const enabled = new Set(Array.isArray(source.available_services)
    ? source.available_services.filter((item): item is string => typeof item === 'string') : []);
  return Array.from(new Set([...enabled, ...Object.keys(trials)])).map((code) => {
    const trial = recordValue(trials[code]);
    return { code, label: services[code] || code, available: enabled.has(code),
      granted: accountNumber(trial.granted), used: accountNumber(trial.used), remaining: accountNumber(trial.remaining) };
  });
}

export function accountDate(value: unknown, seconds = false): string {
  if (typeof value !== 'number' && typeof value !== 'string') return 'Unknown';
  const date = new Date(seconds ? Number(value) * 1000 : value);
  return Number.isFinite(date.valueOf()) ? new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
  }).format(date) : 'Unknown';
}

export function accountDetailRows(details: unknown) {
  const root = recordValue(details), service = recordValue(root.services);
  const rows: { key: string; label: string; value: string | number }[] = [];
  const add = (key: string, label: string, value: unknown, suffix = '') => {
    const number = accountNumber(value);
    if (number != null) rows.push({ key, label, value: `${number.toLocaleString('en-US', { maximumFractionDigits: 8 })}${suffix}` });
  };
  add('recharge', 'Total topped up', root.total_recharge, ' CNY');
  add('spending', 'Total spend', root.total_spending, ' CNY');
  add('concurrency', 'Concurrency limit', root.concurrent_request_limit ?? service.concurrency_limit);
  add('rpm', 'Request limit per minute', service.rpm_limit);
  add('upload', 'Upload limit per file', service.max_upload_size_mb, ' MB');
  add('discount', 'Account billing coefficient', service.discount_factor, 'x');
  const tiers: Record<string, string> = { free: 'Free', starter: 'Starter', creator: 'Creator', pro: 'Pro', scale: 'Scale', business: 'Business', enterprise: 'Enterprise' };
  const statuses: Record<string, string> = { free: 'Free account', active: 'Active', canceled: 'Cancelled', past_due: 'Pending payment' };
  if (typeof root.tier === 'string') rows.push({ key: 'tier', label: 'Account plan', value: tiers[root.tier] || root.tier });
  if (typeof root.status === 'string') rows.push({ key: 'status', label: 'Account status', value: statuses[root.status] || root.status });
  if (root.next_character_count_reset_unix != null) rows.push({ key: 'reset', label: 'Next character quota reset', value: accountDate(root.next_character_count_reset_unix, true) });
  return rows;
}

export function accountUsage(details: unknown) {
  const usage = recordValue(recordValue(details).usage), summary = recordValue(usage.summary);
  return { summary, daily: (Array.isArray(usage.daily) ? usage.daily : []).map(recordValue) };
}
