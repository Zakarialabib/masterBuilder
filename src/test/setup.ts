import "@testing-library/jest-dom";
import { initI18n } from "@/lib/i18n";

// Make the default i18next instance available app-wide so any component using
// `useTranslation()` (CommandPalette, AppShell, Dashboard, …) resolves keys in
// tests without an explicit provider. English base locale mirrors UI strings.
initI18n();
