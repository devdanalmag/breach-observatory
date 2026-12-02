import { useCallback, useEffect, useState } from 'react';

type ColorScheme = 'light' | 'dark';
const STORAGE_KEY = 'color-scheme';

function getSystemScheme(): ColorScheme {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getStoredOverride(): ColorScheme | null {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    return val === 'light' || val === 'dark' ? val : null;
  } catch {
    return null;
  }
}

function applyMetaScheme(override: ColorScheme | null): void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = override ?? 'light dark';
  }
}

export function useColorScheme(): {
  resolvedScheme: ColorScheme;
  hasOverride: boolean;
  toggleScheme: () => void;
} {
  const [override, setOverride] = useState<ColorScheme | null>(() => getStoredOverride());
  const [systemScheme, setSystemScheme] = useState<ColorScheme>(() => getSystemScheme());

  const resolvedScheme: ColorScheme = override ?? systemScheme;

  useEffect(() => {
    applyMetaScheme(override);
  }, [override]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onSystemChange = (e: MediaQueryListEvent) => {
      setSystemScheme(e.matches ? 'dark' : 'light');
    };
    mq.addEventListener('change', onSystemChange);

    // Cross-tab synchronization
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        const next = e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : null;
        setOverride(next);
        applyMetaScheme(next);
      }
    };
    window.addEventListener('storage', onStorage);

    return () => {
      mq.removeEventListener('change', onSystemChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  // Follows modern-web-guidance `dark-mode-toggle` two-state algorithm:
  // Target = opposite of currently rendered scheme; if target matches system, remove override.
  const toggleScheme = useCallback(() => {
    const currentSystem = getSystemScheme();
    const currentRendered: ColorScheme = getStoredOverride() ?? currentSystem;
    const target: ColorScheme = currentRendered === 'dark' ? 'light' : 'dark';

    if (target === currentSystem) {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore storage errors; still apply to meta
      }
      setOverride(null);
      applyMetaScheme(null);
    } else {
      try {
        localStorage.setItem(STORAGE_KEY, target);
      } catch {
        // Ignore storage errors; still apply to meta
      }
      setOverride(target);
      applyMetaScheme(target);
    }
  }, []);

  return {
    resolvedScheme,
    hasOverride: override !== null,
    toggleScheme,
  };
}
