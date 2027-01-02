/**
 * Examples page: third-party micro-dramas, each under a licence that allows it to be shown here.
 * Nothing on the page calls a generation service. Add an item only after checking its licence.
 */
import content from './content.json'
import { STARTERS, type StarterGenre } from './starters'

/** Where the CC BY media live (scripts/upload-smartdrama-examples.mjs puts them there). */
const MEDIA_BASE = (
  process.env.NEXT_PUBLIC_EXAMPLES_MEDIA_URL ||
  'https://bzxohkrxcwodllketcpz.supabase.co/storage/v1/object/public/uploads/smartvideo/anonymous/copies/smartdrama-examples'
).replace(/\/+$/, '')

export type ExampleGenre = 'Animation' | 'Mystery' | 'Thriller'

export interface ExampleEpisode {
  title: string
  /** A hosted file, or a YouTube video id that is only ever embedded. */
  media: { type: 'file'; src: string } | { type: 'youtube'; id: string }
  poster: string
  /** Hosted files only: credit and licence travel with the text when it becomes a project. */
  template?: { title: string; script: string }
  documents?: { label: string; text: string }[]
}

export interface ExampleProject {
  id: string
  title: string
  genres: ExampleGenre[]
  summary: string
  creator: string
  sourceUrl: string
  sourceLabel: string
  licence: { name: string; url: string }
  credit: string
  changes: string
  /** Shown with the documents; MIT asks for the notice to travel with copies. */
  notice?: string
  episodeNoun: 'Scene' | 'Episode'
  /** Saved on a project made from this example (the server keeps at most 500 characters). */
  projectDescription: string
  episodes: ExampleEpisode[]
}

const BISCUIT_CREDIT = 'Biscuit / Studio Open clips by The Studio (thestudio.io), CC BY 4.0'
const BISCUIT_LICENCE = 'https://creativecommons.org/licenses/by/4.0/'
const BISCUIT_NOTE =
  'The script and prompts describe 10 scenes; the finished film has 6, so they are not its exact storyboard.'

const biscuitScenes = [
  ['1-lonely-stray', 'The lonely stray'],
  ['2-kind-stranger', 'A kind stranger'],
  ['3-transformation', 'Transformation'],
  ['4-first-rescue', 'First rescue'],
  ['5-big-rescue', 'Big rescue'],
  ['6-finale', 'Finale']
]

const biscuit: ExampleProject = {
  id: 'biscuit',
  title: 'Biscuit: From Stray Dog to Superhero',
  genres: ['Animation'],
  summary: 'A 60 second vertical 3D-style animation with English narration, with its six scene clips.',
  creator: 'The Studio (thestudio.io)',
  sourceUrl: 'https://github.com/dlaneycreative-design/studio-open',
  sourceLabel: 'studio-open on GitHub',
  licence: { name: 'CC BY 4.0', url: BISCUIT_LICENCE },
  credit: BISCUIT_CREDIT,
  changes: `Videos are unchanged. The poster was resized and the scene thumbnails are still frames taken from the clips. ${BISCUIT_NOTE}`,
  episodeNoun: 'Scene',
  projectDescription: `Template: ${BISCUIT_CREDIT}. ${BISCUIT_LICENCE} Script by The Studio, not generated with SmartDrama.`,
  episodes: [['', 'Full film'], ...biscuitScenes].map(([file, title]) => ({
    title,
    media: { type: 'file', src: `${MEDIA_BASE}/biscuit/${file ? `scene-${file}` : 'biscuit'}.mp4` },
    poster: `${MEDIA_BASE}/biscuit/${file ? `scene-${file}` : 'poster'}.jpg`,
    ...(file
      ? {}
      : {
          template: {
            title: 'Biscuit (template)',
            script: `${BISCUIT_CREDIT}\nLicence: ${BISCUIT_LICENCE}\n\n${content.biscuit.script}`
          },
          documents: [
            { label: 'Script', text: content.biscuit.script },
            { label: 'Prompts', text: content.biscuit.prompts },
            { label: 'Narration', text: content.biscuit.narration }
          ]
        })
  }))
}

const phoneEpisodes = [
  ['Bh6mAgm_QtI', 'Do Not Open The Door'],
  ['Y2-6ruKLOF8', 'The Bus With No Driver'],
  ['P7XBdPvjcJ8', 'Save Her Twice'],
  ['DLaWm1o32fY', 'The Price Of A Minute'],
  ['-NcfeG9QFpE', "Mara's Name"],
  ['AcZlC_kdeNs', 'The Street That Disappears'],
  ['L8ZU78CpKuc', 'The First Owner'],
  ['YWWyK7UIfWQ', 'Battery At One Percent'],
  ['qTONDPdGxa8', 'Tomorrow Calls Back'],
  ['shIX0gKaJDs', 'Delete My Number']
]

const phone: ExampleProject = {
  id: 'phone-from-tomorrow',
  title: 'The Phone That Receives Tomorrow',
  genres: ['Mystery', 'Thriller'],
  summary: 'A 10 episode vertical series: AI stills with motion and a narrator. Played from YouTube.',
  creator: 'Buchiexplores',
  sourceUrl: 'https://github.com/Buchiexplores/storyforge',
  sourceLabel: 'storyforge on GitHub',
  licence: { name: 'MIT (scripts and prompts)', url: 'https://github.com/Buchiexplores/storyforge/blob/main/LICENSE' },
  credit: 'Videos by Buchiexplores on YouTube. Scripts and visual prompts: Copyright (c) 2026 Storyforge contributors, MIT License.',
  changes: 'Videos are embedded from YouTube and are not copied or hosted here.',
  notice: content.mitLicense,
  episodeNoun: 'Episode',
  projectDescription:
    'Template script from "The Phone That Receives Tomorrow" by Buchiexplores (github.com/Buchiexplores/storyforge), Copyright (c) 2026 Storyforge contributors, MIT License. Not generated with SmartDrama.',
  episodes: phoneEpisodes.map(([id, title], index) => ({
    title,
    media: { type: 'youtube', id },
    poster: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    template: {
      title: title.replace(/^The /, ''), // the window allows 25 characters
      script: `${content.phone[index].script}\n\n---\nSource: https://github.com/Buchiexplores/storyforge\n\n${content.mitLicense}`
    },
    documents: [
      { label: 'Script', text: content.phone[index].script },
      { label: 'Visual prompts', text: content.phone[index].prompts }
    ]
  }))
}

export const EXAMPLE_PROJECTS: ExampleProject[] = [biscuit, phone]

export type GalleryGenre = ExampleGenre | StarterGenre

export interface GalleryTemplate {
  title: string
  script: string
  description: string
  /** 'series-script' makes a series and splits the script at its "Episode N" lines. */
  kind?: 'series-script'
}

export interface GalleryCard {
  id: string
  title: string
  genres: GalleryGenre[]
  author: string
  /** What View Prompt shows. */
  prompt: string
  /** What Create This Style makes. */
  template: GalleryTemplate
  /** Third-party cards only: the poster and the videos behind the card. */
  poster?: string
  example?: { project: ExampleProject; index: number }
}

const perScript: GalleryCard[] = EXAMPLE_PROJECTS.flatMap((project) =>
  project.episodes.flatMap(({ title, poster, template }, index) =>
    template
      ? [{
          id: `${project.id}-${index}`,
          title: title === 'Full film' ? project.title : title,
          genres: project.genres,
          author: `${project.creator} · ${project.licence.name}`,
          prompt: template.script,
          template: { ...template, description: project.projectDescription },
          poster,
          example: { project, index }
        }]
      : []
  )
)

/** All ten episodes as one series. Each episode keeps its source and the MIT notice. */
const series: GalleryCard = {
  id: `${phone.id}-series`,
  title: `${phone.title} (series)`,
  genres: phone.genres,
  author: `${phone.creator} · ${phone.licence.name}`,
  prompt: [
    phone.credit,
    ...phone.episodes.map((episode, i) =>
      `=== Episode ${i + 1}: ${episode.title} ===\n\n${content.phone[i].script}\n\n--- Visual prompts ---\n\n${content.phone[i].prompts}`),
    content.mitLicense
  ].join('\n\n'),
  template: {
    title: 'Phone Receives Tomorrow',
    // The heading lines are what the server's episode splitter reads.
    script: phone.episodes.map((episode, i) => `Episode ${i + 1}: ${episode.title}\n${episode.template!.script}`).join('\n\n'),
    description: phone.projectDescription,
    kind: 'series-script'
  },
  poster: phone.episodes[0].poster,
  example: { project: phone, index: 0 }
}

const starters: GalleryCard[] = STARTERS.map(({ title, genres, script }) => ({
  id: `starter-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
  title,
  genres,
  author: 'SmartDrama starter script · no example video',
  prompt: script,
  template: { title, script, description: 'SmartDrama starter script. It has no example video; nothing has been generated from it.' }
}))

/** The cards of the home page's Example Gallery: third-party work first, then our starter scripts. */
export const GALLERY_CARDS: GalleryCard[] = [...perScript, series, ...starters]
