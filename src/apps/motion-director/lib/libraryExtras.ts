import type { MotionTemplate } from '@/data/motionRecipeCatalog';

/**
 * Library cards only Motion Director shows (the shared recipe catalogue also feeds other studios, so it is not
 * changed). Upstream's ClipCard demo is in the library, but not in the director's catalogue, as upstream's own
 * workbench keeps it out of the shot choice: it is a footage card, not a recipe.
 */
export const LIBRARY_EXTRAS: readonly MotionTemplate[] = [
  {
    id: 'ui-entrance/clipcard-looping',
    slug: 'clipcard-looping',
    componentName: 'ClipCardLooping',
    name: '视频卡片循环',
    nameEn: 'clipcard-looping',
    category: 'ui-entrance',
    categoryLabel: '界面登场与陈列',
    summary: '真实视频素材包进圆角卡片（ClipCard）：素材短于镜头时交叉淡化循环',
    summaryEn: 'Real footage wrapped in a rounded card (ClipCard) that loops with a crossfade when the clip is shorter than the shot, shown in three cases: looping with sound, looping after a trim, and a short shot inside a longer film.',
    durationInFrames: 120,
    durationSec: 4,
    sourceRepo: 'motion-studio',
    styleKey: 'clipcard-looping',
    assets: { logo: false, image: false, screenshot: false, product: false, text: false, cta: false },
  },
];

export const isLibraryExtra = (recipe: Pick<MotionTemplate, 'id'>): boolean => LIBRARY_EXTRAS.some((r) => r.id === recipe.id);
