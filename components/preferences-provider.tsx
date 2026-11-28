"use client";

import { useEffect, useSyncExternalStore } from "react";
import {
  getPreferences,
  getServerPreferences,
  subscribePreferences,
  type Preferences,
} from "@/lib/preferences";

/** Применяет выбранную тему к <html> и следит за изменениями настроек. */
export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const prefs = usePreferences();

  useEffect(() => {
    document.documentElement.classList.toggle("light", prefs.theme === "light");
  }, [prefs.theme]);

  return children;
}

export function usePreferences(): Preferences {
  return useSyncExternalStore(subscribePreferences, getPreferences, getServerPreferences);
}
