import { everyScreen, sideways } from './support/screens';
import { test } from './support/seed';

/** Every screen with the browser's own text size set to twice the usual (SC-008). */
test.skip(({ browserName }) => browserName !== 'chromium');
test.setTimeout(120_000);
test.use({ launchOptions: { args: ['--blink-settings=defaultFontSize=32'] } });

everyScreen(['light'], async (page) => {
  const found = await sideways(page);
  const squeezed = await page.evaluate(() => {
    const size = parseFloat(getComputedStyle(document.documentElement).fontSize);
    if (size !== 32) return [`the text is ${size} px, not 32`];
    const box = (e: Element) => e.getBoundingClientRect();
    // A word written one letter per line, or a form left with almost no height by what surrounds it.
    const letters = (e: Element) => [...e.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent!.trim()).join('').length;
    const texts = [...document.querySelectorAll('body *:not(.sr-only, script, style)')].filter((e) => {
      const em = parseFloat(getComputedStyle(e).fontSize);
      return letters(e) > 3 && box(e).width > 1 && box(e).width < 2.5 * em && box(e).height > 3 * em;
    });
    const forms = [...document.querySelectorAll('[role=dialog] .overflow-y-auto')].filter((e) => e.scrollHeight > e.clientHeight && e.clientHeight < 0.3 * window.innerHeight);
    return [...texts, ...forms].map((e) => `squeezed: ${e.outerHTML.slice(0, 140)}`);
  });
  return [...found, ...squeezed];
});
