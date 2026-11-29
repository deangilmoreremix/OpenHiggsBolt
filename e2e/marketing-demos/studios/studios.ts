export type DemoStudio = {
  id: string;
  route: string;
  label: string;
  resultKind: 'image' | 'video';
  prompt: string;
  /** Selector for the prompt box; falls back to the first textarea. */
  promptSelector?: string;
  /** Accessible name of the generate button. */
  generateName?: RegExp;
  /** Files attached through hidden <input type=file>, in DOM order index. */
  uploads?: { inputIndex: number; sample: 'image' | 'video' | 'audio' }[];
};

export const PILOT_STUDIOS: DemoStudio[] = [
  {
    id: 'image',
    route: '/studio/image',
    label: 'Image Studio',
    resultKind: 'image',
    prompt: 'A glass perfume bottle on wet black stone, golden-hour rim light, product photography',
    generateName: /generate/i,
  },
  {
    id: 'lipsync',
    route: '/studio/lipsync',
    label: 'Lip Sync',
    resultKind: 'video',
    prompt: 'Welcome to our spring collection. Every piece is made to be lived in.',
    generateName: /sync lip/i,
    uploads: [
      { inputIndex: 0, sample: 'image' },
      { inputIndex: 1, sample: 'audio' },
    ],
  },
];
