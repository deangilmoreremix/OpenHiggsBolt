import { describe, it, expect } from 'vitest';
import { sanitizeField } from '../recipes.js';

describe('sanitizeField', () => {
  it('is stable when run twice, even if the cut lands after a space', () => {
    const once = sanitizeField('a'.repeat(39) + ' b');
    expect(once).toBe('a'.repeat(39));
    expect(sanitizeField(once)).toBe(once);
  });
});
