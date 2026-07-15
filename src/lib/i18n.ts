import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { en } from "./i18n/locales/en";
import { fr } from "./i18n/locales/fr";

export function initI18n() {
  if (i18n.isInitialized) return;
  i18n.use(initReactI18next).init({
    lng: "en",
    fallbackLng: "en",
    interpolation: { escapeValue: false },
    resources: {
      en: { translation: en },
      fr: { translation: fr },
    },
  });
}

export default i18n;
