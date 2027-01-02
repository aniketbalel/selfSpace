// Device-only SelfSpace App Logo & Android Launcher Icon switcher (never synced to cloud)
import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ImageSourcePropType } from 'react-native';
import { getNativeAppIcon, setNativeAppIcon } from './nativeBridge';

export const APP_ICON_STORAGE_KEY = 'selfspace_app_icon_v1';
export type AppIconId = 'emerald' | 'midnight' | 'ocean' | 'amber' | 'light';
export const DEFAULT_APP_ICON_ID: AppIconId = 'emerald';

export interface AppLogoPreset {
  id: AppIconId;
  label: string;
  desc: string;
  source: ImageSourcePropType;
  bg: string;
  accent: string;
}

export const APP_LOGO_PRESETS: AppLogoPreset[] = [
  {
    id: 'emerald',
    label: 'Emerald',
    desc: 'Classic green',
    source: require('../../assets/icons/ic_logo_emerald.png'),
    bg: '#059669',
    accent: '#10b981',
  },
  {
    id: 'midnight',
    label: 'Midnight',
    desc: 'Dark + neon',
    source: require('../../assets/icons/ic_logo_midnight.png'),
    bg: '#0e1511',
    accent: '#34d399',
  },
  {
    id: 'ocean',
    label: 'Ocean',
    desc: 'Sky blue',
    source: require('../../assets/icons/ic_logo_ocean.png'),
    bg: '#0284c7',
    accent: '#38bdf8',
  },
  {
    id: 'amber',
    label: 'Amber',
    desc: 'Dark + gold',
    source: require('../../assets/icons/ic_logo_amber.png'),
    bg: '#23170b',
    accent: '#f59e0b',
  },
  {
    id: 'light',
    label: 'Light',
    desc: 'Sage white',
    source: require('../../assets/icons/ic_logo_light.png'),
    bg: '#f0fdf4',
    accent: '#059669',
  },
];

const VALID_IDS = new Set<string>(APP_LOGO_PRESETS.map((p) => p.id));
let cachedIconId: AppIconId = DEFAULT_APP_ICON_ID;
let hydrated = false;
const listeners = new Set<(id: AppIconId) => void>();

export function normalizeAppIconId(id: string | null | undefined): AppIconId {
  return id && VALID_IDS.has(id) ? (id as AppIconId) : DEFAULT_APP_ICON_ID;
}

export function getAppLogoPreset(id: string | null | undefined): AppLogoPreset {
  const norm = normalizeAppIconId(id);
  return APP_LOGO_PRESETS.find((p) => p.id === norm) || APP_LOGO_PRESETS[0];
}

function notify(id: AppIconId) {
  cachedIconId = id;
  listeners.forEach((fn) => {
    try {
      fn(id);
    } catch {
      // ignore
    }
  });
}

export async function getStoredAppIcon(): Promise<AppIconId> {
  if (hydrated) return cachedIconId;
  try {
    const saved = await AsyncStorage.getItem(APP_ICON_STORAGE_KEY);
    if (saved && VALID_IDS.has(saved)) {
      cachedIconId = saved as AppIconId;
      hydrated = true;
      return cachedIconId;
    }
    const nativeId = await getNativeAppIcon();
    if (nativeId && VALID_IDS.has(nativeId)) {
      cachedIconId = nativeId as AppIconId;
    }
  } catch {
    // ignore storage errors
  }
  hydrated = true;
  return cachedIconId;
}

export interface SetAppIconResult {
  id: AppIconId;
  nativeApplied: boolean;
  nativeReason?: string;
}

export async function setStoredAppIcon(id: AppIconId): Promise<SetAppIconResult> {
  const norm = normalizeAppIconId(id);
  hydrated = true;
  notify(norm);
  try {
    await AsyncStorage.setItem(APP_ICON_STORAGE_KEY, norm);
  } catch {
    // ignore
  }
  const nativeRes = await setNativeAppIcon(norm);
  return {
    id: norm,
    nativeApplied: nativeRes.ok,
    nativeReason: nativeRes.reason,
  };
}

export function useAppIcon(): [AppIconId, (id: AppIconId) => Promise<SetAppIconResult>] {
  const [iconId, setIconId] = useState<AppIconId>(cachedIconId);

  useEffect(() => {
    let active = true;
    const listener = (next: AppIconId) => {
      if (active) setIconId(next);
    };
    listeners.add(listener);
    if (!hydrated) {
      getStoredAppIcon().then((resolved) => {
        if (active) notify(resolved);
      });
    } else {
      setIconId(cachedIconId);
    }
    return () => {
      active = false;
      listeners.delete(listener);
    };
  }, []);

  return [iconId, setStoredAppIcon];
}
