import { describe, expect, it } from 'vitest';
import { zoomFocuses } from '../lib/buildFilm';

describe('feature zooms look at different parts of the page', () => {
  it('three same-row headings (the connections.com capture: y 1227 ×3) still give three different spots', () => {
    const spots = zoomFocuses([1227, 1227, 1227], 1746, 3);
    expect(spots).toHaveLength(3);
    expect(new Set(spots).size).toBe(3);
    for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) expect(Math.abs(spots[i] - spots[j])).toBeGreaterThanOrEqual(15);
  });

  it('distinct sections are used first, top to bottom', () => {
    expect(zoomFocuses([2400, 900, 1700], 3600, 3)).toEqual([35, 68, 98]);
  });

  it('more zooms than sections, a short page, or none at all', () => {
    expect(new Set(zoomFocuses([800], 4000, 5)).size).toBe(5);
    expect(zoomFocuses([800], 1000, 2)).toEqual([0, 0]);
    expect(zoomFocuses([], 3000, 0)).toEqual([]);
    expect(new Set(zoomFocuses([], 3000, 12)).size).toBe(12);
  });
});
