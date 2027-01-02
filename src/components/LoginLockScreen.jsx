import { useEffect, useRef, useState } from 'react';
import { Cloud, CloudOff, Eye, EyeOff, HelpCircle, Lock, ShieldCheck, Unlock, User } from 'lucide-react';
import { ThemedConfirmModal } from './MobileSheet.jsx';
import WhatIsTaskChat from './WhatIsTaskChat.jsx';
import { getAppLogoSrc, useAppIcon } from '../lib/appIcon.js';

export default function LoginLockScreen({
  authRecord,
  isCloudConnected = false,
  suppressAutoFocus = false,
  onUnlock,
  onDisconnectCloud,
}) {
  const isLocalEncrypted = !isCloudConnected && Boolean(authRecord?.enc_salt);
  const [username, setUsername] = useState(authRecord?.username || 'owner');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [appIconId] = useAppIcon();
  const [shaking, setShaking] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const passwordInputRef = useRef(null);

  useEffect(() => {
    if (suppressAutoFocus) return;
    const isTouch =
      typeof window !== 'undefined' &&
      Boolean(
        window.matchMedia?.('(pointer: coarse)')?.matches ||
          /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')
      );
    if (!isTouch) {
      passwordInputRef.current?.focus();
    }
  }, [suppressAutoFocus]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!password || checking) return;
    setError('');
    setChecking(true);
    try {
      await onUnlock({ username: username.trim(), password, rememberDevice });
    } catch (err) {
      setError(err.message || 'Incorrect username or password');
      setShaking(true);
      setTimeout(() => setShaking(false), 450);
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="h-[var(--vvh,100dvh)] w-full flex items-start md:items-center justify-center chat-wallpaper p-3 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5 items-stretch my-auto">
        <form
          onSubmit={handleSubmit}
          className={`md:col-span-5 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-modal)] shadow-2xl p-5 sm:p-6 space-y-5 flex flex-col justify-center transition-transform ${
            shaking ? 'animate-pulse ring-2 ring-rose-500/60' : ''
          }`}
        >
        <div className="text-center space-y-2">
          <img
            src={getAppLogoSrc(appIconId)}
            alt="SelfSpace"
            className="w-14 h-14 rounded-2xl shadow-md mx-auto object-cover"
          />
          <h1 className="text-lg font-bold text-[var(--text-primary)]">SelfSpace Locked</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Sign in with your database password to access your projects &amp; voice notes
          </p>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
              Username
            </label>
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] focus-within:border-emerald-500">
              <User className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                className="w-full bg-transparent text-sm text-[var(--text-primary)] outline-none"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-[11px] font-medium text-[var(--text-secondary)]">
                Login Password
              </label>
              {authRecord?.hint && (
                <button
                  type="button"
                  onClick={() => setShowHint((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] text-[var(--fg-sky)] hover:opacity-80 cursor-pointer"
                >
                  <HelpCircle className="w-3 h-3" />
                  <span>{showHint ? 'Hide hint' : 'Show hint'}</span>
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] focus-within:border-emerald-500">
              <Lock className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
              <input
                ref={passwordInputRef}
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                required
                className="w-full bg-transparent text-sm text-[var(--text-primary)] outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {showHint && authRecord?.hint && (
            <div className="px-3 py-1.5 rounded-xl bg-sky-500/10 border border-sky-500/30 text-xs text-[var(--fg-sky)]">
              Hint: {authRecord.hint}
            </div>
          )}

          {!isLocalEncrypted ? (
            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={rememberDevice}
                onChange={(e) => setRememberDevice(e.target.checked)}
                className="accent-emerald-500"
              />
              Keep me signed in on this device
            </label>
          ) : (
            <div className="flex items-start gap-1.5 text-[11px] text-[var(--fg-emerald)]">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>Local data is AES-256 encrypted. Password is required after refresh or lock.</span>
            </div>
          )}
        </div>

        {error && (
          <div className="px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-[var(--fg-rose)]">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={!password || checking}
          className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 shadow transition cursor-pointer disabled:opacity-50"
        >
          <Unlock className="w-4 h-4" />
          <span>{checking ? 'Verifying...' : 'Unlock Workspace'}</span>
        </button>

        <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
          <div className="flex items-center justify-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <Cloud className="w-3.5 h-3.5 text-[var(--fg-sky)]" />
            <span>
              {isCloudConnected
                ? 'Protected by Supabase PostgreSQL (app_auth)'
                : 'Protected by Local Browser DB (app_auth)'}
            </span>
          </div>
          {isCloudConnected && onDisconnectCloud && (
            <button
              type="button"
              onClick={() => setConfirmDisconnect(true)}
              className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[11px] font-medium text-[var(--fg-rose)] hover:bg-rose-500/10 cursor-pointer"
            >
              <CloudOff className="w-3.5 h-3.5" />
              <span>Disconnect Cloud &amp; switch to Local mode</span>
            </button>
          )}
        </div>
        </form>

        <div className="md:col-span-7 flex">
          <WhatIsTaskChat variant="hero" />
        </div>
      </div>

      <ThemedConfirmModal
        open={confirmDisconnect}
        title="Disconnect Cloud?"
        message="This clears saved Supabase keys on this browser and switches back to Local mode. Your Cloud data remains safe in Supabase."
        confirmLabel="Disconnect"
        danger
        onCancel={() => setConfirmDisconnect(false)}
        onConfirm={() => {
          setConfirmDisconnect(false);
          onDisconnectCloud?.();
        }}
      />
    </div>
  );
}
