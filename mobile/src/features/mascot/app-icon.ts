import type * as Icons from 'expo-alternate-app-icons';

/** The name given in app.config.ts. */
const SAMOYED = 'Samoyed';

/** Null in a build made before the package was added: loading it there would crash. */
function load(): typeof Icons | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const icons = require('expo-alternate-app-icons') as typeof Icons;
    return icons.supportsAlternateIcons ? icons : null;
  } catch {
    return null;
  }
}

/** The dog as this phone's app icon (FR-023); null where it cannot be changed. */
export function appIcon() {
  const icons = load();
  if (!icons) return null;
  return {
    isDog: () => icons.getAppIconName() === SAMOYED,
    setDog: (on: boolean) => icons.setAlternateAppIcon(on ? SAMOYED : null),
  };
}
