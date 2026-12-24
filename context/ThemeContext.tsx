import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useColorScheme } from "react-native";

export type ThemePreference = "system" | "dark" | "light";

interface ThemeContextType {
  theme: "dark" | "light";
  themePreference: ThemePreference;
  themeLoaded: boolean;
  setThemePreference: (pref: ThemePreference) => Promise<void>;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: "dark",
  themePreference: "dark",
  themeLoaded: false,
  setThemePreference: async () => {},
  toggleTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [themePreference, setThemePreferenceState] = useState<ThemePreference>("dark");
  const [themeLoaded, setThemeLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem("lendlog_theme")
      .then((v) => {
        if (v === "system" || v === "light" || v === "dark") {
          setThemePreferenceState(v as ThemePreference);
        }
      })
      .finally(() => setThemeLoaded(true));
  }, []);

  const setThemePreference = useCallback(async (pref: ThemePreference) => {
    setThemePreferenceState(pref);
    await AsyncStorage.setItem("lendlog_theme", pref);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemePreferenceState((prev) => {
      const active = prev === "system" ? (systemScheme === "light" ? "light" : "dark") : prev;
      const next = active === "dark" ? "light" : "dark";
      AsyncStorage.setItem("lendlog_theme", next).catch(() => {});
      return next;
    });
  }, [systemScheme]);

  const activeTheme: "dark" | "light" =
    themePreference === "system"
      ? (systemScheme === "light" ? "light" : "dark")
      : themePreference;

  const value = useMemo(
    () => ({
      theme: activeTheme,
      themePreference,
      themeLoaded,
      setThemePreference,
      toggleTheme,
    }),
    [activeTheme, themePreference, themeLoaded, setThemePreference, toggleTheme],
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useThemeContext() {
  return useContext(ThemeContext);
}
