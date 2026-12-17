import { computeWallpaperLayers } from '../lib/wallpapers.js';

export default function ChatWallpaperLayer({ prefs, theme = 'dark' }) {
  const { useDefaultPattern, backgroundStyle, scrimStyle } = computeWallpaperLayers(prefs, theme);

  return (
    <>
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${
          useDefaultPattern ? 'chat-wallpaper' : ''
        }`}
        style={useDefaultPattern ? undefined : backgroundStyle}
      />
      {scrimStyle && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-colors duration-150"
          style={scrimStyle}
        />
      )}
    </>
  );
}
