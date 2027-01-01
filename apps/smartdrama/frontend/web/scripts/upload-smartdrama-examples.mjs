// Uploads the CC BY 4.0 Biscuit media (studio-open) shown on the Examples page to the existing public "uploads" bucket.
// The folder is one the bucket's policies let a client add to but never overwrite or delete.
// Usage: SUPABASE_URL=… SUPABASE_KEY=… node scripts/upload-smartdrama-examples.mjs <path to studio-open/biscuit>
// Needs ffmpeg (poster thumbnails). Files that already exist are left as they are.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const source = process.argv[2]
const { SUPABASE_URL: url, SUPABASE_KEY: key } = process.env
if (!source || !url || !key) {
  console.error('Set SUPABASE_URL and SUPABASE_KEY, and pass the studio-open/biscuit folder.')
  process.exit(1)
}

const FOLDER = 'uploads/smartvideo/anonymous/copies/smartdrama-examples/biscuit'
const SCENES = ['1-lonely-stray', '2-kind-stranger', '3-transformation', '4-first-rescue', '5-big-rescue', '6-finale']
const work = mkdtempSync(join(tmpdir(), 'examples-'))
const jpg = (name, input, args = []) => {
  const out = join(work, name)
  execFileSync('ffmpeg', ['-v', 'error', ...args, '-i', input, '-frames:v', '1', '-vf', 'scale=540:-2', '-q:v', '4', out])
  return [name, out]
}

const files = [
  ['biscuit.mp4', join(source, 'biscuit-from-stray-dog-to-superhero.mp4')],
  jpg('poster.jpg', join(source, 'poster.jpg')),
  ...SCENES.flatMap((scene) => {
    const clip = join(source, 'scenes', `scene-${scene}.mp4`)
    return [[`scene-${scene}.mp4`, clip], jpg(`scene-${scene}.jpg`, clip, ['-ss', '5'])]
  })
]

let failed = 0
for (const [name, path] of files) {
  const response = await fetch(`${url}/storage/v1/object/${FOLDER}/${name}`, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': name.endsWith('.mp4') ? 'video/mp4' : 'image/jpeg',
      'Cache-Control': 'max-age=31536000'
    },
    body: readFileSync(path)
  })
  const text = response.ok ? '' : await response.text()
  const exists = /already exists|Duplicate/i.test(text)
  if (!response.ok && !exists) failed += 1
  console.log(name, response.ok ? 'uploaded' : exists ? 'already there' : `failed ${response.status} ${text.slice(0, 200)}`)
}
rmSync(work, { recursive: true, force: true })
process.exit(failed ? 1 : 0)
