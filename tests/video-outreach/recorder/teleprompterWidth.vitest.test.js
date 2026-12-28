import { describe, it, expect } from 'vitest';
import * as t from '@vo/lib/recorder/teleprompter.js';

describe('teleprompter width (VO-08, same as remix-new-editor)', () => {
  it('defaults to full width, keeps the old full-width box, and narrows to a centred column', () => {
    expect(t.teleprompterSettings({}).width).toBe('full');
    expect(t.teleprompterSettings({ width: 'sideways' }).width).toBe('full');
    expect(t.prompterBoxStyle('top')).toBe('inset:auto;top:0;left:0%;right:0%;height:42%;');
    expect(t.prompterBoxStyle('bottom', 'narrow')).toBe('inset:auto;top:58%;left:28%;right:28%;height:42%;');
    expect(t.prompterBoxStyle('middle', 'medium')).toBe('inset:auto;top:29%;left:15%;right:15%;height:42%;');
    expect(t.loadTeleprompter({ getItem: () => JSON.stringify({ script: 'x', on: true }) }).width).toBe('full'); // an older saved setting still loads
  });
});
