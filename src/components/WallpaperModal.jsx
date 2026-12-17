import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Image as ImageIcon,
  Moon,
  RotateCcw,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import { formatBytes } from '../lib/helpers.js';
import { compressImageFile, isCompressibleImage } from '../lib/imageCompress.js';
import {
  WALLPAPER_PRESETS,
  clampWallpaperDim,
  normalizeWallpaperPrefs,
} from '../lib/wallpapers.js';
import ChatWallpaperLayer from './ChatWallpaperLayer.jsx';

export default function WallpaperModal({
  theme = 'dark',
  wallpaperPrefs,
  isCloudConnected = false,
  onUploadWallpaper,
  onSavePrefs,
  onClose,
}) {
  const initial = normalizeWallpaperPrefs({ ...wallpaperPrefs, theme });
  const [draftTheme, setDraftTheme] = useState(theme === 'light' ? 'light' : 'dark');
  const [kind, setKind] = useState(initial.kind);
  const [presetId, setPresetId] = useState(initial.presetId);
  const [storageKey, setStorageKey] = useState(initial.storageKey);
  const [customUrl, setCustomUrl] = useState(initial.customUrl);
  const [pendingFile, setPendingFile] = useState(null);
  const [dim, setDim] = useState(initial.dim);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [compressNote, setCompressNote] = useState('');
  const [error, setError] = useState('');
  const fileRef = useRef(null);
  const tempPreviewUrlRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (tempPreviewUrlRef.current) {
        URL.revokeObjectURL(tempPreviewUrlRef.current);
        tempPreviewUrlRef.current = null;
      }
    };
  }, []);

  const previewPrefs = {
    theme: draftTheme,
    kind,
    presetId,
    storageKey,
    customUrl,
    dim,
  };

  const handlePickFile = async (e) => {
    const rawFile = e.target.files?.[0];
    if (fileRef.current) fileRef.current.value = '';
    if (!rawFile) return;

    if (!isCompressibleImage(rawFile)) {
      setCompressNote('');
      setError('Please choose a JPG, PNG, WebP, or HEIC photo');
      return;
    }

    setError('');
    setCompressNote('');
    setUploading(true);
    try {
      const comp = await compressImageFile(rawFile, { maxDimension: 1440, quality: 0.78 });
      const finalFile = comp?.file || rawFile;
      const previewUrl = URL.createObjectURL(finalFile);
      if (!mountedRef.current) {
        URL.revokeObjectURL(previewUrl);
        return;
      }
      if (tempPreviewUrlRef.current) {
        URL.revokeObjectURL(tempPreviewUrlRef.current);
      }
      tempPreviewUrlRef.current = previewUrl;
      setPendingFile(finalFile);
      setKind('custom');
      setPresetId('default');
      setCustomUrl(previewUrl);
      if (comp?.compressed && comp.originalSize > comp.finalSize) {
        setCompressNote(
          `Compressed ${formatBytes(comp.originalSize)} → ${formatBytes(comp.finalSize)}`
        );
      } else {
        setCompressNote(`Ready (${formatBytes(finalFile.size)})`);
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setError(err?.message || 'Could not process wallpaper image');
    } finally {
      if (mountedRef.current) {
        setUploading(false);
      }
    }
  };

  const handleSelectPreset = (preset) => {
    setError('');
    setCompressNote('');
    setPendingFile(null);
    if (preset.id === 'default') {
      setKind('default');
      setPresetId('default');
    } else {
      setKind('preset');
      setPresetId(preset.id);
    }
  };

  const handleReset = () => {
    setError('');
    setCompressNote('');
    setPendingFile(null);
    setKind('default');
    setPresetId('default');
    setStorageKey(null);
    setCustomUrl(null);
    setDim(0);
  };

  const handleApply = async () => {
    if (saving || uploading) return;
    setError('');
    setSaving(true);
    try {
      let nextStorageKey = kind === 'custom' ? storageKey : null;
      let nextCustomUrl = kind === 'custom' ? customUrl : null;
      if (kind === 'custom' && pendingFile) {
        const uploaded = await onUploadWallpaper(pendingFile);
        nextStorageKey = uploaded.storageKey;
        nextCustomUrl = uploaded.url;
      }
      await onSavePrefs({
        theme: draftTheme,
        kind,
        presetId,
        storageKey: nextStorageKey,
        customUrl: nextCustomUrl,
        dim: clampWallpaperDim(dim),
        updatedAt: new Date().toISOString(),
      });
      onClose();
    } catch (err) {
      if (mountedRef.current) {
        setError(err?.message || 'Failed to save wallpaper');
      }
    } finally {
      if (mountedRef.current) {
        setSaving(false);
      }
    }
  };

  const dimPct = Math.round(dim * 100);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-black/65 backdrop-blur-[1px] p-2 sm:p-3"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Theme and Chat Wallpaper"
        onClick={(e) => e.stopPropagation()}
        className="my-auto w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-modal)] shadow-2xl px-3.5 pb-3.5 sm:px-5 sm:pb-5 space-y-2.5 sm:space-y-4 max-h-[calc(var(--vvh,100dvh)-1rem)] sm:max-h-[calc(var(--vvh,100dvh)-1.5rem)] overflow-y-auto"
      >
        <div className="sticky top-0 z-10 bg-[var(--bg-modal)] -mx-3.5 px-3.5 pt-3 pb-2 sm:-mx-5 sm:px-5 sm:pt-4 sm:pb-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-500/15 text-[var(--fg-emerald)] flex items-center justify-center shrink-0">
              <ImageIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)] truncate">
                Theme &amp; Chat Wallpaper
              </h3>
              <p className="text-[11px] text-[var(--text-secondary)] truncate">
                {isCloudConnected
                  ? 'Syncs live across all your connected devices'
                  : 'Saved locally (syncs automatically when Cloud is connected)'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* WhatsApp Theme Switch */}
        <div className="grid grid-cols-2 gap-1.5 sm:gap-2 p-1 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => setDraftTheme('dark')}
            className={`flex items-center justify-center gap-1.5 py-1.5 sm:py-2 rounded-lg text-xs font-semibold cursor-pointer transition ${
              draftTheme === 'dark'
                ? 'bg-emerald-500 text-slate-950 shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
            <span>Dark Theme</span>
          </button>
          <button
            type="button"
            onClick={() => setDraftTheme('light')}
            className={`flex items-center justify-center gap-1.5 py-1.5 sm:py-2 rounded-lg text-xs font-semibold cursor-pointer transition ${
              draftTheme === 'light'
                ? 'bg-emerald-500 text-slate-950 shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            <span>Light Theme</span>
          </button>
        </div>

        {/* Live Chat Preview */}
        <div
          data-theme={draftTheme}
          className="relative h-24 sm:h-36 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-chat)] overflow-hidden p-2 sm:p-3 flex flex-col justify-center gap-1.5 sm:gap-2"
        >
          <ChatWallpaperLayer prefs={previewPrefs} theme={draftTheme} />
          <div className="relative z-10 max-w-[78%] rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2 bg-[var(--bg-bubble)] border border-[var(--border-subtle)] shadow-sm">
            <div className="text-[11px] sm:text-xs font-medium text-[var(--text-primary)] truncate">
              Client deck feedback &amp; pricing update
            </div>
            <div className="text-[10px] text-[var(--text-secondary)] mt-0.5">
              ⏳ Pending · 10:24 AM
            </div>
          </div>
          <div className="relative z-10 self-end max-w-[74%] rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2 bg-[var(--bg-bubble-done)] border border-emerald-500/25 shadow-sm">
            <div className="text-[11px] sm:text-xs font-medium text-[var(--text-primary)]">
              🎤 Voice note · 0:14
            </div>
            <div className="text-[10px] text-[var(--fg-emerald)] mt-0.5">✓ Done</div>
          </div>
        </div>

        {/* Gallery Picker + Compression Badge */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 sm:p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-hover)]/45">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              Choose from Gallery
            </div>
            <div className="text-[11px] text-[var(--text-secondary)]">
              {compressNote || 'Auto-compressed to tiny WebP so sync stays fast'}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handlePickFile}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-[var(--fg-emerald)] text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{uploading ? 'Compressing...' : customUrl ? 'Change Photo' : 'My Photos'}</span>
            </button>
          </div>
        </div>

        {/* Opacity / Darken & Lighten Slider */}
        <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-hover)]/45 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--text-primary)]">
              Wallpaper Brightness / Opacity
            </span>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-medium text-[var(--text-secondary)] tabular-nums">
                {dimPct === 0
                  ? 'Original (0%)'
                  : dimPct < 0
                    ? `Darker ${Math.abs(dimPct)}%`
                    : `Lighter ${dimPct}%`}
              </span>
              {dim !== 0 && (
                <button
                  type="button"
                  onClick={() => setDim(0)}
                  className="text-[11px] text-[var(--fg-emerald)] hover:underline cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
          <input
            type="range"
            min={-0.75}
            max={0.75}
            step={0.05}
            value={dim}
            onChange={(e) => setDim(parseFloat(e.target.value))}
            aria-label="Wallpaper darken or lighten opacity"
            className="w-full accent-emerald-500 cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-[var(--text-muted)]">
            <span>Darken (-75%)</span>
            <span>Original</span>
            <span>Lighten (+75%)</span>
          </div>
        </div>

        {/* Built-in Wallpaper Presets */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
              Built-in Wallpapers
            </span>
            {(kind !== 'default' || dim !== 0) && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Default</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {WALLPAPER_PRESETS.map((preset) => {
              const selected =
                (preset.id === 'default' && kind === 'default') ||
                (kind === 'preset' && presetId === preset.id);
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  className={`relative h-16 rounded-xl border overflow-hidden text-left transition cursor-pointer ${
                    selected
                      ? 'border-emerald-400 ring-2 ring-emerald-400/50'
                      : 'border-[var(--border-subtle)] hover:border-[var(--text-muted)]'
                  }`}
                  style={{ background: preset.previewBg }}
                >
                  <span
                    className={`absolute inset-x-1.5 bottom-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-md truncate ${
                      preset.mode === 'light'
                        ? 'bg-white/75 text-slate-900'
                        : 'bg-black/45 text-white'
                    }`}
                  >
                    {preset.name}
                  </span>
                  {selected && (
                    <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {error && <div className="text-xs text-[var(--fg-rose)]">{error}</div>}

        <div className="sticky bottom-0 z-10 -mx-3.5 px-3.5 -mb-3.5 pb-3 pt-2 sm:-mx-5 sm:px-5 sm:-mb-5 sm:pb-4 sm:pt-2.5 bg-[var(--bg-modal)] border-t border-[var(--border-subtle)] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApply}
            disabled={saving || uploading}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save & Sync'}
          </button>
        </div>
      </div>
    </div>
  );
}
