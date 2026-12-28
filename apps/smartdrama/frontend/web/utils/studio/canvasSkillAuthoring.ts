import type { CanvasSkillDraft } from '@/types/canvas-skill-api'

export const SKILL_CREATOR_CODE = 'skill_authoring_flow'
const packageFields = [
  'skillId',
  'baseVersionId',
  'skillMarkdown',
  'systemPrompt',
  'modelCode',
  'defaultModelCode',
  'selectableModelCodes',
  'modelConfigJson',
  'inputSchemaJson',
  'outputSchemaJson',
  'definitionJson',
  'maxOutputTokens',
  'contextWindowTokens',
  'safetyMarginTokens',
  'resources',
  'relations'
] as const

/** Copy the complete editable contract; keep model/definition JSON strings byte-for-byte. */
export function skillDraftPayload(
  draft: CanvasSkillDraft,
  includeRevision = true
): CanvasSkillDraft {
  const result = Object.fromEntries(
    packageFields.filter((key) => draft[key] !== undefined).map((key) => [key, draft[key]])
  )
  if (includeRevision && draft.draftId)
    Object.assign(result, {
      draftId: draft.draftId,
      draftDigest: draft.draftDigest
    })
  return result as unknown as CanvasSkillDraft
}

export function skillReferencePathValid(path: string): boolean {
  return (
    path.length <= 192 &&
    /^references\/[^\u0000-\u001f\u007f\\]+\.(md|txt)$/i.test(path) &&
    !path.split('/').some((part) => !part || part === '.' || part === '..')
  )
}

export function skillAuthoringPrompt(material = '') {
  return (
    (material
      ? 'Use the skill authoring assistant to import and refine an existing Skill with me. First confirm the materials, goal and methods to keep in chat, then organize the main file, system prompt and any needed reference files.'
      : 'Use the skill authoring assistant to create a Skill for SmartDrama with me. First ask whether I want to design it from scratch, distill it from this conversation or from the current canvas; once the method and source are confirmed, ask for the goal, inputs and expected output, then organize the main file, system prompt and any needed reference files.') +
    '\nRead only conversations, nodes and files that are currently accessible; if there is no valid canvas reference, ask me to choose first and do not guess the content.' +
    '\nAfter server validation passes, save it as my private draft for further editing; do not publish, activate or make it public automatically.' +
    (material ? '\nThe following files are authoring material only; check their methods and references first:\n' + material : '')
  )
}

/** Import materials, never create an identity or infer a complete package from one file. */
export async function readSkillAuthoringFiles(files: File[]) {
  if (!files.length || files.length > 67)
    throw new Error('Choose main file, system prompt and references, up to 66 files')
  const withPaths = files.map((file) => ({
    file,
    path: file.webkitRelativePath ? file.webkitRelativePath.replace(/^[^/]+\//, '') : file.name
  }))
  const sourceFiles = withPaths.filter(item => item.path !== 'aid-skill.json')
  if (!sourceFiles.length || sourceFiles.length > 66)
    throw new Error('Choose main file, system prompt and references, up to 66 files')
  const seen = new Set<string>()
  let total = 0
  for (const { file, path } of sourceFiles) {
    if (
      path !== 'SKILL.md' &&
      path !== 'system_prompt.md' &&
      !skillReferencePathValid(path) &&
      !(files.length === 1 && /^[^/\\]+\.md$/i.test(path))
    )
      throw new Error(`Unsupported package file: ${path}`)
    if (seen.has(path)) throw new Error(`Duplicate file: ${path}`)
    seen.add(path)
    total += file.size
    if (!file.size || file.size > 100 * 1024 || total > 512 * 1024)
      throw new Error('Files must be non-empty, up to 100 KiB each, 512 KiB total')
  }
  if (files.length > 1 && !seen.has('SKILL.md')) throw new Error('Folder must contain SKILL.md')
  const material = (
    await Promise.all(sourceFiles.map(async ({ file, path }) => `文件：${path}\n${await file.text()}`))
  ).join('\n\n')
  if (!material.trim() || material.length > 90000)
    throw new Error('Authoring material exceeds chat limit; reduce references or text')
  return material
}
