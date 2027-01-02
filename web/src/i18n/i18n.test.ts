import { ErrorCode } from '@two-cents/shared/contracts';

import en from './en.json';
import fr from './fr.json';
import i18n, { browserLanguage } from './index';

const keys = (o: object, path = ''): string[] =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v as object, `${path}${k}.`) : [`${path}${k}`]));
const variables = (o: object): Record<string, string> =>
  Object.fromEntries(
    keys(o).map((k) => {
      const text = k.split('.').reduce<unknown>((v, part) => (v as Record<string, unknown>)[part], o) as string;
      return [k, [...new Set(text.match(/\{\{\w+/g) ?? [])].sort().join()];
    }),
  );

describe('translations (Principle VI)', () => {
  it('has the same keys and variables in both languages', () => {
    expect(keys(en).sort()).toEqual(keys(fr).sort());
    expect(variables(en)).toEqual(variables(fr));
  });

  it('has a message for every error the server can send', () => {
    for (const code of [...ErrorCode.options, 'NETWORK']) expect(fr.errors).toHaveProperty(code);
  });

  it('follows the browser language, French by default, and tells screen readers', async () => {
    expect(browserLanguage(['en-US', 'fr'])).toBe('en');
    expect(browserLanguage(['de-DE', 'fr-CA', 'en'])).toBe('fr');
    expect(browserLanguage(['de-DE'])).toBe('fr');
    await i18n.changeLanguage('en');
    expect(document.documentElement.lang).toBe('en');
    await i18n.changeLanguage('fr');
    expect(document.documentElement.lang).toBe('fr');
  });
});
