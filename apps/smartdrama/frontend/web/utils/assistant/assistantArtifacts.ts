import type { AssistantArtifactChunk, AssistantArtifactContent, AssistantArtifactDetail, AssistantArtifactMedia, AssistantArtifactSummary, AssistantSourceRevision, AssistantSourceContent, AssistantSourceManifest } from '~/types/assistant-artifact'
import { assistantSha256 } from './assistantSha256'

export function assistantArtifactTitle(artifact: AssistantArtifactSummary): string {
  return typeof artifact.metadata?.title === 'string' && artifact.metadata.title.trim() ? artifact.metadata.title : artifact.logicalArtifactId
}
const artifactLabels: Record<string, string> = {
  IMAGE: 'Image', VIDEO: 'Video', AUDIO: 'Audio', MUSIC: 'Music',
  OUTLINE: 'Outline', SCREENPLAY: 'Script', ADAPTATION_NOTES: 'Adaptation notes', REVIEW_REPORT: 'Review report', STORY_BIBLE: 'Creative setup', EPISODE_PLAN: 'Episode plan', SOURCE_INDEX: 'Source index',
  FINALIZED: 'Saved', DRAFT: 'Draft', REVIEWED: 'Reviewed', UNREVIEWED: 'Pending review', PENDING: 'Pending', APPROVED: 'Passed', REJECTED: 'Failed',
  PASS: 'Passed', PASS_WITH_NOTES: 'Passed (with notes)', FAIL: 'Failed', INFO: 'Suggestion', WARNING: 'Note', ERROR: 'Issue', BLOCKER: 'Blocker'
}
export function assistantArtifactLabel(value: string): string { return artifactLabels[value] || value }
export async function assistantTextHash(text: string): Promise<string> {
  return assistantSha256(new TextEncoder().encode(text))
}
/** 保留原始换行、空格及UTF16边界，重读片仅接受完全相同内容；不把缺片当全文。 */
export async function mergeAssistantArtifactContent(detail: AssistantArtifactDetail, previous: AssistantArtifactChunk[], page: AssistantArtifactContent) {
  if (page.artifactId !== detail.artifactId || page.contentHash !== detail.contentHash) throw new Error('Artifact version changed, reopen it')
  return mergeAssistantTextContent(detail, previous, page, detail.status === 'FINALIZED')
}

async function mergeAssistantTextContent(detail: { contentHash: string; chunkCount: number; charCount: number | null }, previous: AssistantArtifactChunk[], page: Pick<AssistantArtifactContent, 'chunks' | 'nextAfterChunkIndex' | 'complete'>, completeAllowed: boolean) {
  const chunks = [...previous]
  for (const chunk of page.chunks) {
    if (!Number.isSafeInteger(chunk.chunkIndex) || chunk.chunkIndex < 0 || typeof chunk.content !== 'string'
      || !Number.isSafeInteger(chunk.charStart) || !Number.isSafeInteger(chunk.charEnd)
      || chunk.charEnd - chunk.charStart !== chunk.content.length || chunk.charCount !== chunk.content.length) throw new Error('Invalid text chunk range')
    if (await assistantTextHash(chunk.content) !== chunk.contentHash) throw new Error('Text chunk check failed, reload')
    if (chunk.chunkIndex < chunks.length) {
      const old = chunks[chunk.chunkIndex]
      if (old.contentHash !== chunk.contentHash || old.charStart !== chunk.charStart || old.charEnd !== chunk.charEnd) throw new Error('Text chunks conflict')
      continue
    }
    if (chunk.chunkIndex !== chunks.length || chunk.charStart !== (chunks.at(-1)?.charEnd || 0)) throw new Error('Missing text chunks, reload')
    chunks.push(chunk)
  }
  const last = chunks.at(-1)?.chunkIndex ?? -1
  const nextAfterChunkIndex = page.nextAfterChunkIndex ?? -1
  if (!Number.isSafeInteger(nextAfterChunkIndex) || nextAfterChunkIndex !== last) throw new Error('Invalid text page cursor')
  if (page.complete) {
    if (!completeAllowed || chunks.length !== detail.chunkCount || (chunks.at(-1)?.charEnd || 0) !== detail.charCount
      || await assistantTextHash(chunks.map((chunk) => chunk.content).join('')) !== detail.contentHash) throw new Error('Full-text integrity check failed; not a complete version')
  }
  return { chunks, nextAfterChunkIndex, complete: page.complete }
}

export function isAssistantMediaArtifact(artifact: Pick<AssistantArtifactSummary, 'artifactType'>): boolean {
  return ['IMAGE', 'VIDEO', 'AUDIO', 'MUSIC'].includes(artifact.artifactType)
}

/** 不从 metadata/resourceRef 推导地址；播放前绑定权威产物与技术回执。 */
export function verifyAssistantArtifactMedia(detail: AssistantArtifactDetail, media: AssistantArtifactMedia): AssistantArtifactMedia {
  if (!isAssistantMediaArtifact(detail) || detail.status !== 'FINALIZED' || media.artifactId !== detail.artifactId
    || media.artifactType !== detail.artifactType || media.contentHash !== detail.contentHash
    || media.archiveStatus !== 'ARCHIVED' || media.contentHashKind !== 'MEDIA_ARCHIVE_RECEIPT_SHA256'
    || media.creativeQualityVerified !== false || !media.mediaTaskId) throw new Error('Media artifact and archive receipt mismatch, reload')
  let url: URL
  try { url = new URL(media.resourceUrl) } catch { throw new Error('Invalid media URL') }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error('Media URL not playable')
  return media
}

export function mergeAssistantSourceContent(source: AssistantSourceRevision, previous: AssistantArtifactChunk[], page: AssistantSourceContent) {
  if (page.sourceRevisionId !== source.sourceRevisionId || page.sourceKind !== source.sourceKind
    || page.sourceObjectId !== source.sourceObjectId || page.sourceRevision !== source.sourceRevision
    || page.contentHash !== source.contentHash || page.chunkCount !== source.chunkCount) throw new Error('Source version or origin changed, reopen')
  return mergeAssistantTextContent(source, previous, page, source.status === 'ACTIVE')
}

/** 绑定实际运行，拒绝矛盾的入库状态；身份均为 wire string，不能压成 JS number。 */
export function verifyAssistantSourceManifest(runId: string, value: AssistantSourceManifest): AssistantSourceManifest {
  const id = (item: unknown, zero = false) => typeof item === 'string' && (zero ? /^(0|[1-9][0-9]*)$/ : /^[1-9][0-9]*$/).test(item)
  if (!value || value.runId !== runId || !Number.isSafeInteger(value.runRevision) || value.runRevision < 0
    || !/^[0-9a-f]{64}$/.test(value.contextDigest) || typeof value.runStatus !== 'string'
    || !Array.isArray(value.allowedActions) || value.allowedActions.some((action) => typeof action !== 'string')
    || !Array.isArray(value.items)) throw new Error('Source reference doesn\'t match this run, refresh')
  for (const item of value.items) {
    if (!item || !['SCRIPT','DOCUMENT'].includes(item.kind) || item.access !== 'READ'
      || (item.kind === 'SCRIPT' ? !id(item.scriptId) || !id(item.projectId) || !id(item.episodeId,true) : !id(item.documentId) || !id(item.projectId,true) || item.selection !== null)
      || !id(item.version) || !/^[0-9a-f]{64}$/.test(item.contentHash)
      || (item.selection !== null && (typeof item.selection !== 'object' || Array.isArray(item.selection)))
      || !(item.snapshotStatus === 'ACTIVE' && item.nextAction === 'READ_SOURCE' && id(item.sourceRevisionId)
        || item.snapshotStatus === 'NOT_INGESTED' && item.nextAction === 'WAIT_FOR_AGENT_INGEST' && item.sourceRevisionId === null)) {
      throw new Error('Source version or ingest state invalid, reload')
    }
  }
  return value
}
