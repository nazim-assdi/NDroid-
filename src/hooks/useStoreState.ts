import { useCallback, useEffect, useMemo, useState } from 'react';
import { INITIAL_APPS } from '../data/apps';
import type {
  AppCategory,
  CustomAppInput,
  RouteEntry,
  StoreApp,
  StorePreferences,
} from '../types/store';
import { slugifyAppId } from '../utils/storeLogic';

const STORAGE_KEY = 'ndroid_state_v1';

interface PersistedState {
  installedIds: string[];
  installedVersions: Record<string, string>;
  queueIds: string[];
  bookmarkIds: string[];
  customApps: StoreApp[];
  preferences: StorePreferences;
}

const DEFAULT_PREFERENCES: StorePreferences = {
  theme: 'light',
  packageManager: 'winget',
  installScope: 'user',
  silentInstall: true,
  acceptAgreements: true,
  catalogView: 'grid',
  autoCheckUpdates: true,
};

const DEFAULT_STATE: PersistedState = {
  installedIds: ['7zip', 'powertoys'],
  installedVersions: {
    '7zip': '24.08',
    powertoys: '0.86.0',
  },
  queueIds: ['localsend', 'vscodium'],
  bookmarkIds: ['blender', 'keepassxc', 'obs-studio'],
  customApps: [],
  preferences: DEFAULT_PREFERENCES,
};

function loadState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      installedIds: Array.isArray(parsed.installedIds) ? parsed.installedIds : DEFAULT_STATE.installedIds,
      installedVersions:
        parsed.installedVersions && typeof parsed.installedVersions === 'object'
          ? parsed.installedVersions
          : DEFAULT_STATE.installedVersions,
      queueIds: Array.isArray(parsed.queueIds) ? parsed.queueIds : DEFAULT_STATE.queueIds,
      bookmarkIds: Array.isArray(parsed.bookmarkIds) ? parsed.bookmarkIds : DEFAULT_STATE.bookmarkIds,
      customApps: Array.isArray(parsed.customApps) ? parsed.customApps : [],
      preferences: {
        ...DEFAULT_PREFERENCES,
        ...(parsed.preferences ?? {}),
      },
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export function useStoreState() {
  const [state, setState] = useState<PersistedState>(() => loadState());
  const [history, setHistory] = useState<RouteEntry[]>([{ name: 'home' }]);
  const [historyIndex, setHistoryIndex] = useState(0);

  const currentRoute = history[historyIndex];

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage quota exceeded or unavailable
    }
  }, [state]);

  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      const useDark =
        state.preferences.theme === 'dark' ||
        (state.preferences.theme === 'system' && media.matches);
      root.classList.toggle('dark', useDark);
    };

    applyTheme();
    if (state.preferences.theme === 'system') {
      media.addEventListener('change', applyTheme);
      return () => media.removeEventListener('change', applyTheme);
    }
  }, [state.preferences.theme]);

  const allApps = useMemo<StoreApp[]>(() => {
    return [...state.customApps, ...INITIAL_APPS];
  }, [state.customApps]);

  const navigate = useCallback(
    (entry: RouteEntry) => {
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIndex + 1);
        const last = sliced[sliced.length - 1];
        if (
          last &&
          last.name === entry.name &&
          last.appId === entry.appId &&
          last.category === entry.category &&
          last.owner === entry.owner &&
          last.repo === entry.repo
        ) {
          return prev;
        }
        return [...sliced, entry];
      });
      setHistoryIndex((prev) => {
        const last = history[prev];
        if (
          last &&
          last.name === entry.name &&
          last.appId === entry.appId &&
          last.category === entry.category &&
          last.owner === entry.owner &&
          last.repo === entry.repo
        ) {
          return prev;
        }
        return prev + 1;
      });
    },
    [history, historyIndex]
  );

  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex < history.length - 1;

  const goBack = useCallback(() => {
    setHistoryIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const goForward = useCallback(() => {
    setHistoryIndex((prev) => Math.min(history.length - 1, prev + 1));
  }, [history.length]);

  const openApp = useCallback(
    (appId: string) => {
      navigate({ name: 'detail', appId });
    },
    [navigate]
  );

  const openCategory = useCallback(
    (category: AppCategory | 'All') => {
      navigate({ name: 'catalog', category });
    },
    [navigate]
  );

  const toggleInstalled = useCallback((appId: string, version?: string) => {
    setState((prev) => {
      const exists = prev.installedIds.includes(appId);
      const installedIds = exists
        ? prev.installedIds.filter((id) => id !== appId)
        : [appId, ...prev.installedIds];
      const installedVersions = { ...prev.installedVersions };
      if (exists) {
        delete installedVersions[appId];
      } else if (version) {
        installedVersions[appId] = version;
      }
      const queueIds = exists ? prev.queueIds : prev.queueIds.filter((id) => id !== appId);
      return { ...prev, installedIds, installedVersions, queueIds };
    });
  }, []);

  const markAppVersionInstalled = useCallback((appId: string, version: string) => {
    setState((prev) => ({
      ...prev,
      installedIds: prev.installedIds.includes(appId)
        ? prev.installedIds
        : [appId, ...prev.installedIds],
      installedVersions: {
        ...prev.installedVersions,
        [appId]: version,
      },
      queueIds: prev.queueIds.filter((id) => id !== appId),
    }));
  }, []);

  const toggleQueue = useCallback((appId: string) => {
    setState((prev) => {
      const exists = prev.queueIds.includes(appId);
      return {
        ...prev,
        queueIds: exists
          ? prev.queueIds.filter((id) => id !== appId)
          : [...prev.queueIds, appId],
      };
    });
  }, []);

  const addManyToQueue = useCallback((appIds: string[]) => {
    setState((prev) => {
      const merged = new Set(prev.queueIds);
      for (const id of appIds) merged.add(id);
      return { ...prev, queueIds: Array.from(merged) };
    });
  }, []);

  const clearQueue = useCallback(() => {
    setState((prev) => ({ ...prev, queueIds: [] }));
  }, []);

  const toggleBookmark = useCallback((appId: string) => {
    setState((prev) => {
      const exists = prev.bookmarkIds.includes(appId);
      return {
        ...prev,
        bookmarkIds: exists
          ? prev.bookmarkIds.filter((id) => id !== appId)
          : [appId, ...prev.bookmarkIds],
      };
    });
  }, []);

  const pinOnlineApp = useCallback((app: StoreApp) => {
    setState((prev) => {
      const exists = prev.customApps.some(
        (item) => item.repoUrl.toLowerCase() === app.repoUrl.toLowerCase()
      );
      if (exists) return prev;
      return {
        ...prev,
        customApps: [{ ...app, isCustom: true }, ...prev.customApps],
        bookmarkIds: prev.bookmarkIds.includes(app.id)
          ? prev.bookmarkIds
          : [app.id, ...prev.bookmarkIds],
      };
    });
  }, []);

  const pinManyOnlineApps = useCallback((apps: StoreApp[]): number => {
    let addedCount = 0;
    setState((prev) => {
      const existingUrls = new Set(
        [...prev.customApps, ...INITIAL_APPS].map((item) => item.repoUrl.toLowerCase())
      );
      const toAdd: StoreApp[] = [];
      for (const app of apps) {
        const key = app.repoUrl.toLowerCase();
        if (!existingUrls.has(key)) {
          existingUrls.add(key);
          toAdd.push({ ...app, isCustom: true });
        }
      }
      addedCount = toAdd.length;
      if (toAdd.length === 0) return prev;
      return {
        ...prev,
        customApps: [...toAdd, ...prev.customApps],
      };
    });
    return addedCount;
  }, []);

  const addCustomApp = useCallback((input: CustomAppInput): StoreApp => {
    const id = `${slugifyAppId(input.name)}-${Date.now().toString(36).slice(-4)}`;
    const today = new Date().toISOString().slice(0, 10);
    const newApp: StoreApp = {
      id,
      name: input.name.trim(),
      publisher: input.publisher.trim(),
      category: input.category,
      summary: input.summary.trim(),
      description: input.summary.trim(),
      version: input.version.trim(),
      updatedAt: today,
      sizeMB: Number(input.sizeMB),
      license: input.license,
      rating: 5.0,
      reviewsCount: 1,
      wingetId: input.wingetId.trim(),
      scoopPkg: input.scoopPkg?.trim() || undefined,
      chocoId: input.chocoId?.trim() || undefined,
      repoUrl: input.repoUrl.trim(),
      homepageUrl: input.repoUrl.trim(),
      architectures: input.portable ? ['x64', 'Portable'] : ['x64'],
      windowsMin: 'Windows 10 / 11',
      tags: ['custom', input.category.toLowerCase()],
      accentColor: '#0067C0',
      isCustom: true,
      highlights: [
        'Added locally to your N-Droid catalog',
        `Package ID: ${input.wingetId.trim()}`,
      ],
      privacyNotes: [
        { label: 'User submitted', detail: 'Verify upstream checksums and source before installing.', positive: true },
      ],
      releases: [
        {
          version: input.version.trim(),
          date: today,
          notes: ['Initial entry added to your local N-Droid catalog.'],
        },
      ],
    };

    setState((prev) => ({
      ...prev,
      customApps: [newApp, ...prev.customApps],
      bookmarkIds: [newApp.id, ...prev.bookmarkIds],
    }));

    return newApp;
  }, []);

  const removeCustomApp = useCallback((appId: string) => {
    setState((prev) => ({
      ...prev,
      customApps: prev.customApps.filter((a) => a.id !== appId),
      installedIds: prev.installedIds.filter((id) => id !== appId),
      queueIds: prev.queueIds.filter((id) => id !== appId),
      bookmarkIds: prev.bookmarkIds.filter((id) => id !== appId),
    }));
  }, []);

  const updatePreferences = useCallback((patch: Partial<StorePreferences>) => {
    setState((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        ...patch,
      },
    }));
  }, []);

  const resetAllData = useCallback(() => {
    setState(DEFAULT_STATE);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }, []);

  return {
    allApps,
    customApps: state.customApps,
    installedIds: state.installedIds,
    installedVersions: state.installedVersions,
    queueIds: state.queueIds,
    bookmarkIds: state.bookmarkIds,
    preferences: state.preferences,
    currentRoute,
    canGoBack,
    canGoForward,
    navigate,
    goBack,
    goForward,
    openApp,
    openCategory,
    toggleInstalled,
    markAppVersionInstalled,
    toggleQueue,
    addManyToQueue,
    clearQueue,
    toggleBookmark,
    pinOnlineApp,
    pinManyOnlineApps,
    addCustomApp,
    removeCustomApp,
    updatePreferences,
    resetAllData,
  };
}
