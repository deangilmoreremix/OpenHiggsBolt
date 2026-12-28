export function directorRecordingDimensions(value: string) {
  const match = /^(\d{3,4})x(\d{3,4})$/.exec(value)
  if (!match) throw new Error('Choose a valid recording resolution')
  const width = Number(match[1]), height = Number(match[2])
  if (width < 320 || height < 240 || width > 1920 || height > 1080 || width % 2 || height % 2)
    throw new Error('Resolution outside verified recording range')
  return { width, height }
}
