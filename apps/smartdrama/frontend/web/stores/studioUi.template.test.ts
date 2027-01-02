import { describe, expect, it } from 'vitest'
import { STUDIO_TEMPLATES } from '@/config/studioMeta'
import { useStudioUiStore } from './studioUi'

describe('canvas templates', () => {
  it('gives every inserted 3D previz node a scene, which saving the canvas requires', () => {
    const template = STUDIO_TEMPLATES.find((item) => item.nodes.some((node) => node.kind === 'director'))!
    useStudioUiStore.setState({ studioMode: 'free', nodes: [], edges: [] })
    useStudioUiStore.getState().applyTemplate(template)
    const { nodes, directorScenes } = useStudioUiStore.getState()
    const previz = nodes.filter((node) => node.data.kind === 'director')
    expect(previz.length).toBeGreaterThan(0)
    for (const node of previz) {
      expect(node.data.directorSceneId).toBeTruthy()
      expect(directorScenes[node.data.directorSceneId!]?.id).toBe(node.data.directorSceneId)
    }
  })
})
