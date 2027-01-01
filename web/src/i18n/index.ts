import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './en.json';
import fr from './fr.json';

export const SUPPORTED_LANGUAGES = ['fr', 'en'] as const;
export type AppLanguage = (typeof SUPPORTED_LANGUAGES)[number];

/** Browser language if supported, else French (constitution Principle VI). */
export function browserLanguage(languages: readonly string[] = navigator.languages): AppLanguage {
  for (const tag of languages) {
    const code = tag.slice(0, 2).toLowerCase();
    if (code === 'en' || code === 'fr') return code;
  }
  return 'fr';
}

const i18n = createInstance();

void i18n.use(initReactI18next).init({
  resources: { fr: { translation: fr }, en: { translation: en } },
  lng: browserLanguage(),
  fallbackLng: 'fr',
  interpolation: { escapeValue: false },
  returnNull: false,
  initAsync: false,
});

/** Screen readers pronounce the page with the voice of this language. */
const setDocumentLanguage = (language: string) => {
  document.documentElement.lang = language;
};
setDocumentLanguage(i18n.language);
i18n.on('languageChanged', setDocumentLanguage);

export default i18n;
