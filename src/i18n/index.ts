import { SUPPORTED_LANGUAGES, type LanguageCode, type TranslationDictionary } from '@/i18n/types';
import { en } from '@/i18n/translations/en';
import { hi } from '@/i18n/translations/hi';
import { bn } from '@/i18n/translations/bn';
import { ta } from '@/i18n/translations/ta';
import { pa } from '@/i18n/translations/pa';

export const TRANSLATIONS: Record<LanguageCode, TranslationDictionary> = {
  en,
  hi,
  bn,
  ta,
  pa,
};

export { SUPPORTED_LANGUAGES };
export type { LanguageCode, TranslationDictionary };

