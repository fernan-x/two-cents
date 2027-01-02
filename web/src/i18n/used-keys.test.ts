import fr from './fr.json';

const sources = import.meta.glob<string>('/src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });

/** Type checking does not see a mistyped key: the page would show the key itself. */
it('every translation named in the code exists', () => {
  const exists = (key: string) => {
    const found = [key, `${key}_other`].some((k) => typeof k.split('.').reduce<unknown>((at, part) => (at as Record<string, unknown> | undefined)?.[part], fr) === 'string');
    return found;
  };
  const missing = Object.entries(sources)
    .filter(([file]) => !/\.test\.tsx?$|test-utils/.test(file))
    .flatMap(([file, code]) => [...code.matchAll(/\bt\(\s*'([^']+)'/g)].map((m) => m[1]).filter((key) => !exists(key)).map((key) => `${file}: ${key}`));
  expect(missing).toEqual([]);
});
