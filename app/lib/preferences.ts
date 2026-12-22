export type ThemeMode = "light" | "dark" | "system";
export type FontScale = "100%" | "112.5%" | "125%";

export type PrivacyPreferences = { supportChat: boolean };

export const defaultPrivacyPreferences: PrivacyPreferences = { supportChat: false };

export function readThemeMode(storage: Pick<Storage, "getItem">): ThemeMode {
  const value = storage.getItem("c21-theme");
  return value === "light" || value === "dark" ? value : "system";
}

export function readFontScale(storage: Pick<Storage, "getItem">): FontScale {
  const value = storage.getItem("c21-font-scale");
  return value === "112.5%" || value === "125%" ? value : "100%";
}

export function resolveTheme(mode: ThemeMode, prefersDark: boolean): "light" | "dark" {
  return mode === "system" ? (prefersDark ? "dark" : "light") : mode;
}

export function readPrivacyPreferences(storage: Pick<Storage, "getItem">): PrivacyPreferences {
  return parsePrivacyPreferences(storage.getItem("c21-privacy-preferences"));
}

export function parsePrivacyPreferences(raw: string | null): PrivacyPreferences {
  if (!raw) return defaultPrivacyPreferences;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value === "object" && value !== null && "supportChat" in value && typeof value.supportChat === "boolean") {
      return { supportChat: value.supportChat };
    }
  } catch {
    return defaultPrivacyPreferences;
  }
  return defaultPrivacyPreferences;
}

export function shouldLoadTawk(
  preferences: PrivacyPreferences,
  propertyId: string | undefined,
  widgetId: string | undefined,
  pathname: string,
): boolean {
  const validId = /^[A-Za-z0-9_-]+$/;
  return preferences.supportChat
    && Boolean(propertyId && validId.test(propertyId))
    && Boolean(widgetId && validId.test(widgetId))
    && !pathname.startsWith("/admin");
}
