import React, { createContext, useCallback, useContext, useState } from "react";
import { makeMutable, SharedValue } from "react-native-reanimated";

export interface HeaderRect {
  x: number;
  y: number;
  width: number;
  height: number;
  hasLogo?: boolean;
}

interface LaunchSplashContextValue {
  splashActive: boolean;
  setSplashActive: (active: boolean) => void;
  headerTarget: HeaderRect | null;
  registerHeaderTarget: (rect: HeaderRect) => void;
  screenReveal: SharedValue<number>;
}

const defaultScreenReveal = makeMutable(1);

const LaunchSplashContext = createContext<LaunchSplashContextValue>({
  splashActive: false,
  setSplashActive: () => {},
  headerTarget: null,
  registerHeaderTarget: () => {},
  screenReveal: defaultScreenReveal,
});

export function LaunchSplashProvider({ children }: { children: React.ReactNode }) {
  const [splashActive, setSplashActiveState] = useState(true);
  const [headerTarget, setHeaderTarget] = useState<HeaderRect | null>(null);
  const [screenReveal] = useState(() => makeMutable(0));

  const setSplashActive = useCallback(
    (active: boolean) => {
      if (!active) {
        screenReveal.value = 1;
      }
      setSplashActiveState(active);
    },
    [screenReveal],
  );

  const registerHeaderTarget = useCallback((rect: HeaderRect) => {
    if (!Number.isFinite(rect.x) || !Number.isFinite(rect.y) || rect.width <= 0 || rect.height <= 0) {
      return;
    }
    setHeaderTarget((prev) => {
      if (
        prev &&
        Math.abs(prev.x - rect.x) < 1 &&
        Math.abs(prev.y - rect.y) < 1 &&
        Math.abs(prev.width - rect.width) < 1 &&
        Math.abs(prev.height - rect.height) < 1 &&
        prev.hasLogo === rect.hasLogo
      ) {
        return prev;
      }
      return rect;
    });
  }, []);

  return (
    <LaunchSplashContext.Provider
      value={{ splashActive, setSplashActive, headerTarget, registerHeaderTarget, screenReveal }}
    >
      {children}
    </LaunchSplashContext.Provider>
  );
}

export function useLaunchSplash() {
  return useContext(LaunchSplashContext);
}
