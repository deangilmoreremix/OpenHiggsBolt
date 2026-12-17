// @vitest-environment jsdom
/**
 * Storyboards saved by the previous planner ('storyboard_context') become projects in the remix studio
 * ('storyboard_projects_v1'), once, without touching the old copy.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { LEGACY_KEY, MIGRATED_FLAG, PROJECTS_KEY, legacyToRecord, migrateLegacyStoryboards } from '../../apps/video-outreach/src/lib/storyboardLegacy.js'

const legacy = {
  projectId: 'a1', projectName: 'Harbor ad', brief: 'A 20 s ad for a ferry company', aspectRatio: '9:16', episodeDuration: 20,
  characters: [{ name: 'Mara', description: 'ferry captain' }, { name: 'Tom' }],
  shots: [
    { id: 's1', scene: 'Dawn over the harbor', duration: 4, frameUrl: 'https://cdn.example/f1.png', camera: { shotType: 'Wide Shot', movement: 'Pan' } },
    { id: 's2', scene: 'Mara waves', duration: 6 },
  ],
  projects: [
    { id: 'a1', projectName: 'Harbor ad' },
    { id: 'b2', projectName: 'Night market', brief: 'Street food teaser', shots: [{ scene: 'Steam rising', duration: 3 }], aspectRatio: '16:9' },
    { id: 'c3', projectName: 'Empty one' },
  ],
}
const projects = () => JSON.parse(localStorage.getItem(PROJECTS_KEY) || '{}')

beforeEach(() => localStorage.clear())

describe('legacy Storyboard projects', () => {
  it('imports the active project and the others, skipping empty ones', () => {
    localStorage.setItem(LEGACY_KEY, JSON.stringify(legacy))
    expect(migrateLegacyStoryboards(localStorage)).toBe(2)
    expect(Object.keys(projects()).sort()).toEqual(['Harbor ad', 'Night market'])
  })

  it('maps shots to frames and the brief, aspect ratio and characters to the brief', () => {
    localStorage.setItem(LEGACY_KEY, JSON.stringify(legacy))
    migrateLegacyStoryboards(localStorage)
    const p = projects()['Harbor ad']
    expect(p.frames).toHaveLength(2)
    expect(p.frames[0]).toMatchObject({ prompt: 'Dawn over the harbor', duration: 4, imageUrl: 'https://cdn.example/f1.png', cameraMovement: 'Pan', status: 'done' })
    expect(p.frames[1]).toMatchObject({ prompt: 'Mara waves', duration: 6, imageUrl: null, shot: 'Wide Shot', cameraMovement: 'Static', status: 'idle' })
    expect(p.selectedAr).toBe('9:16')
    expect(p.brief).toMatchObject({ premise: 'A 20 s ad for a ferry company', storyBible: 'Mara: ferry captain\nTom', duration: 20 })
  })

  it('runs once, and leaves the old copy in place', () => {
    localStorage.setItem(LEGACY_KEY, JSON.stringify(legacy))
    expect(migrateLegacyStoryboards(localStorage)).toBe(2)
    expect(localStorage.getItem(MIGRATED_FLAG)).toBe('1')
    expect(localStorage.getItem(LEGACY_KEY)).not.toBeNull()
    expect(migrateLegacyStoryboards(localStorage)).toBe(0)
  })

  it('never overwrites a project that already has the name', () => {
    localStorage.setItem(PROJECTS_KEY, JSON.stringify({ 'Harbor ad': { frames: [{ prompt: 'mine' }] } }))
    localStorage.setItem(LEGACY_KEY, JSON.stringify(legacy))
    migrateLegacyStoryboards(localStorage)
    expect(projects()['Harbor ad'].frames[0].prompt).toBe('mine')
    expect(projects()['Harbor ad (imported)'].frames).toHaveLength(2)
  })

  it('does nothing without legacy data or on corrupt data', () => {
    expect(migrateLegacyStoryboards(localStorage)).toBe(0)
    localStorage.setItem(LEGACY_KEY, '{not json')
    expect(migrateLegacyStoryboards(localStorage)).toBe(0)
    expect(localStorage.getItem(PROJECTS_KEY)).toBeNull()
  })

  it('skips a project with neither shots nor a brief', () => {
    expect(legacyToRecord({ projectName: 'x' })).toBeNull()
  })

  it('imports a project literally named __proto__ under a safe name', () => {
    localStorage.setItem(LEGACY_KEY, JSON.stringify({ projectId: 'p', projectName: '__proto__', brief: 'odd name', shots: [{ scene: 'x' }], projects: [] }))
    expect(migrateLegacyStoryboards(localStorage)).toBe(1)
    const stored = projects()
    expect(Object.keys(stored)).toEqual(['Imported storyboard __proto__'])
    expect(stored['Imported storyboard __proto__'].frames[0].prompt).toBe('x')
  })

  it('keeps old shot and episode lengths finite, positive and at most ten minutes', () => {
    const r = legacyToRecord({ brief: 'b', episodeDuration: 99999, shots: [{ scene: 'a', duration: -3 }, { scene: 'b', duration: Infinity }, { scene: 'c', duration: Number.NaN }, { scene: 'd', duration: 99999 }, { scene: 'e', duration: 2.5 }] })
    expect(r?.frames.map((f: { duration: number }) => f.duration)).toEqual([3, 3, 3, 600, 2.5])
    expect(r?.brief.duration).toBe(600)
    expect(legacyToRecord({ brief: 'b', episodeDuration: -5, shots: [] })?.brief.duration).toBeUndefined()
  })
})
