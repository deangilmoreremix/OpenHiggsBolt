'use client';

import { useEffect } from 'react'
import { Routes, Route } from 'react-router-dom'
import { StoryboardProvider, useStoryboard } from './StoryboardContext'
import { SocialPublishProvider } from '@/components/SocialPublishProvider'
import StoryboardPlanner from './pages/StoryboardPlanner'
import ShotEditor from './pages/ShotEditor'
import SceneAnalysis from './pages/SceneAnalysis'

function StoryboardPlannerWithTemplate({ templateData, renderPersonalizeAction }: { templateData?: { prompt?: string; [key: string]: any }; renderPersonalizeAction?: (options: unknown, context?: { placement?: 'toolbar' }) => React.ReactNode }) {
  const { brief, setBrief } = useStoryboard()

  useEffect(() => {
    if (!templateData?.prompt) return
    if (brief != null && brief !== '') return // don't overwrite existing brief
    setBrief(templateData.prompt)
  }, [templateData, brief, setBrief])

  return <StoryboardPlanner renderPersonalizeAction={renderPersonalizeAction} />
}

export default function StoryboardApp({ apiKey, templateData, renderPersonalizeAction }: { apiKey?: string; templateData?: { prompt?: string; [key: string]: any }; renderPersonalizeAction?: (options: unknown, context?: { placement?: 'toolbar' }) => React.ReactNode }) {
  // The shared storyboard API client reads the key from the global
  // window.__MUAPI_KEY__ / localStorage 'muapi_key' source. Sync the global
  // key passed down by StandaloneShell so shot generation is authenticated
  // without forcing the user to re-enter the key inside Storyboard.
  useEffect(() => {
    if (apiKey && typeof window !== 'undefined') {
      ;(window as any).__MUAPI_KEY__ = apiKey
    }
  }, [apiKey])

  return (
    <SocialPublishProvider apiKey={apiKey ?? null}>
      <StoryboardProvider>
        {/* Fill the shell's overflow-hidden content area; each page scrolls its own body. */}
        <div className="h-full flex flex-col overflow-hidden text-white">
          <Routes>
            <Route path="/" element={<StoryboardPlannerWithTemplate templateData={templateData} renderPersonalizeAction={renderPersonalizeAction} />} />
            <Route path="/shots/:sceneId" element={<ShotEditor />} />
            <Route path="/analysis/:sceneId" element={<SceneAnalysis />} />
            <Route path="*" element={<StoryboardPlannerWithTemplate templateData={templateData} renderPersonalizeAction={renderPersonalizeAction} />} />
          </Routes>
        </div>
      </StoryboardProvider>
    </SocialPublishProvider>
  )
}
