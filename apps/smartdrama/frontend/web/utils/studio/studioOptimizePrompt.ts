export async function mockOptimizePrompt(input: string): Promise<{ thinking: string; result: string }> {
  const text = input.trim()
  if (!text) return { thinking: '', result: '' }
  return {
    thinking: 'Sorting out subject, light and camera.',
    result: `${text}，电影感光线，主体清晰，构图稳定。`
  }
}
