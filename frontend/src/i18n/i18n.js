import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";

// 🔹 Auto-import all JSON files under each language folder
const enModules = import.meta.glob("./jsonFile/en/**/*.json", { eager: true });
const bnModules = import.meta.glob("./jsonFile/bn/**/*.json", { eager: true });

// 🔹 Helper to flatten file imports into a single object
function flattenTranslations(modules) {
  const files = {};
  for (const path in modules) {
    const fileName = path.split("/").pop().replace(".json", "");
    files[fileName] = modules[path];
  }
  return files;
}

const enTranslations = flattenTranslations(enModules);
const bnTranslations = flattenTranslations(bnModules);

// 🔹 Optional base translation files
import en from "./en.json";
import bn from "./bn.json";

// 🔹 Combine all translations
const resources = {
  en: {
    translation: {
      ...en,
      ...enTranslations,
    },
  },
  bn: {
    translation: {
      ...bn,
      ...bnTranslations,
    },
  },
};

// 🔹 Initialize i18next
i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: "en",
    interpolation: { escapeValue: false },
  });

export default i18n;
