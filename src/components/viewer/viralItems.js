// One shape for the viewer, whether the card was a feed record or a video prompt.
import { resolvePromptRecordImage, resolvePromptRecordVideo, resolveSeedanceVideo } from '../../libs/viralMediaResolver';

const isWeb = (u) => /^https?:\/\//i.test(String(u || ''));

export function fromPrompt(record) {
  const image = resolvePromptRecordImage(record);
  const video = record.mediaType === 'video' ? resolvePromptRecordVideo(record) : null;
  const type = video?.videoUrl ? 'video' : 'image';
  return {
    id: record.id,
    type,
    // What the post is, which decides the studios offered, even when only its poster can be shown.
    sourceType: record.mediaType === 'video' ? 'video' : 'image',
    url: type === 'video' ? video.videoUrl : image.imageUrl || '',
    fallbacks: type === 'image' ? image.candidates : [],
    poster: video?.posterUrl || '',
    title: record.title || 'Untitled',
    prompt: record.prompt || '',
    author: record.source?.author?.handle ? `@${record.source.author.handle}` : '',
    model: record.recommendedModel || '',
    tags: record.categories || [],
    sourceUrl: [record.source?.url, record.curation?.recordUrl].find(isWeb) || '',
    record,
  };
}

export function fromSeedance(record) {
  const video = resolveSeedanceVideo(record);
  return {
    id: record.slug,
    type: 'video',
    sourceType: 'video',
    url: video.videoUrl || record.outputUrl || '',
    fallbacks: [],
    poster: video.posterUrl || '',
    title: record.prompt || 'Video prompt',
    prompt: record.fullPrompt || record.prompt || '',
    author: '',
    model: 'Seedance',
    tags: [],
    sourceUrl: [record.detailHref].find(isWeb) || '',
    record,
  };
}
