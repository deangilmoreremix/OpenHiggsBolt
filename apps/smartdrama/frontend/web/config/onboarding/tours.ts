import type { TourDefinition } from './types'

export const ONBOARDING_TOURS: TourDefinition[] = [
  // The workspace and the embedded stage own their rendering and readiness.
  { id: 'studio-free', version: 1, type: 'spotlight', trigger: { requiresLogin: true } },
  { id: 'studio-previz', version: 1, type: 'spotlight', trigger: { requiresLogin: true } },
  {
    id: 'page-case-detail',
    version: 1,
    type: 'spotlight',
    trigger: { route: /^\/case\//, priority: 2, requiresLogin: false },
    spotlightSteps: [
      {
        id: 'case-1',
        element: 'case-video-player',
        title: 'Watch the showcase',
        description: 'Preview the finished film in the player on the left.',
        side: 'right'
      },
      {
        id: 'case-2',
        element: 'case-info-panel',
        title: 'Showcase info',
        description: 'See synopsis, genre and creator notes on the right.',
        side: 'left'
      }
    ]
  },
  {
    id: 'create-first-step',
    version: 1,
    type: 'spotlight',
    trigger: { modalKey: 'create-first-step', priority: 0, requiresLogin: true },
    prerequisites: ['welcome-overview'],
    spotlightSteps: [
      {
        id: 'cfs-1',
        element: 'create-modal-title',
        title: 'Work title',
        description: 'Enter a project title to keep things organized.',
        side: 'bottom'
      },
      {
        id: 'cfs-2',
        element: 'create-modal-type',
        title: 'Work type',
        description: 'Choose film or series; it determines the workflow.',
        side: 'bottom'
      },
      {
        id: 'cfs-3',
        element: 'create-modal-confirm',
        title: 'Confirm creation',
        description: 'Click confirm to enter the workflow.',
        side: 'top',
        advanceOn: 'click-target'
      }
    ]
  },
  {
    id: 'create-global-setting',
    version: 1,
    type: 'spotlight',
    trigger: { route: /^\/create\/global-setting/, priority: 1, requiresLogin: true },
    prerequisites: ['welcome-overview'],
    spotlightSteps: [
      {
        id: 'cgs-1',
        element: 'create-step-bar',
        title: 'Creation steps',
        description: 'The step bar at the top shows overall progress.',
        side: 'bottom'
      },
      {
        id: 'cgs-2',
        element: 'global-setting-form',
        title: 'Project settings',
        description: 'Aspect ratio, style and model strategy affect the whole film.',
        side: 'top'
      },
      {
        id: 'cgs-3',
        element: 'btn-next-step',
        title: 'Next',
        description: 'Save settings and move on to scriptwriting.',
        side: 'bottom',
        advanceOn: 'click-target'
      }
    ]
  },
  {
    id: 'create-scene-character',
    version: 2,
    type: 'spotlight',
    trigger: { route: /^\/create\/scene-character/, priority: 1, requiresLogin: true },
    prerequisites: ['welcome-overview'],
    spotlightSteps: [
      {
        id: 'scp-1',
        element: 'scp-tabs',
        title: 'Characters/scenes/props',
        description: 'Switch between the three asset editors.',
        side: 'bottom'
      },
      {
        id: 'scp-2',
        element: 'extract-agent-start',
        title: 'Smart extraction',
        description: 'Extract characters, scenes and props from the script: click "Start extraction".',
        side: 'top'
      },
      {
        id: 'scp-3',
        element: 'scp-batch-ops',
        title: 'Batch actions',
        description: 'After extraction, generate and manage in bulk here.',
        side: 'bottom'
      },
      {
        id: 'scp-4',
        element: 'scp-batch-form-generate',
        title: 'Batch generate forms',
        description: 'Generate form descriptions for all assets in the current tab in one click.',
        side: 'left',
        waitTimeoutMs: 3000
      },
      {
        id: 'scp-5',
        element: 'scp-batch-image-generate',
        title: 'Batch generate images',
        description: 'Once forms are confirmed, batch generate scene/character/prop images.',
        side: 'left',
        waitTimeoutMs: 3000
      }
    ]
  },
  {
    id: 'create-storyboard-video',
    version: 4,
    type: 'spotlight',
    trigger: { route: /^\/create\/storyboard-video/, priority: 1, requiresLogin: true },
    prerequisites: ['welcome-overview'],
    spotlightSteps: [
      {
        id: 'sbv-1',
        element: 'video-panel-list',
        title: 'Storyboard video area',
        description: 'Generate or upload a video for each shot.',
        side: 'top'
      },
      {
        id: 'sbv-2',
        element: 'sbv-batch-video',
        title: 'Batch generate shot videos',
        description: 'Submit video generation tasks in bulk under "Batch actions".',
        side: 'left',
        waitTimeoutMs: 3000
      },
      {
        id: 'sbv-3',
        element: 'btn-next-step',
        title: 'Next',
        description: 'When videos are ready, move on to audio-video sync.',
        side: 'bottom',
        advanceOn: 'click-target'
      }
    ]
  },
  {
    id: 'create-dubbing',
    version: 2,
    type: 'spotlight',
    trigger: { route: /^\/create\/dubbing/, priority: 1, requiresLogin: true },
    prerequisites: ['welcome-overview'],
    spotlightSteps: [
      {
        id: 'dub-1',
        element: 'dubbing-track',
        title: 'Voice-over track',
        description: 'Set narration or dialogue for each shot.',
        side: 'top'
      },
      {
        id: 'dub-2',
        element: 'dub-batch-dubbing',
        title: 'Batch generate shot voice-over',
        description: 'Batch generate shot voice-over under "Batch actions".',
        side: 'left',
        waitTimeoutMs: 3000
      },
      {
        id: 'dub-3',
        element: 'btn-next-step',
        title: 'Next',
        description: 'Go to final preview and submit for review.',
        side: 'bottom',
        advanceOn: 'click-target'
      }
    ]
  },
  {
    id: 'create-preview',
    version: 1,
    type: 'spotlight',
    trigger: { route: /^\/create\/preview/, priority: 1, requiresLogin: true },
    prerequisites: ['welcome-overview'],
    spotlightSteps: [
      {
        id: 'prev-1',
        element: 'preview-player',
        title: 'Film preview',
        description: 'Play through to check pacing and visuals.',
        side: 'bottom'
      },
      {
        id: 'prev-2',
        element: 'preview-timeline',
        title: 'Timeline',
        description: 'Fine-tune shot order and duration.',
        side: 'top'
      },
      {
        id: 'prev-3',
        element: 'btn-export-video',
        title: 'Export/Publish',
        description: 'Export the full video (saved locally on success), export clips, or publish to the showcase.',
        side: 'bottom'
      }
    ]
  },
  {
    id: 'create-series-upload',
    version: 1,
    type: 'spotlight',
    trigger: {
      route: /^\/create\/series-script-upload/,
      priority: 2,
      requiresLogin: true,
      seriesOnly: true
    },
    prerequisites: ['welcome-overview'],
    spotlightSteps: [
      {
        id: 'ssu-1',
        element: 'series-upload-area',
        title: 'Upload script',
        description: 'Supports batch import of Word and other formats.',
        side: 'top'
      },
      {
        id: 'ssu-2',
        element: 'series-parse-result',
        title: 'Parse and open the episode list',
        description: 'Parsing splits episodes, extracts assets and opens the episode list to manage each one.',
        side: 'top',
        waitFor: '[data-onboarding="series-parse-result"]',
        waitTimeoutMs: 3000,
        advanceOn: 'click-target'
      }
    ]
  },
  {
    id: 'create-series-episode',
    version: 1,
    type: 'spotlight',
    trigger: {
      route: /^\/create\/series-episode-list/,
      priority: 2,
      requiresLogin: true,
      seriesOnly: true
    },
    prerequisites: ['welcome-overview'],
    spotlightSteps: [
      {
        id: 'sep-1',
        element: 'episode-list',
        title: 'Episode list',
        description: 'Each episode has its own workflow.',
        side: 'top'
      },
      {
        id: 'sep-2',
        element: 'episode-enter',
        title: 'Start an episode',
        description: 'Click "Generate episode" to start editing it.',
        side: 'left',
        advanceOn: 'click-target',
        waitFor: '[data-onboarding="episode-enter"]',
        waitTimeoutMs: 5000
      }
    ]
  }
]
