export const LANGUAGE_OPTIONS = [
  { code: 'zh-CN', name: 'Chinese' },
  { code: 'en-US', name: 'English' },
  { code: 'ja-JP', name: 'Japanese' }
];

export const GENDER_OPTIONS = [
  { code: 'female', name: 'Female' },
  { code: 'male', name: 'Male' },
  { code: 'neutral', name: 'Neutral' }
];

export const AGE_RANGE_OPTIONS = [
  { code: 'child', name: 'Child' },
  { code: 'teen', name: 'Teen' },
  { code: 'young', name: 'Young adult' },
  { code: 'adult', name: 'Adult' },
  { code: 'middle', name: 'Middle-aged' },
  { code: 'elderly', name: 'Senior' }
];

export function resolveEnumLabel(
  kind: 'language' | 'gender' | 'ageRange',
  code?: string
): string {
  const source =
    kind === 'language' ? LANGUAGE_OPTIONS :
    kind === 'gender' ? GENDER_OPTIONS :
    AGE_RANGE_OPTIONS;
  const hit = source.find((x) => x.code === code);
  return hit ? hit.name : code || '-';
}

/**
 * 供应商情感编码 → 中文显示名（纯展示翻译，与后端 VoiceEmotionCapability 同表）。
 * 情感能力以供应商声明为唯一标准（模型 capabilityJson.emotions），系统无全局情感配置；
 * 未收录的编码原样展示，不阻断新供应商接入。
 */
export const EMOTION_LABELS: Record<string, string> = {
  happy: 'Happy', sad: 'Sad', angry: 'Angry', fearful: 'Fear', disgusted: 'Disgust',
  surprised: 'Surprised', calm: 'Neutral', fluent: 'Lively', whisper: 'Whisper',
  fear: 'Fear', hate: 'Disgust', excited: 'Excited', coldness: 'Indifferent', neutral: 'Neutral',
  depressed: 'Depressed', 'lovey-dovey': 'Coquettish', shy: 'Shy', comfort: 'Comforting',
  tension: 'Roaring/anxious', tender: 'Gentle', storytelling: 'Storytelling', radio: 'Emotional radio',
  magnetic: 'Magnetic', advertising: 'Advertising', 'vocal-fry': 'Vocal fry', ASMR: 'Whisper (ASMR)',
  news: 'News broadcast', entertainment: 'Entertainment gossip', dialect: 'Dialect',
  chat: 'Dialogue/chat', warm: 'Warm', affectionate: 'Affectionate', authoritative: 'Authoritative'
};

/** 情感编码翻译：未收录原样返回 */
export function resolveEmotionLabel(code?: string): string {
  if (!code) return '-';
  return EMOTION_LABELS[code] || code;
}

/** 从模型 capabilityJson（JSON 字符串）解析供应商声明的情感编码列表；缺失/异常返回空数组 */
export function parseModelEmotions(capabilityJson?: string | null): string[] {
  if (!capabilityJson) return [];
  try {
    const obj = JSON.parse(capabilityJson);
    if (Array.isArray(obj?.emotions)) {
      return obj.emotions.filter((x: any) => typeof x === 'string' && x.trim()).map((x: string) => x.trim());
    }
  } catch { /* 解析失败视为未声明 */ }
  return [];
}

export function isNeverOffline(t?: string | null): boolean {
  if (!t) return true;
  return String(t).startsWith('9999');
}

export function isAlreadyOffline(t?: string | null): boolean {
  if (!t || isNeverOffline(t)) return false;
  const ts = new Date(t).getTime();
  return !isNaN(ts) && ts <= Date.now();
}

export function isOfflineSoon(t?: string | null): boolean {
  if (!t || isNeverOffline(t)) return false;
  const ts = new Date(t).getTime();
  if (isNaN(ts) || ts <= Date.now()) return false;
  return ts - Date.now() <= 30 * 86400 * 1000;
}
