import type { DeviceInfo } from '@two-cents/shared/contracts';

import i18n from '@/i18n';

/** "Safari sur iPhone", so the sessions list can name devices (FR-022). Good enough, never used to decide anything. */
export function describeBrowser(userAgent: string, touchPoints = 0): { browser: string | null; system: string | null } {
  const first = (rules: readonly (readonly [RegExp, string])[]) => rules.find(([re]) => re.test(userAgent))?.[1] ?? null;
  return {
    browser: first([
      [/Edg(A|iOS)?\//, 'Edge'],
      [/OPR\//, 'Opera'],
      [/SamsungBrowser\//, 'Samsung Internet'],
      [/(Firefox|FxiOS)\//, 'Firefox'],
      [/(Chrome|CriOS)\//, 'Chrome'],
      [/Safari\//, 'Safari'],
    ]),
    system: first([
      [/iPhone/, 'iPhone'],
      // iPads present themselves as Macs, but no Mac has a touch screen.
      [touchPoints > 1 ? /iPad|Macintosh/ : /iPad/, 'iPad'],
      [/Android/, 'Android'],
      [/Macintosh/, 'Mac'],
      [/Windows/, 'Windows'],
      [/CrOS/, 'ChromeOS'],
      [/Linux/, 'Linux'],
    ]),
  };
}

export function currentDevice(): DeviceInfo {
  const { browser, system } = describeBrowser(navigator.userAgent, navigator.maxTouchPoints);
  const deviceName = i18n.t('web.device', { browser: browser ?? i18n.t('web.browser'), system: system ?? i18n.t('web.computer') });
  return { deviceName: deviceName.slice(0, 100), platform: 'web' };
}
