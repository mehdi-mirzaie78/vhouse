import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type ColorMode = "light" | "dark";
export type ThemePreset =
  | "paper"
  | "cloud"
  | "ocean"
  | "sage"
  | "graphite"
  | "midnight"
  | "classic"
  | "oled";
export type AppearancePreference = ThemePreset | "system";

export const DEFAULT_LIGHT_PRESET: ThemePreset = "paper";
export const DEFAULT_DARK_PRESET: ThemePreset = "classic";

const APPEARANCE_KEY = "vhouse.admin.appearance.v1";
const PRESETS = new Set<ThemePreset>([
  "paper",
  "cloud",
  "ocean",
  "sage",
  "graphite",
  "midnight",
  "classic",
  "oled",
]);

function parsePreference(value: string | null): AppearancePreference | null {
  if (value === "system") return "system";
  return PRESETS.has(value as ThemePreset) ? (value as ThemePreset) : null;
}

function readPreference(): AppearancePreference {
  if (typeof window === "undefined") return DEFAULT_LIGHT_PRESET;
  return parsePreference(window.localStorage.getItem(APPEARANCE_KEY)) ?? DEFAULT_LIGHT_PRESET;
}

function systemMode(): ColorMode {
  return typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function resolveThemePreset(
  preference: AppearancePreference,
  deviceMode: ColorMode,
): ThemePreset {
  return preference === "system"
    ? deviceMode === "dark"
      ? DEFAULT_DARK_PRESET
      : DEFAULT_LIGHT_PRESET
    : preference;
}

export function getPresetColorMode(preset: ThemePreset): ColorMode {
  return ["graphite", "midnight", "classic", "oled"].includes(preset) ? "dark" : "light";
}

type AppearanceContextValue = {
  preference: AppearancePreference;
  resolvedTheme: ThemePreset;
  colorMode: ColorMode;
  setPreference: (preference: AppearancePreference) => void;
  toggleColorMode: () => void;
};

const AppearanceContext = createContext<AppearanceContextValue | null>(null);

export const AppearanceProvider = ({ children }: { children: ReactNode }) => {
  const [preference, setPreference] = useState<AppearancePreference>(readPreference);
  const [deviceMode, setDeviceMode] = useState<ColorMode>(systemMode);
  const resolvedTheme = resolveThemePreset(preference, deviceMode);
  const colorMode = getPresetColorMode(resolvedTheme);

  useEffect(() => {
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!media) return;
    const sync = () => setDeviceMode(media.matches ? "dark" : "light");
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useLayoutEffect(() => {
    window.localStorage.setItem(APPEARANCE_KEY, preference);
    document.documentElement.dataset.theme = colorMode;
    document.documentElement.dataset.palette = resolvedTheme;
    document.documentElement.style.colorScheme = colorMode;
  }, [colorMode, preference, resolvedTheme]);

  const value = useMemo<AppearanceContextValue>(
    () => ({
      preference,
      resolvedTheme,
      colorMode,
      setPreference,
      toggleColorMode: () =>
        setPreference(colorMode === "light" ? DEFAULT_DARK_PRESET : DEFAULT_LIGHT_PRESET),
    }),
    [colorMode, preference, resolvedTheme],
  );

  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
};

export const useAppearance = () => {
  const value = useContext(AppearanceContext);
  if (!value) throw new Error("useAppearance must be used inside AppearanceProvider");
  return value;
};
