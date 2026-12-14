import type { I18nProvider } from "@refinedev/core";

export const i18nProvider: I18nProvider = {
  translate: (key: string, _options?: unknown, defaultMessage?: string) => defaultMessage ?? key,
  changeLocale: async () => undefined,
  getLocale: () => "fa",
};
