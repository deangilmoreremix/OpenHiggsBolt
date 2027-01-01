export async function mockOptimizePrompt(input: string): Promise<{ thinking: string; result: string }> {
  const text = input.trim()
  if (!text) return { thinking: '', result: '' }
  return {
    thinking: 'Sorting out subject, light and camera.',
    result: `${text}, cinematic lighting, clear subject, stable composition.`
  }
}
