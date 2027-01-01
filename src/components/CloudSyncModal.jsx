import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudOff,
  Copy,
  Database,
  ExternalLink,
  HardDrive,
  QrCode,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { buildPhonePairingUrl, extractSupabaseDashboardLinks } from '../lib/store.js';
import { PERSONAL_SUPABASE_SQL } from '../lib/supabaseSchema.js';
import { ResponsiveModal } from './MobileSheet.jsx';
import WhatIsTaskChat from './WhatIsTaskChat.jsx';

export default function CloudSyncModal({
  promptMode = 'setup', // 'welcome' | 'daily' | 'setup'
  isConnected = false,
  cloudConfig = null,
  onConnect,
  onDisconnect,
  onSyncNow,
  onDismissPrompt,
  onClose,
}) {
  const [url, setUrl] = useState(cloudConfig?.url || '');
  const [anonKey, setAnonKey] = useState(cloudConfig?.anonKey || '');
  const [bucket, setBucket] = useState(cloudConfig?.bucket || 'taskchat-media');
  const [migrateLocal, setMigrateLocal] = useState(true);
  const [showSql, setShowSql] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);
  const [copiedPairUrl, setCopiedPairUrl] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [syncingNow, setSyncingNow] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator === 'undefined' ? true : navigator.onLine !== false
  );
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const copySqlTimerRef = useRef(null);
  const copyPairTimerRef = useRef(null);

  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  const handleSyncNow = async () => {
    if (!onSyncNow || syncingNow) return;
    setSyncingNow(true);
    setError('');
    try {
      await onSyncNow();
      setSuccessMsg('Cloud workspace refreshed.');
    } catch (err) {
      setError(err?.message || 'Sync failed');
    } finally {
      setSyncingNow(false);
    }
  };

  const links = extractSupabaseDashboardLinks(cloudConfig);
  const pairingUrl = isConnected && cloudConfig ? buildPhonePairingUrl(cloudConfig) : '';

  useEffect(() => {
    let cancelled = false;
    if (!pairingUrl) {
      setQrDataUrl('');
      return () => {
        cancelled = true;
      };
    }
    QRCode.toDataURL(pairingUrl, {
      width: 220,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((dataUrl) => {
        if (!cancelled) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [pairingUrl]);

  useEffect(() => {
    return () => {
      if (copySqlTimerRef.current) clearTimeout(copySqlTimerRef.current);
      if (copyPairTimerRef.current) clearTimeout(copyPairTimerRef.current);
    };
  }, []);

  const handleCopySql = () => {
    navigator.clipboard?.writeText(PERSONAL_SUPABASE_SQL).catch(() => {});
    setCopiedSql(true);
    if (copySqlTimerRef.current) clearTimeout(copySqlTimerRef.current);
    copySqlTimerRef.current = setTimeout(() => setCopiedSql(false), 2000);
  };

  const handleCopyPairingUrl = () => {
    if (!pairingUrl) return;
    navigator.clipboard?.writeText(pairingUrl).catch(() => {});
    setCopiedPairUrl(true);
    if (copyPairTimerRef.current) clearTimeout(copyPairTimerRef.current);
    copyPairTimerRef.current = setTimeout(() => setCopiedPairUrl(false), 2000);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setSuccessMsg('');
    try {
      await onConnect({ url, anonKey, bucket, migrateLocal });
      setSuccessMsg('Connected to your personal Supabase Cloud! Sync is now active.');
    } catch (err) {
      setError(err.message || 'Could not connect to Supabase');
    } finally {
      setBusy(false);
    }
  };

  const isReminderBanner = promptMode === 'welcome' || promptMode === 'daily';

  const handleDismiss = () => {
    onDismissPrompt?.();
    onClose();
  };

  return (
    <ResponsiveModal
      open
      onClose={handleDismiss}
      maxWidthClass="md:max-w-2xl"
      maxHeightClass="max-h-[92dvh] md:max-h-[88vh]"
      bodyClassName="p-4 sm:p-5 space-y-4"
      headerIcon={
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
            isConnected ? 'bg-emerald-500/20 text-[var(--fg-emerald)]' : 'bg-sky-500/20 text-[var(--fg-sky)]'
          }`}
        >
          <Cloud className="w-5 h-5" />
        </div>
      }
      title={
        promptMode === 'welcome'
          ? 'Welcome to SelfSpace — Local Mode Active'
          : promptMode === 'daily'
            ? 'Sync Across Phone, Tablet & PC with Free Cloud?'
            : 'Personal Cloud Storage (BYO Free Supabase)'
      }
      subtitle={
        isConnected
          ? isOnline
            ? 'Connected (Online — Live sync active)'
            : 'Offline — showing cached data & queuing changes'
          : 'Saving locally in this browser (IndexedDB). Connect free Supabase anytime.'
      }
    >

        {/* First-time / daily notice */}
        {promptMode === 'welcome' && !isConnected && <WhatIsTaskChat variant="welcome" />}

        {isReminderBanner && !isConnected && (
          <div className="p-3.5 rounded-xl border border-amber-500/35 bg-amber-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="space-y-0.5">
              <div className="font-semibold text-[var(--fg-amber)]">
                Using Local Browser Storage Right Now
              </div>
              <p className="text-[var(--text-secondary)]">
                Your tasks &amp; voice notes stay safely inside this browser. Connect your own free Supabase below if you want instant sync to your phone &amp; tablet.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDismiss}
              className="shrink-0 px-3.5 py-2 rounded-xl bg-[var(--bg-active)] hover:bg-[var(--bg-hover)] font-semibold text-[var(--text-primary)] cursor-pointer"
            >
              {promptMode === 'welcome' ? 'Continue Locally for Now' : 'Remind Me Tomorrow'}
            </button>
          </div>
        )}

        {/* Current Storage Mode Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-hover)]/60 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
              <Database className="w-4 h-4 text-[var(--fg-emerald)]" />
              <span>Task Database</span>
            </div>
            <div className={isConnected ? 'text-[var(--fg-emerald)] font-medium' : 'text-[var(--fg-amber)] font-medium'}>
              {isConnected
                ? '● Connected to Your Supabase Postgres'
                : '● Local Browser IndexedDB'}
            </div>
          </div>

          <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-hover)]/60 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
              <HardDrive className="w-4 h-4 text-[var(--fg-sky)]" />
              <span>Voice Notes &amp; Attachments</span>
            </div>
            <div className={isConnected ? 'text-[var(--fg-emerald)] font-medium' : 'text-[var(--fg-amber)] font-medium'}>
              {isConnected
                ? `● Supabase Bucket (${cloudConfig?.bucket || 'taskchat-media'})`
                : '● Local Browser Blob Store'}
            </div>
          </div>
        </div>

        {/* Connected State: Dashboard Links + Phone Pairing QR Code */}
        {isConnected && cloudConfig ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 flex flex-col sm:flex-row items-center gap-4">
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt="Scan QR to pair phone or tablet"
                  className="w-36 h-36 rounded-xl bg-white p-1.5 shrink-0"
                />
              )}

              <div className="flex-1 min-w-0 space-y-2 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-[var(--fg-emerald)]">
                  <QrCode className="w-4 h-4" />
                  <span>Pair Your Phone or Tablet in 2 Seconds</span>
                </div>
                <p className="text-[var(--text-secondary)] leading-relaxed">
                  Scan this QR code with your phone camera (or copy the pairing link). Your mobile browser will connect directly to your personal Supabase cloud — no typing!
                </p>
                <button
                  type="button"
                  onClick={handleCopyPairingUrl}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-active)] hover:bg-emerald-500/20 text-[var(--fg-emerald)] font-medium cursor-pointer"
                >
                  {copiedPairUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedPairUrl ? 'Pairing Link Copied!' : 'Copy Phone Pairing Link'}</span>
                </button>
              </div>
            </div>

            {links && (
              <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-hover)]/50 space-y-2 text-xs">
                <div className="font-semibold text-[var(--text-primary)]">
                  View Your Data Anytime in Supabase
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={links.tableEditorUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-active)] hover:bg-emerald-500/20 text-[var(--fg-emerald)] font-medium"
                  >
                    <Database className="w-3.5 h-3.5" />
                    Open Table Editor
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href={links.storageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-active)] hover:bg-sky-500/20 text-[var(--fg-sky)] font-medium"
                  >
                    <HardDrive className="w-3.5 h-3.5" />
                    Open Voice Recordings Bucket
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                {onSyncNow && (
                  <button
                    type="button"
                    disabled={syncingNow || !isOnline}
                    onClick={handleSyncNow}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-[var(--fg-emerald)] text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncingNow ? 'animate-spin' : ''}`} />
                    <span>{syncingNow ? 'Syncing…' : 'Sync Now'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onDisconnect?.();
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-[var(--fg-rose)] text-xs font-medium cursor-pointer"
                >
                  <CloudOff className="w-4 h-4" />
                  Disconnect Cloud &amp; Clear Keys
                </button>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer"
              >
                Done
              </button>
            </div>
            {error && (
              <div className="px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-[var(--fg-rose)]">
                {error}
              </div>
            )}
            {successMsg && (
              <div className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs text-[var(--fg-emerald)]">
                {successMsg}
              </div>
            )}
          </div>
        ) : (
          /* 3-Step Personal Supabase Setup Guide + Form */
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-hover)]/50 space-y-2.5 text-xs">
              <div className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[var(--fg-emerald)]" />
                <span>3-Step Free Setup (500 MB DB + 1 GB Voice Storage ≈ 18,000 voice notes)</span>
              </div>

              <ol className="list-decimal pl-4 space-y-2 text-[var(--text-secondary)] leading-relaxed">
                <li>
                  Create a free project at{' '}
                  <a
                    href="https://supabase.com/dashboard"
                    target="_blank"
                    rel="noreferrer"
                    className="text-[var(--fg-emerald)] underline"
                  >
                    supabase.com
                  </a>{' '}
                  (<strong>+ New organization → + New project</strong>). Under <em>Data access</em>, keep <strong>Enable Data API</strong> checked and leave <strong>Enable RLS</strong> unchecked.
                </li>
                <li>
                  In your Supabase project, open <strong>SQL Editor → New query</strong>, paste the setup SQL below, and click <strong>Run</strong>. If Supabase asks about Row Level Security, click <strong className="text-[var(--fg-amber)]">Run without RLS</strong>:
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopySql}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold cursor-pointer"
                    >
                      {copiedSql ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedSql ? 'SQL Copied!' : '1-Click Copy Setup SQL'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSql((v) => !v)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--bg-active)] text-[var(--text-primary)] cursor-pointer"
                    >
                      <span>{showSql ? 'Hide SQL' : 'Preview SQL'}</span>
                      {showSql ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  {showSql && (
                    <pre className="mt-2 p-2.5 rounded-lg bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-[10px] font-mono text-[var(--fg-emerald)] max-h-40 overflow-auto whitespace-pre-wrap">
                      {PERSONAL_SUPABASE_SQL}
                    </pre>
                  )}
                </li>
                <li>
                  Copy your <strong>Project URL</strong> from <strong>Integrations → Data API</strong> (remove <code>/rest/v1/</code>, e.g. <code>https://xyz.supabase.co</code>) and your <strong>Publishable Key</strong> (<code>sb_publishable_...</code>) from <strong>Project Settings → API Keys</strong>, then paste them below:
                </li>
              </ol>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                  Supabase Project URL
                </label>
                <input
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://xyzcompany.supabase.co"
                  required
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-primary)] outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                  Voice Bucket Name
                </label>
                <input
                  type="text"
                  value={bucket}
                  onChange={(e) => setBucket(e.target.value)}
                  placeholder="taskchat-media"
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-primary)] outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                Supabase Anon / Publishable Key
              </label>
              <input
                type="password"
                value={anonKey}
                onChange={(e) => setAnonKey(e.target.value)}
                placeholder="eyJhbGciOiJIUzI1NiIs... or sb_publishable_..."
                required
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-primary)] outline-none focus:border-emerald-500"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={migrateLocal}
                onChange={(e) => setMigrateLocal(e.target.checked)}
                className="accent-emerald-500"
              />
              Also upload my existing local tasks &amp; voice notes to Supabase Cloud
            </label>

            {error && (
              <div className="px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-[var(--fg-rose)]">
                {error}
              </div>
            )}
            {successMsg && (
              <div className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs text-[var(--fg-emerald)]">
                {successMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleDismiss}
                className="px-4 py-2 rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                {promptMode === 'welcome'
                  ? 'Skip for Now'
                  : promptMode === 'daily'
                    ? 'Remind Me Tomorrow'
                    : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-sky-500 hover:bg-sky-400 text-slate-950 disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Connecting & Syncing...' : 'Test & Connect Cloud'}
              </button>
            </div>
          </form>
        )}
    </ResponsiveModal>
  );
}
