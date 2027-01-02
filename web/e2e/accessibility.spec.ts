import AxeBuilder from '@axe-core/playwright';

import { everyScreen, sideways } from './support/screens';
import { test } from './support/seed';

/**
 * Every screen in light and dark (SC-008): the rules of WCAG 2.2 AA, and no sideways scrolling at
 * 320 px. One browser is enough: the rules read the page, not its drawing; each journey also has its
 * own check in the three.
 */
test.skip(({ browserName }) => browserName !== 'chromium');
test.setTimeout(120_000);

everyScreen(['light', 'dark'], async (page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const found = violations.flatMap((v) => v.nodes.map((n) => `${v.id} ${n.html.slice(0, 160)} ${n.any[0]?.message ?? ''}`));
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 320, height: size.height });
  found.push(...(await sideways(page)));
  await page.setViewportSize(size);
  return found;
});
