import { render, screen, waitFor } from '@testing-library/react';
import { MASCOT_MOODS } from '@two-cents/shared/domain';

import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';

import { ART } from './art';
import { Dog } from './dog';

describe('The drawings', () => {
  it('have every mood in 5 coats, and words for each', () => {
    for (const mood of MASCOT_MOODS) {
      const coats = [0, 1, 2, 3, 4].map((l) => ART[mood].map((s) => s.xml.map((x) => (typeof x === 'string' ? x : x[l])).join('')).join(''));
      expect(new Set(coats).size).toBe(5);
      expect(coats.join('')).toContain('currentColor');
      // Anything that could run is refused by the security policy, and has no place in a drawing.
      expect(coats.join('')).not.toMatch(/<script|\son\w+=|javascript:/i);
      for (const texts of [fr, en]) expect(texts.mascot.mood[mood]).toContain('{{name}}');
    }
  });

  it('draws, and moves only when asked to', async () => {
    const { rerender, container } = render(<Dog mood="smile" size={100} />);
    await waitFor(() => expect(container.querySelectorAll('svg').length).toBeGreaterThan(1));
    expect(screen.getByTestId('dog-smile-1')).toHaveAttribute('aria-hidden');
    expect(container.querySelector('.dog-moves')).toBeNull();
    rerender(<Dog mood="smile" size={100} play={1} />);
    expect(container.querySelector('.dog-moves')).not.toBeNull();
  });
});
