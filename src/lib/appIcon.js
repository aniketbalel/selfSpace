// Device-only SelfSpace App Logo & Favicon switcher (never synced to cloud)
import { useEffect, useState } from 'react';

export const APP_ICON_STORAGE_KEY = 'selfspace_app_icon_v1';
export const DEFAULT_APP_ICON_ID = 'emerald';

export const APP_LOGO_PRESETS = [
  {
    id: 'emerald',
    label: 'Emerald',
    desc: 'Classic SelfSpace green',
    src: '/icons/logo-emerald.png',
    bg: '#059669',
    accent: '#10b981',
  },
  {
    id: 'midnight',
    label: 'Midnight',
    desc: 'Matte dark + neon check',
    src: '/icons/logo-midnight.png',
    bg: '#0e1511',
    accent: '#34d399',
  },
  {
    id: 'ocean',
    label: 'Ocean',
    desc: 'Sky blue (Saves accent)',
    src: '/icons/logo-ocean.png',
    bg: '#0284c7',
    accent: '#38bdf8',
  },
  {
    id: 'amber',
    label: 'Amber',
    desc: 'Espresso + gold (Spend)',
    src: '/icons/logo-amber.png',
    bg: '#23170b',
    accent: '#f59e0b',
  },
  {
    id: 'light',
    label: 'Light',
    desc: 'Clean sage white card',
    src: '/icons/logo-light.png',
    bg: '#f0fdf4',
    accent: '#059669',
  },
];

const VALID_IDS = new Set(APP_LOGO_PRESETS.map((p) => p.id));
const listeners = new Set();

export function normalizeAppIconId(id) {
  return typeof id === 'string' && VALID_IDS.has(id) ? id : DEFAULT_APP_ICON_ID;
}

export function getAppLogoPreset(id) {
  const norm = normalizeAppIconId(id);
  return APP_LOGO_PRESETS.find((p) => p.id === norm) || APP_LOGO_PRESETS[0];
}

export function getAppLogoSrc(id) {
  return getAppLogoPreset(id).src;
}

export function getStoredAppIcon() {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_APP_ICON_ID;
    return normalizeAppIconId(localStorage.getItem(APP_ICON_STORAGE_KEY));
  } catch {
    return DEFAULT_APP_ICON_ID;
  }
}

export function applyWebFavicon(id) {
  if (typeof document === 'undefined') return;
  const preset = getAppLogoPreset(id);
  const href = `${preset.src}?v=3`;

  const setOrCreateLink = (rel, type, sizes) => {
    const selector = sizes
      ? `link[rel="${rel}"][sizes="${sizes}"]`
      : type
        ? `link[rel="${rel}"][type="${type}"]`
        : `link[rel="${rel}"]`;
    let el = document.querySelector(selector);
    if (!el) {
      el = document.createElement('link');
      el.setAttribute('rel', rel);
      if (type) el.setAttribute('type', type);
      if (sizes) el.setAttribute('sizes', sizes);
      document.head.appendChild(el);
    }
    el.setAttribute('href', href);
  };

  // Replace svg favicon too so modern browsers show the chosen preset immediately
  const svgIcon = document.querySelector('link[rel="icon"][type="image/svg+xml"]');
  if (svgIcon) {
    svgIcon.setAttribute('type', 'image/png');
    svgIcon.setAttribute('href', href);
  } else {
    setOrCreateLink('icon', 'image/png');
  }
  setOrCreateLink('icon', 'image/png', '32x32');
  setOrCreateLink('apple-touch-icon', undefined, '180x180');
}

export function setStoredAppIcon(id) {
  const norm = normalizeAppIconId(id);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(APP_ICON_STORAGE_KEY, norm);
    }
  } catch {
    // ignore quota / privacy mode errors
  }
  applyWebFavicon(norm);
  listeners.forEach((fn) => {
    try {
      fn(norm);
    } catch {
      // ignore listener errors
    }
  });
  return norm;
}

export function useAppIcon() {
  const [iconId, setIconId] = useState(() => getStoredAppIcon());

  useEffect(() => {
    const onLocalChange = (next) => setIconId(next);
    const onStorage = (e) => {
      if (e.key === APP_ICON_STORAGE_KEY) {
        const next = normalizeAppIconId(e.newValue);
        setIconId(next);
        applyWebFavicon(next);
      }
    };
    listeners.add(onLocalChange);
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', onStorage);
    }
    return () => {
      listeners.delete(onLocalChange);
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', onStorage);
      }
    };
  }, []);

  return [iconId, setStoredAppIcon];
}
