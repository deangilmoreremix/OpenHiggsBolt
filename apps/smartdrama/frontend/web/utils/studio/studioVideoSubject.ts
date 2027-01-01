import type { StudioVideoOperation } from '@/types/business-api'
import type { StudioComposerRef } from '@/types/studio'
import type { StudioVideoSubjectEdit, StudioVideoSubjectMark, StudioVideoSubjectMode, SubjectCandidate } from '@/types/studio-video-subject'

export const SUBJECT_MODES: Record<StudioVideoSubjectMode, { label: string; operation: StudioVideoOperation }> = {
  remove: { label: 'Remove subject', operation: 'SUBJECT_REMOVE' },
  modify: { label: 'Modify subject', operation: 'SUBJECT_MODIFY' },
  replace: { label: 'Replace subject', operation: 'SUBJECT_REPLACE' },
  matting: { label: 'Smart cutout', operation: 'SUBJECT_MATTING' }
}
export const SUBJECT_LIMIT = 4
export function selectedSubject(mark: StudioVideoSubjectMark): SubjectCandidate | undefined {
  return mark.candidates.find((candidate) => candidate.id === mark.candidateId)
}
export function subjectEditProblem(edit: StudioVideoSubjectEdit): string | null {
  if (!edit.marks.length || edit.marks.length > SUBJECT_LIMIT) return 'Confirm 1–4 subjects'
  if (![edit.range.startSeconds, edit.range.endSeconds, edit.range.durationSeconds].every(Number.isFinite)
    || edit.range.startSeconds < 0 || edit.range.endSeconds > edit.range.durationSeconds
    || edit.range.endSeconds <= edit.range.startSeconds) return 'Choose a valid segment'
  for (const mark of edit.marks) {
    if (!mark.confirmed || !selectedSubject(mark)) return 'Confirm all subject marks'
    if (!Number.isFinite(mark.frameSeconds) || mark.frameSeconds < edit.range.startSeconds || mark.frameSeconds > edit.range.endSeconds) return 'Segment must include all marked frames'
    if (edit.mode === 'modify' && !mark.instruction.trim()) return 'Enter changes for each subject'
    if (edit.mode === 'replace' && !mark.replacementUrl) return 'Choose replacement images for each subject'
  }
  return null
}
/** Shared by the preview and submission: displayed intent cannot drift from saved marks. */
export function subjectEditPrompt(edit: StudioVideoSubjectEdit): string {
  return `In ${edit.sourceTitle}, from ${edit.range.startSeconds.toFixed(2)} to ${edit.range.endSeconds.toFixed(2)} seconds: ` + edit.marks.map((mark, index) => {
    const name = selectedSubject(mark)?.label || 'subject'
    if (edit.mode === 'modify') return `change subject ${index + 1} (${name}) to: ${mark.instruction.trim()}`
    if (edit.mode === 'replace') return `replace subject ${index + 1} (${name}) with its reference image`
    return `${edit.mode === 'matting' ? 'keep and extract' : 'remove'} subject ${index + 1} (${name})`
  }).join('; ')
}
export function subjectEditRequestPrompt(edit: StudioVideoSubjectEdit, prompt: string): string {
  return (prompt.trim() || subjectEditPrompt(edit)).replace(`@${edit.sourceTitle}`, edit.sourceTitle)
}
export function subjectEditRefs(edit: StudioVideoSubjectEdit): StudioComposerRef[] {
  const refs: StudioComposerRef[] = [{ id: `subject-source-${edit.sourceNodeId}`, kind: 'node', nodeId: edit.sourceNodeId,
    title: edit.sourceTitle, mediaKind: 'video', previewUrl: edit.sourceVideoUrl }]
  edit.marks.forEach((mark, index) => {
    const candidate = selectedSubject(mark)
    if (candidate?.thumbnailUrl) refs.push({ id: `subject-${mark.id}`, kind: 'frame', title: `Subject ${index + 1} · ${candidate.label}`,
      previewUrl: candidate.thumbnailUrl, mediaKind: 'image' })
    if (mark.replacementUrl) refs.push({ id: `replacement-${mark.id}`, kind: 'asset', title: `Subject ${index + 1} replacement`,
      nodeId: mark.replacementNodeId, previewUrl: mark.replacementUrl, mediaKind: 'image' })
  })
  return refs
}
