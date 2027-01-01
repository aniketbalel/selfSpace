import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  FolderKanban,
  FolderPlus,
  Image as ImageIcon,
  Link2,
  NotebookPen,
  Search,
  Send,
  Wallet,
  X,
} from 'lucide-react';
import { formatBytes } from '../lib/helpers.js';
import { recognizeWebReceiptText } from '../lib/receiptOcr.js';
import {
  discardNativeSharedFiles,
  formatSharedText,
  hydrateSharedFiles,
} from '../lib/shareTarget.js';
import {
  extractFirstUrl,
  formatMoney,
  getMoneyCategoryMeta,
  normalizeMoneyTags,
  nowTimeKey,
  parsePaymentReceipt,
  todayDateKey,
} from '../lib/superFeatures.js';
import { ResponsiveModal } from './MobileSheet.jsx';
import { AboutMoneySpendBody } from './ReceiptConfirmSheet.jsx';

const QUICK_STATUSES = [
  { id: 'pending', label: 'Pending', emoji: '⏳' },
  { id: 'working', label: 'Working', emoji: '🔄' },
  { id: 'due', label: 'Due', emoji: '⏰' },
  { id: 'note', label: 'Note', emoji: '💬' },
];

export default function ShareTargetModal({
  shareData,
  projects = [],
  categories = [],
  folderProjectIds = [],
  defaultProjectId = null,
  expenses = [],
  moneyAccounts = [],
  customMoneyCategories = [],
  moneySubcategories = {},
  moneyTags = [],
  defaultCurrency = '₹',
  onSaveExpenses,
  onSaveCustomMoneyCategories,
  onSaveMoneyTags,
  onSaveToProject,
  onCreateFolder,
  onClose,
}) {
  const folderSet = useMemo(
    () => new Set(Array.isArray(folderProjectIds) ? folderProjectIds : []),
    [folderProjectIds]
  );
  const saveFolders = useMemo(() => projects.filter((p) => folderSet.has(p.id)), [projects, folderSet]);
  const chatProjects = useMemo(() => projects.filter((p) => !folderSet.has(p.id)), [projects, folderSet]);

  const [destMode, setDestMode] = useState(() => {
    const initialText = formatSharedText(shareData);
    const parsed = parsePaymentReceipt(initialText, {
      defaultCurrency,
      accounts: moneyAccounts,
      customCategories: customMoneyCategories,
    });
    if (parsed.isPaymentReceipt) return 'spend';
    return extractFirstUrl(initialText) ? 'saves' : 'chats';
  });

  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [content, setContent] = useState(() => formatSharedText(shareData));
  const [sharedImages, setSharedImages] = useState([]);
  const [loadingImages, setLoadingImages] = useState(
    Boolean(Array.isArray(shareData?.files) && shareData.files.length > 0)
  );
  const [scanningReceipt, setScanningReceipt] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState(() => {
    if (defaultProjectId && projects.some((p) => p.id === defaultProjectId)) {
      return defaultProjectId;
    }
    return (saveFolders[0] || chatProjects[0] || projects[0])?.id || '';
  });
  const [status, setStatus] = useState(() => {
    const initialText = formatSharedText(shareData);
    return extractFirstUrl(initialText) ? 'note' : 'pending';
  });
  const [filterText, setFilterText] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const previewUrlsRef = useRef([]);

  // Spend / AboutMoney receipt draft state
  const [txDraft, setTxDraft] = useState(() => ({
    type: 'expense',
    amount: '',
    title: '',
    category: 'other',
    tags: [],
    note: '',
    accountId: moneyAccounts.find((a) => a?.type !== 'emi')?.id || '',
    date: todayDateKey(),
    time: nowTimeKey(),
  }));
  const [autoSavedTxId, setAutoSavedTxId] = useState(null);
  const autoSavedTxIdRef = useRef(null);
  autoSavedTxIdRef.current = autoSavedTxId;
  const expensesRef = useRef(expenses);
  expensesRef.current = expenses;
  const moneyTagsRef = useRef(moneyTags);
  moneyTagsRef.current = moneyTags;

  const removeAutoSavedTx = () => {
    const id = autoSavedTxIdRef.current;
    if (!id) return;
    autoSavedTxIdRef.current = null;
    setAutoSavedTxId(null);
    onSaveExpenses?.(expensesRef.current.filter((e) => e.id !== id));
  };

  const buildTxEntry = (id, draft) => {
    const amt = Math.round((Number(String(draft.amount || '').replace(/,/g, '')) || 0) * 100) / 100;
    const catMeta = getMoneyCategoryMeta(draft.category, customMoneyCategories);
    const cleanTags = normalizeMoneyTags(draft.tags).slice(0, 8);
    const cleanNote = String(draft.note || '').trim().slice(0, 160);
    return {
      id,
      type: draft.type === 'income' ? 'income' : 'expense',
      title: String(draft.title || '').trim() || catMeta.label,
      amount: amt,
      currency: defaultCurrency,
      category: draft.category || (draft.type === 'income' ? 'income_other' : 'other'),
      ...(cleanTags.length > 0 ? { tags: cleanTags } : {}),
      ...(cleanNote ? { note: cleanNote } : {}),
      ...(draft.accountId ? { accountId: draft.accountId } : {}),
      date: /^\d{4}-\d{2}-\d{2}$/.test(draft.date) ? draft.date : todayDateKey(),
      ...(typeof draft.time === 'string' && /^\d{2}:\d{2}$/.test(draft.time) ? { time: draft.time } : {}),
      createdAt: new Date().toISOString(),
    };
  };

  const applyParsedReceipt = (parsed, { allowAutoSave = true } = {}) => {
    if (!parsed?.isPaymentReceipt) return;
    let resolvedCategory = parsed.category || (parsed.type === 'income' ? 'income_other' : 'other');
    if (parsed.suggestedCategory && onSaveCustomMoneyCategories) {
      const exists = customMoneyCategories.find(
        (c) =>
          c &&
          c.kind === parsed.suggestedCategory.kind &&
          String(c.label || '').trim().toLowerCase() === parsed.suggestedCategory.label.toLowerCase()
      );
      if (exists) {
        resolvedCategory = exists.id;
      } else {
        const newCat = {
          id: `auto_${parsed.suggestedCategory.kind}_${parsed.suggestedCategory.label.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
          label: parsed.suggestedCategory.label,
          emoji: parsed.suggestedCategory.emoji,
          color: parsed.suggestedCategory.color,
          kind: parsed.suggestedCategory.kind,
        };
        resolvedCategory = newCat.id;
        onSaveCustomMoneyCategories([...customMoneyCategories, newCat]);
      }
    }
    const nextDraft = {
      type: parsed.type === 'income' ? 'income' : 'expense',
      amount: parsed.amount > 0 ? String(parsed.amount) : '',
      title: parsed.title || '',
      category: resolvedCategory,
      tags: [],
      note: '',
      accountId: parsed.matchedAccountId || moneyAccounts.find((a) => a?.type !== 'emi')?.id || '',
      date: parsed.date || todayDateKey(),
      time: parsed.time || nowTimeKey(),
    };
    setTxDraft(nextDraft);
    setDestMode('spend');
    if (allowAutoSave && parsed.amount > 0 && !autoSavedTxIdRef.current && onSaveExpenses) {
      const txId =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `tx_${Date.now()}`;
      autoSavedTxIdRef.current = txId;
      setAutoSavedTxId(txId);
      const entry = buildTxEntry(txId, nextDraft);
      onSaveExpenses([entry, ...expensesRef.current]);
    }
  };

  useEffect(() => {
    const initialText = formatSharedText(shareData);
    setContent(initialText);
    setError('');
    for (const url of previewUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    previewUrlsRef.current = [];
    setSharedImages([]);

    const parsedText = parsePaymentReceipt(initialText, {
      defaultCurrency,
      accounts: moneyAccounts,
      customCategories: customMoneyCategories,
    });
    if (parsedText.isPaymentReceipt) {
      applyParsedReceipt(parsedText, { allowAutoSave: true });
    }

    const rawFiles = Array.isArray(shareData?.files) ? shareData.files : [];
    if (rawFiles.length === 0) {
      setLoadingImages(false);
      return undefined;
    }

    let cancelled = false;
    setLoadingImages(true);
    hydrateSharedFiles(rawFiles)
      .then(async (hydrated) => {
        if (cancelled) {
          for (const item of hydrated) {
            if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
          }
          return;
        }
        previewUrlsRef.current = hydrated.map((item) => item.previewUrl).filter(Boolean);
        setSharedImages(hydrated);
        if (!parsedText.isPaymentReceipt && hydrated[0]?.file) {
          setScanningReceipt(true);
          try {
            const ocrText = await recognizeWebReceiptText(hydrated[0].file);
            if (!cancelled && ocrText) {
              const combined = [initialText, ocrText].filter(Boolean).join('\n');
              const parsedOcr = parsePaymentReceipt(combined, {
                defaultCurrency,
                accounts: moneyAccounts,
                customCategories: customMoneyCategories,
              });
              if (parsedOcr.isPaymentReceipt) {
                applyParsedReceipt(parsedOcr, { allowAutoSave: true });
              }
            }
          } finally {
            if (!cancelled) setScanningReceipt(false);
          }
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingImages(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shareData]);

  useEffect(() => {
    return () => {
      for (const url of previewUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
      previewUrlsRef.current = [];
    };
  }, []);

  const handleClose = () => {
    if (Array.isArray(shareData?.files) && shareData.files.length > 0) {
      discardNativeSharedFiles(shareData.files).catch(() => {});
    }
    onClose();
  };

  const handleUndoReceipt = () => {
    removeAutoSavedTx();
    handleClose();
  };

  const handleDoneSpend = () => {
    const amt = Number(String(txDraft.amount || '').replace(/,/g, '')) || 0;
    if (amt <= 0) return;
    if (onSaveExpenses) {
      const targetId =
        autoSavedTxIdRef.current ||
        (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `tx_${Date.now()}`);
      const updatedEntry = buildTxEntry(targetId, txDraft);
      const exists = expensesRef.current.some((e) => e.id === targetId);
      const nextExpenses = exists
        ? expensesRef.current.map((e) => (e.id === targetId ? updatedEntry : e))
        : [updatedEntry, ...expensesRef.current];
      onSaveExpenses(nextExpenses);
    }
    if (onSaveMoneyTags && txDraft.tags.length > 0) {
      const merged = normalizeMoneyTags([...moneyTagsRef.current, ...txDraft.tags]);
      if (merged.length !== moneyTagsRef.current.length) {
        onSaveMoneyTags(merged);
      }
    }
    handleClose();
  };

  const handleCloseRef = useRef(null);
  handleCloseRef.current = handleClose;

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') handleCloseRef.current?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const visibleProjects = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    const base = destMode === 'saves' ? saveFolders : chatProjects;
    const sorted = [...base].sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned));
    if (!q) return sorted;
    return sorted.filter(
      (p) =>
        p.name?.toLowerCase().includes(q) ||
        p.description?.toLowerCase().includes(q) ||
        categoryMap.get(p.category_id)?.name?.toLowerCase().includes(q)
    );
  }, [destMode, saveFolders, chatProjects, filterText, categoryMap]);

  useEffect(() => {
    if (destMode === 'spend') return;
    const pool = destMode === 'saves' ? saveFolders : chatProjects;
    if (!pool.some((p) => p.id === selectedProjectId)) {
      setSelectedProjectId(pool[0]?.id || '');
    }
  }, [destMode, saveFolders, chatProjects, selectedProjectId]);

  const handleSwitchMode = (nextMode) => {
    if (destMode === 'spend' && nextMode !== 'spend' && autoSavedTxIdRef.current) {
      removeAutoSavedTx();
    }
    setDestMode(nextMode);
    if (nextMode === 'saves') setStatus('note');
    if (nextMode === 'chats') setStatus('pending');
  };

  const handleCreateQuickFolder = async () => {
    if (!newFolderName.trim() || !onCreateFolder) return;
    const created = await onCreateFolder(newFolderName.trim());
    if (created?.id) {
      setSelectedProjectId(created.id);
      setNewFolderName('');
      setNewFolderOpen(false);
    }
  };

  const removeSharedImage = (id) => {
    setSharedImages((prev) => {
      const target = prev.find((x) => x.id === id);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
        previewUrlsRef.current = previewUrlsRef.current.filter((u) => u !== target.previewUrl);
      }
      return prev.filter((x) => x.id !== id);
    });
  };

  const canSubmit =
    Boolean(selectedProjectId) &&
    !saving &&
    !loadingImages &&
    (Boolean(content.trim()) || sharedImages.length > 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    setError('');
    setSaving(true);
    try {
      await onSaveToProject({
        projectId: selectedProjectId,
        content: content.trim(),
        status,
        files: sharedImages.map((img) => img.file),
      });
      onClose();
    } catch (err) {
      setError(err?.message || 'Could not save shared item');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveModal
      open
      onClose={handleClose}
      maxWidthClass="md:max-w-md"
      maxHeightClass="max-h-[92dvh] md:max-h-[86vh]"
      bodyClassName="p-0 flex flex-col min-h-0"
      headerIcon={
        <div
          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
            destMode === 'spend'
              ? 'bg-amber-500/18 text-[var(--fg-amber)]'
              : destMode === 'saves'
                ? 'bg-sky-500/18 text-[var(--fg-sky)]'
                : 'bg-emerald-500/15 text-[var(--fg-emerald)]'
          }`}
        >
          {destMode === 'spend' ? (
            <Wallet className="w-4 h-4" />
          ) : sharedImages.length > 0 || loadingImages ? (
            <ImageIcon className="w-4 h-4" />
          ) : (
            <Link2 className="w-4 h-4" />
          )}
        </div>
      }
      title={
        destMode === 'spend'
          ? autoSavedTxId
            ? 'Added to SelfSpace'
            : 'Add to SelfSpace Spend'
          : sharedImages.length > 0 || loadingImages
            ? `Save Shared Photo${sharedImages.length > 1 ? `s (${sharedImages.length})` : ''}`
            : 'Save Shared Link / Note'
      }
      subtitle={
        destMode === 'spend'
          ? autoSavedTxId
            ? `${formatMoney(Number(txDraft.amount) || 0, defaultCurrency)} saved locally — review or Undo`
            : 'Review transaction details before saving'
          : 'Choose Spend, Saves folder, or Notes'
      }
    >
      {/* 3-Tab Destination Switcher: Spend | Saves | Chats */}
      <div className="px-4 pt-3 pb-1 shrink-0">
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input-field)]">
          <button
            type="button"
            onClick={() => handleSwitchMode('spend')}
            className={`flex items-center justify-center gap-1 py-2 rounded-lg text-xs font-bold cursor-pointer transition ${
              destMode === 'spend'
                ? 'bg-amber-500 text-[#1c1917]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>Spend</span>
          </button>
          <button
            type="button"
            onClick={() => handleSwitchMode('saves')}
            className={`flex items-center justify-center gap-1 py-2 rounded-lg text-xs font-bold cursor-pointer transition ${
              destMode === 'saves'
                ? 'bg-sky-500 text-slate-950'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>Saves ({saveFolders.length})</span>
          </button>
          <button
            type="button"
            onClick={() => handleSwitchMode('chats')}
            className={`flex items-center justify-center gap-1 py-2 rounded-lg text-xs font-bold cursor-pointer transition ${
              destMode === 'chats'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <NotebookPen className="w-3.5 h-3.5" />
            <span>Notes ({chatProjects.length})</span>
          </button>
        </div>
      </div>

      {destMode === 'spend' ? (
        <div className="flex-1 min-h-0 overflow-y-auto p-4">
          <AboutMoneySpendBody
            thumbnailUrl={sharedImages[0]?.previewUrl || ''}
            isAutoAdded={Boolean(autoSavedTxId)}
            scanning={scanningReceipt}
            txType={txDraft.type}
            amount={txDraft.amount}
            title={txDraft.title}
            category={txDraft.category}
            tags={txDraft.tags}
            note={txDraft.note}
            accountId={txDraft.accountId}
            date={txDraft.date}
            time={txDraft.time}
            currency={defaultCurrency}
            moneyAccounts={moneyAccounts}
            customMoneyCategories={customMoneyCategories}
            moneySubcategories={moneySubcategories}
            moneyTags={moneyTags}
            expenses={expenses}
            onChange={(patch) => setTxDraft((prev) => ({ ...prev, ...patch }))}
            onAddNewTag={(tag) =>
              onSaveMoneyTags?.(normalizeMoneyTags([...moneyTagsRef.current, tag]))
            }
            onUndoOrCancel={autoSavedTxId ? handleUndoReceipt : handleClose}
            onDoneOrSave={handleDoneSpend}
            undoLabel={autoSavedTxId ? 'Undo' : 'Cancel'}
            doneLabel={autoSavedTxId ? 'Done' : 'Save'}
            saving={saving}
          />
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
            {(loadingImages || sharedImages.length > 0) && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                  {loadingImages
                    ? 'Preparing & compressing shared image...'
                    : `Shared Image${sharedImages.length > 1 ? 's' : ''}`}
                </div>
                {loadingImages ? (
                  <div className="h-24 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-hover)]/50 flex items-center justify-center text-xs text-[var(--text-secondary)]">
                    Optimizing photo...
                  </div>
                ) : (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {sharedImages.map((img) => (
                      <div
                        key={img.id}
                        className="relative shrink-0 w-28 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-hover)]/40 overflow-hidden"
                      >
                        <img
                          src={img.previewUrl}
                          alt={img.name}
                          className="w-28 h-24 object-cover block"
                        />
                        <button
                          type="button"
                          onClick={() => removeSharedImage(img.id)}
                          aria-label={`Remove ${img.name}`}
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                        <div className="px-1.5 py-1 text-[10px] text-[var(--text-secondary)] truncate tabular-nums">
                          {img.compressed
                            ? `${formatBytes(img.originalSize)} → ${formatBytes(img.finalSize)}`
                            : formatBytes(img.finalSize)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                {sharedImages.length > 0 ? 'Caption / Note (optional)' : 'Shared URL / Message'}
              </label>
              <textarea
                rows={sharedImages.length > 0 ? 2 : 3}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder={
                  sharedImages.length > 0
                    ? 'Add an optional note for this image...'
                    : 'Paste or edit link / note...'
                }
                required={sharedImages.length === 0 && !loadingImages}
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs sm:text-sm text-[var(--text-primary)] outline-none focus:border-emerald-500 resize-y"
              />
            </div>

            {destMode === 'chats' && (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-medium text-[var(--text-secondary)] mr-1">Tag:</span>
                {QUICK_STATUSES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStatus(s.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition ${
                      status === s.id
                        ? 'bg-emerald-500/20 border-emerald-500/45 text-[var(--fg-emerald)]'
                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <span>{s.emoji}</span>
                    <span>{s.label}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-medium text-[var(--text-secondary)] inline-flex items-center gap-1">
                  <FolderKanban className={`w-3.5 h-3.5 ${destMode === 'saves' ? 'text-sky-400' : 'text-emerald-400'}`} />
                  <span>{destMode === 'saves' ? `Select Folder (${saveFolders.length})` : `Select Chat (${chatProjects.length})`}</span>
                </label>
                {destMode === 'saves' && onCreateFolder && (
                  <button
                    type="button"
                    onClick={() => setNewFolderOpen((v) => !v)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/15 text-[var(--fg-sky)] text-[10px] font-bold cursor-pointer"
                  >
                    <FolderPlus className="w-3 h-3" />
                    <span>New Folder</span>
                  </button>
                )}
              </div>

              {destMode === 'saves' && newFolderOpen && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleCreateQuickFolder();
                      }
                    }}
                    placeholder="e.g. Shopping, Reels, Watch Later"
                    autoFocus
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-[var(--bg-input-field)] border border-sky-500 text-xs text-[var(--text-primary)] outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCreateQuickFolder}
                    className="px-3 py-1.5 rounded-xl bg-sky-500 text-slate-950 text-xs font-bold cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              )}

              {projects.length > 4 && (
                <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] focus-within:border-emerald-500">
                  <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                  <input
                    type="text"
                    value={filterText}
                    onChange={(e) => setFilterText(e.target.value)}
                    placeholder={destMode === 'saves' ? 'Filter folders...' : 'Filter projects...'}
                    className="w-full bg-transparent text-xs text-[var(--text-primary)] outline-none"
                  />
                </div>
              )}

              <div className="max-h-44 overflow-y-auto rounded-xl border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
                {visibleProjects.length === 0 ? (
                  <div className="p-4 text-center text-xs text-[var(--text-muted)]">
                    {destMode === 'saves' ? 'No matching folders found.' : 'No matching projects found.'}
                  </div>
                ) : (
                  visibleProjects.map((p) => {
                    const selected = p.id === selectedProjectId;
                    const cat = categoryMap.get(p.category_id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedProjectId(p.id)}
                        className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-left transition cursor-pointer ${
                          selected
                            ? 'bg-emerald-500/15 text-[var(--text-primary)]'
                            : 'hover:bg-[var(--bg-hover)] text-[var(--text-primary)]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-7 h-7 rounded-full border flex items-center justify-center text-sm shrink-0 overflow-hidden"
                            style={{
                              borderColor: `${p.color || '#10b981'}66`,
                              backgroundColor: `${p.color || '#10b981'}20`,
                            }}
                          >
                            {!p.icon || p.icon === '📁' ? (
                              <img
                                src="/icon.svg?v=2"
                                alt={p.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              p.icon
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">{p.name}</div>
                            {cat && (
                              <div className="text-[10px] text-[var(--text-secondary)] truncate">
                                {cat.name}
                              </div>
                            )}
                          </div>
                        </div>
                        {selected && (
                          <span className="w-5 h-5 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {error && <div className="text-xs text-[var(--fg-rose)]">{error}</div>}
          </div>

          <div className="px-4 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-modal)] flex justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-60 disabled:bg-[var(--bg-active)] disabled:text-[var(--text-secondary)] disabled:cursor-not-allowed cursor-pointer ${
                destMode === 'saves'
                  ? 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                  : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {saving
                  ? 'Saving...'
                  : destMode === 'saves'
                    ? 'Save to Folder'
                    : 'Save to Chat'}
              </span>
            </button>
          </div>
        </form>
      )}
    </ResponsiveModal>
  );
}
