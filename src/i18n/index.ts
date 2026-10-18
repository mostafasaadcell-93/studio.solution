import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import * as Updates from 'expo-updates';
import { createInstance } from 'i18next';
import { useCallback } from 'react';
import { initReactI18next, useTranslation } from 'react-i18next';
import { Alert, DevSettings, I18nManager, Platform } from 'react-native';

import ar from './ar.json';
import en from './en.json';

export type Language = 'en' | 'ar';
export const LANGUAGES: Language[] = ['en', 'ar'];
const STORAGE_KEY = 'ch.language';

function deviceLanguage(): Language {
  const code = getLocales()[0]?.languageCode;
  return code === 'ar' ? 'ar' : 'en';
}

const i18n = createInstance();

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, ar: { translation: ar } },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  returnNull: false,
});

function applyDirection(lang: Language) {
  const rtl = lang === 'ar';
  if (Platform.OS === 'web') {
    if (typeof document !== 'undefined') {
      document.documentElement.dir = rtl ? 'rtl' : 'ltr';
      document.documentElement.lang = lang;
    }
    return false;
  }
  I18nManager.allowRTL(true);
  if (I18nManager.isRTL !== rtl) {
    I18nManager.forceRTL(rtl);
    return true; // layout direction only changes after a reload
  }
  return false;
}

async function reloadApp() {
  if (Platform.OS === 'web') {
    window.location.reload();
    return;
  }
  if (__DEV__) {
    DevSettings.reload();
    return;
  }
  try {
    await Updates.reloadAsync();
  } catch {
    // Builds without EAS Update can't reload themselves: ask the user to reopen the app.
    Alert.alert(i18n.t('language.reopenTitle'), i18n.t('language.reopenBody'));
  }
}

/**
 * Loads the saved language (or the device language on first launch) and makes
 * sure the layout direction matches it. Call once before rendering the app.
 */
export async function initLanguage(): Promise<void> {
  let lang: Language = deviceLanguage();
  try {
    const saved = await AsyncStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'ar') lang = saved;
  } catch {
    // storage unavailable: fall back to device language
  }
  await i18n.changeLanguage(lang);
  const needsReload = applyDirection(lang);
  if (needsReload) await reloadApp();
}

export function useLanguage() {
  const { i18n: instance } = useTranslation();
  const language = (instance.language === 'ar' ? 'ar' : 'en') as Language;

  const setLanguage = useCallback(async (lang: Language) => {
    if (lang === language) return;
    try {
      await AsyncStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // ignore: language still changes for this session
    }
    await i18n.changeLanguage(lang);
    const needsReload = applyDirection(lang);
    if (needsReload) await reloadApp();
  }, [language]);

  return { language, isArabic: language === 'ar', isRTL: language === 'ar', setLanguage };
}

export default i18n;
