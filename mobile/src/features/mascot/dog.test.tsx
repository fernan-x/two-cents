import { render, screen } from '@testing-library/react-native';
import { MASCOT_MOODS } from '@two-cents/shared/domain';
import { AccessibilityInfo, Animated } from 'react-native';

import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';

import { ART } from './art';
import { Dog } from './dog';

describe('The drawings (T031)', () => {
  it('have every mood in 5 coats, and words for each', () => {
    for (const mood of MASCOT_MOODS) {
      const coats = [0, 1, 2, 3, 4].map((l) => ART[mood].map((s) => s.xml.map((x) => (typeof x === 'string' ? x : x[l])).join('')).join(''));
      expect(new Set(coats).size).toBe(5);
      expect(coats.join('')).toContain('currentColor');
      expect(coats.join('')).not.toContain('display=');
      for (const texts of [fr, en]) expect(texts.mascot.mood[mood]).toContain('{{name}}');
    }
  });

  it('draws without moving when motion is reduced', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const parallel = jest.spyOn(Animated, 'parallel');
    for (const mood of MASCOT_MOODS) {
      await render(<Dog mood={mood} fluff={5} collar="blue" size={100} play={1} />);
      expect(screen.getByTestId(`dog-${mood}-5`, { includeHiddenElements: true })).toBeTruthy();
      await screen.unmount();
    }
    expect(parallel).not.toHaveBeenCalled();
  });
});
