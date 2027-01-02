import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Bookmark, Check, FolderPlus, NotebookPen, Plus, Search, Wallet, X } from 'lucide-react-native';
import { useTaskChat } from '../context/TaskChatContext';
import { STATUS_STICKERS } from '../lib/constants';
import { formatBytes, formatSharedText, uuid } from '../lib/helpers';
import {
  discardNativeSharedFiles,
  hydrateSharedFiles,
  recognizeReceiptText,
  type CompressedImageResult,
} from '../lib/nativeBridge';
import {
  extractFirstUrl,
  formatMoney,
  getMoneyCategoryMeta,
  normalizeMoneyTags,
  nowTimeKey,
  parsePaymentReceipt,
  todayDateKey,
  type ExpenseEntry,
} from '../lib/superFeatures';
import type { TaskStatus } from '../lib/types';
import { AboutMoneySpendBody, type AboutMoneyDraft } from './ReceiptConfirmSheet';
import { ThemedBottomSheet } from './ThemedSheet';

interface ShareTargetModalProps {
  onOpenProject: (projectId: string) => void;
}

export function ShareTargetModal({ onOpenProject }: ShareTargetModalProps) {
  const {
    pendingShare,
    clearPendingShare,
    projects,
    categories,
    folderProjectIds,
    expenses,
    moneyAccounts,
    customMoneyCategories,
    moneySubcategories,
    moneyTags,
    defaultCurrency,
    saveExpenses,
    saveCustomMoneyCategories,
    saveMoneyTags,
    createProject,
    palette,
    isLight,
    sendMessage,
    toast,
  } = useTaskChat();

  const [destMode, setDestMode] = useState<'spend' | 'saves' | 'chats'>('saves');
  const [text, setText] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [targetSearch, setTargetSearch] = useState('');
  const [status, setStatus] = useState<TaskStatus>('pending');
  const [images, setImages] = useState<CompressedImageResult[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [scanningReceipt, setScanningReceipt] = useState(false);
  const [saving, setSaving] = useState(false);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);

  const [txDraft, setTxDraft] = useState<AboutMoneyDraft>({
    type: 'expense',
    amount: '',
    title: '',
    category: 'other',
    tags: [],
    note: '',
    accountId: '',
    date: todayDateKey(),
    time: nowTimeKey(),
  });
  const [autoSavedTxId, setAutoSavedTxId] = useState<string | null>(null);
  const autoSavedTxIdRef = useRef<string | null>(null);
  autoSavedTxIdRef.current = autoSavedTxId;
  const userPickedCategoryRef = useRef(false);
  const pendingSuggestedCatRef = useRef<{
    label: string;
    emoji: string;
    color: string;
    kind: 'expense' | 'income';
  } | null>(null);
  const expensesRef = useRef(expenses);
  expensesRef.current = expenses;
  const moneyTagsRef = useRef(moneyTags);
  moneyTagsRef.current = moneyTags;
  const customCatsRef = useRef(customMoneyCategories);
  customCatsRef.current = customMoneyCategories;

  const folderSet = useMemo(() => new Set(folderProjectIds), [folderProjectIds]);
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const sortTargets = (arr: typeof projects) =>
    [...arr].sort((a, b) => Number(Boolean(b.is_pinned)) - Number(Boolean(a.is_pinned)));

  const chatProjects = useMemo(
    () => sortTargets(projects.filter((p) => !p.is_archived && !folderSet.has(p.id))),
    [projects, folderSet]
  );
  const saveFolders = useMemo(
    () => sortTargets(projects.filter((p) => !p.is_archived && folderSet.has(p.id))),
    [projects, folderSet]
  );
  const rawTargets = destMode === 'saves' ? saveFolders : chatProjects;
  const visibleTargets = useMemo(() => {
    const q = targetSearch.trim().toLowerCase();
    if (!q) return rawTargets;
    return rawTargets.filter((p) => p.name.toLowerCase().includes(q));
  }, [rawTargets, targetSearch]);

  function buildTxEntry(id: string, draft: AboutMoneyDraft): ExpenseEntry {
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
  }

  async function removeAutoSavedTx() {
    const id = autoSavedTxIdRef.current;
    if (!id) return;
    autoSavedTxIdRef.current = null;
    setAutoSavedTxId(null);
    await saveExpenses(expensesRef.current.filter((e) => e.id !== id));
  }

  async function applyParsedReceipt(parsed: ReturnType<typeof parsePaymentReceipt>) {
    if (!parsed.isPaymentReceipt) return;
    let resolvedCategory = parsed.category || (parsed.type === 'income' ? 'income_other' : 'other');
    if (parsed.suggestedCategory) {
      const exists = customCatsRef.current.find(
        (c) =>
          c &&
          c.kind === parsed.suggestedCategory!.kind &&
          String(c.label || '').trim().toLowerCase() === parsed.suggestedCategory!.label.toLowerCase()
      );
      if (exists) {
        resolvedCategory = exists.id;
        pendingSuggestedCatRef.current = null;
      } else {
        // Do NOT save category or transaction until user explicitly taps Save!
        pendingSuggestedCatRef.current = parsed.suggestedCategory;
      }
    } else {
      pendingSuggestedCatRef.current = null;
    }
    const nextCategory = userPickedCategoryRef.current ? undefined : resolvedCategory;
    setTxDraft((prev) => ({
      ...prev,
      type: parsed.type === 'income' ? 'income' : 'expense',
      amount: parsed.amount > 0 ? String(parsed.amount) : prev.amount,
      title: parsed.title || prev.title,
      category: nextCategory ?? prev.category,
      accountId: parsed.matchedAccountId || prev.accountId || moneyAccounts.find((a) => a?.type !== 'emi')?.id || '',
      date: parsed.date || todayDateKey(),
      time: parsed.time || nowTimeKey(),
    }));
    setDestMode('spend');
  }

  useEffect(() => {
    if (!pendingShare) return;
    let cancelled = false;
    const formatted = formatSharedText(pendingShare);
    setText(formatted);
    setTargetSearch('');
    setNewFolderOpen(false);
    setNewFolderName('');
    setAutoSavedTxId(null);
    autoSavedTxIdRef.current = null;
    userPickedCategoryRef.current = false;
    pendingSuggestedCatRef.current = null;
    setTxDraft({
      type: 'expense',
      amount: '',
      title: '',
      category: 'other',
      tags: [],
      note: '',
      accountId: moneyAccounts.find((a) => a?.type !== 'emi')?.id || '',
      date: todayDateKey(),
      time: nowTimeKey(),
    });

    const parsedText = parsePaymentReceipt(formatted, {
      defaultCurrency,
      accounts: moneyAccounts,
      customCategories: customMoneyCategories,
    });
    if (parsedText.isPaymentReceipt) {
      applyParsedReceipt(parsedText).catch(() => {});
    } else {
      const hasLink = Boolean(extractFirstUrl(formatted));
      const initialMode: 'saves' | 'chats' = hasLink ? 'saves' : 'chats';
      setDestMode(initialMode);
      setStatus(initialMode === 'saves' ? 'note' : 'pending');
      const pool = initialMode === 'saves' ? saveFolders : chatProjects;
      setSelectedProjectId(pool[0]?.id || '');
    }

    if (pendingShare.files?.length > 0) {
      setLoadingFiles(true);
      hydrateSharedFiles(pendingShare.files)
        .then(async (res) => {
          if (cancelled) return;
          setImages(res);
          if (!parsedText.isPaymentReceipt && res[0]?.uri) {
            setScanningReceipt(true);
            try {
              const ocrText = await recognizeReceiptText(res[0].uri);
              if (!cancelled && ocrText) {
                const combined = [formatted, ocrText].filter(Boolean).join('\n');
                const parsedOcr = parsePaymentReceipt(combined, {
                  defaultCurrency,
                  accounts: moneyAccounts,
                  customCategories: customMoneyCategories,
                });
                if (parsedOcr.isPaymentReceipt) {
                  await applyParsedReceipt(parsedOcr);
                }
              }
            } finally {
              if (!cancelled) setScanningReceipt(false);
            }
          }
        })
        .finally(() => {
          if (!cancelled) setLoadingFiles(false);
        });
    } else {
      setImages([]);
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingShare]);

  useEffect(() => {
    if (!pendingShare || destMode === 'spend') return;
    const stillValid = rawTargets.some((p) => p.id === selectedProjectId);
    if (!stillValid) {
      setSelectedProjectId(rawTargets[0]?.id || '');
    }
  }, [pendingShare, destMode, rawTargets, selectedProjectId]);

  if (!pendingShare) return null;

  const canSave = !saving && !loadingFiles && Boolean(selectedProjectId) && (Boolean(text.trim()) || images.length > 0);

  async function handleDismiss() {
    if (pendingShare?.files?.length) {
      await discardNativeSharedFiles(pendingShare.files.map((f) => f.id));
    }
    setImages([]);
    setAutoSavedTxId(null);
    autoSavedTxIdRef.current = null;
    userPickedCategoryRef.current = false;
    pendingSuggestedCatRef.current = null;
    clearPendingShare();
  }

  async function handleUndoReceipt() {
    await removeAutoSavedTx();
    toast('Transaction undone');
    await handleDismiss();
  }

  async function handleDoneSpend() {
    const amt = Number(String(txDraft.amount || '').replace(/,/g, '')) || 0;
    if (amt <= 0) {
      toast('Enter a valid amount');
      return;
    }
    setSaving(true);
    try {
      let finalDraft = txDraft;
      if (
        !userPickedCategoryRef.current &&
        pendingSuggestedCatRef.current &&
        (txDraft.category === 'other' || txDraft.category === 'income_other')
      ) {
        const sc = pendingSuggestedCatRef.current;
        const exists = customCatsRef.current.find(
          (c) => c.kind === sc.kind && c.label.trim().toLowerCase() === sc.label.toLowerCase()
        );
        if (exists) {
          finalDraft = { ...txDraft, category: exists.id };
        } else {
          const newCat = {
            id: `auto_${sc.kind}_${sc.label.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
            label: sc.label,
            emoji: sc.emoji,
            color: sc.color,
            kind: sc.kind,
          };
          await saveCustomMoneyCategories([...customCatsRef.current, newCat]);
          finalDraft = { ...txDraft, category: newCat.id };
        }
      }
      const targetId = autoSavedTxIdRef.current || uuid();
      const updated = buildTxEntry(targetId, finalDraft);
      const exists = expensesRef.current.some((e) => e.id === targetId);
      const nextExpenses = exists
        ? expensesRef.current.map((e) => (e.id === targetId ? updated : e))
        : [updated, ...expensesRef.current];
      await saveExpenses(nextExpenses);
      if (finalDraft.tags.length > 0) {
        const merged = normalizeMoneyTags([...moneyTagsRef.current, ...finalDraft.tags]);
        if (merged.length !== moneyTagsRef.current.length) {
          await saveMoneyTags(merged);
        }
      }
      pendingSuggestedCatRef.current = null;
      toast(`Saved ${formatMoney(amt, defaultCurrency)} to Spend`);
      await handleDismiss();
    } catch (err: any) {
      toast(String(err?.message || 'Failed to save transaction'));
    } finally {
      setSaving(false);
    }
  }

  function handleSwitchMode(nextMode: 'spend' | 'saves' | 'chats') {
    if (destMode === 'spend' && nextMode !== 'spend' && autoSavedTxIdRef.current) {
      removeAutoSavedTx().catch(() => {});
    }
    setDestMode(nextMode);
    if (nextMode === 'saves') {
      setStatus('note');
      setTargetSearch('');
    } else if (nextMode === 'chats') {
      setStatus('pending');
      setTargetSearch('');
    }
  }

  async function handleCreateFolder() {
    if (!newFolderName.trim() || creatingFolder) return;
    setCreatingFolder(true);
    try {
      const created = await createProject({
        name: newFolderName.trim(),
        icon: '🔖',
        color: '#0ea5e9',
        isFolder: true,
      });
      setSelectedProjectId(created.id);
      setNewFolderName('');
      setNewFolderOpen(false);
      toast(`Created folder "${created.name}"`);
    } catch (err: any) {
      toast(String(err?.message || 'Could not create folder'));
    } finally {
      setCreatingFolder(false);
    }
  }

  async function handleSave() {
    if (!text.trim() && images.length === 0) {
      toast('Add a note or image before saving');
      return;
    }
    if (!selectedProjectId) {
      toast(destMode === 'saves' ? 'Select or create a folder first' : 'Select a chat project first');
      return;
    }
    setSaving(true);
    try {
      const effectiveStatus: TaskStatus = destMode === 'saves' ? 'note' : status;
      if (images.length > 0) {
        for (let i = 0; i < images.length; i++) {
          const img = images[i];
          await sendMessage(selectedProjectId, {
            content: i === 0 ? text.trim() : '',
            status: effectiveStatus,
            attachmentUri: img.uri,
            attachmentName: img.name,
            attachmentMime: img.mime,
            attachmentSize: img.size,
          });
        }
      } else if (text.trim()) {
        await sendMessage(selectedProjectId, { content: text.trim(), status: effectiveStatus });
      }
      toast(
        destMode === 'saves'
          ? 'Saved to your Saves folder'
          : images.length > 1
            ? `Saved ${images.length} photos to chat`
            : 'Saved to reminder chat'
      );
      const target = selectedProjectId;
      setImages([]);
      clearPendingShare();
      if (destMode === 'chats') {
        onOpenProject(target);
      }
    } catch (err: any) {
      toast(String(err?.message || 'Failed to save shared item'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <ThemedBottomSheet
      visible
      palette={palette}
      onClose={handleDismiss}
      title={
        destMode === 'spend'
          ? autoSavedTxId
            ? 'Added to SelfSpace'
            : 'Add to Spend'
          : 'Save to SelfSpace'
      }
      maxHeightClass="max-h-[92%]"
      headerRight={
        <Pressable onPress={handleDismiss} hitSlop={8}>
          <X size={20} color={palette.textSecondary} />
        </Pressable>
      }
    >
      <View className="p-4" style={{ flexShrink: 1 }}>
        {/* 3-Tab Destination Switcher: Spend | Saves | Chats */}
        <View
          style={{
            backgroundColor: palette.bgInputField,
            borderColor: palette.borderSubtle,
            borderWidth: 1,
          }}
          className="flex-row p-1 rounded-2xl mb-3 gap-1"
        >
          <Pressable
            onPress={() => handleSwitchMode('spend')}
            style={{ backgroundColor: destMode === 'spend' ? '#F59E0B' : 'transparent' }}
            className="flex-1 flex-row items-center justify-center gap-1 py-2.5 rounded-xl"
          >
            <Wallet size={14} color={destMode === 'spend' ? '#1C1917' : palette.textSecondary} />
            <Text style={{ color: destMode === 'spend' ? '#1C1917' : palette.textSecondary }} className="text-xs font-bold">
              Spend
            </Text>
          </Pressable>
          <Pressable
            onPress={() => handleSwitchMode('saves')}
            style={{ backgroundColor: destMode === 'saves' ? '#0284c7' : 'transparent' }}
            className="flex-1 flex-row items-center justify-center gap-1 py-2.5 rounded-xl"
          >
            <Bookmark size={14} color={destMode === 'saves' ? '#fff' : palette.textSecondary} />
            <Text style={{ color: destMode === 'saves' ? '#fff' : palette.textSecondary }} className="text-xs font-bold">
              Saves ({saveFolders.length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => handleSwitchMode('chats')}
            style={{ backgroundColor: destMode === 'chats' ? palette.accent : 'transparent' }}
            className="flex-1 flex-row items-center justify-center gap-1 py-2.5 rounded-xl"
          >
            <NotebookPen size={14} color={destMode === 'chats' ? palette.accentFg : palette.textSecondary} />
            <Text style={{ color: destMode === 'chats' ? palette.accentFg : palette.textSecondary }} className="text-xs font-bold">
              Notes ({chatProjects.length})
            </Text>
          </Pressable>
        </View>

        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          style={{ flexShrink: 1 }}
          contentContainerStyle={{ paddingBottom: 8 }}
        >
          {destMode === 'spend' ? (
            <AboutMoneySpendBody
              palette={palette}
              isLight={isLight}
              thumbnailUri={images[0]?.uri || null}
              isAutoAdded={Boolean(autoSavedTxId)}
              scanning={scanningReceipt}
              draft={txDraft}
              currency={defaultCurrency}
              moneyAccounts={moneyAccounts}
              customMoneyCategories={customMoneyCategories}
              moneySubcategories={moneySubcategories}
              moneyTags={moneyTags}
              expenses={expenses}
              onChange={(patch) => {
                if (patch.category !== undefined) {
                  userPickedCategoryRef.current = true;
                }
                setTxDraft((prev) => ({ ...prev, ...patch }));
              }}
              onAddNewCategory={(label, kind) => {
                const clean = label.trim().slice(0, 28);
                if (!clean) return null;
                const existing = customCatsRef.current.find(
                  (c) => c.kind === kind && c.label.trim().toLowerCase() === clean.toLowerCase()
                );
                if (existing) {
                  userPickedCategoryRef.current = true;
                  return existing.id;
                }
                const newCat = {
                  id: `custom_${uuid().slice(0, 8)}`,
                  label: clean,
                  emoji: kind === 'income' ? '💰' : '🏷️',
                  color: kind === 'income' ? '#10b981' : '#f59e0b',
                  kind,
                };
                userPickedCategoryRef.current = true;
                saveCustomMoneyCategories([...customCatsRef.current, newCat]).catch(() => {});
                toast(`Added category: ${newCat.label}`);
                return newCat.id;
              }}
              onAddNewTag={(tag) => {
                saveMoneyTags(normalizeMoneyTags([...moneyTagsRef.current, tag])).catch(() => {});
              }}
              onUndoOrCancel={autoSavedTxId ? handleUndoReceipt : handleDismiss}
              onDoneOrSave={handleDoneSpend}
              undoLabel={autoSavedTxId ? 'Undo' : 'Cancel'}
              doneLabel={autoSavedTxId ? 'Done' : 'Save'}
              saving={saving}
            />
          ) : (
            <>
              {loadingFiles ? (
                <View className="py-4 flex-row items-center gap-2">
                  <ActivityIndicator size="small" color={palette.accent} />
                  <Text style={{ color: palette.textSecondary }} className="text-xs">
                    {scanningReceipt ? 'Scanning payment receipt…' : 'Compressing shared images…'}
                  </Text>
                </View>
              ) : images.length > 0 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-3">
                  <View className="flex-row gap-2">
                    {images.map((img, i) => (
                      <View key={`${img.uri}-${i}`} className="relative">
                        <Image
                          source={{ uri: img.uri }}
                          style={{ width: 92, height: 92, borderRadius: 12 }}
                          resizeMode="cover"
                        />
                        <Pressable
                          onPress={() => setImages((prev) => prev.filter((_, idx) => idx !== i))}
                          style={{ position: 'absolute', top: 4, right: 4, backgroundColor: 'rgba(0,0,0,0.68)' }}
                          className="w-5 h-5 rounded-full items-center justify-center"
                          accessibilityLabel="Remove image"
                        >
                          <X size={12} color="#fff" />
                        </Pressable>
                        {img.size > 0 ? (
                          <View
                            style={{ position: 'absolute', bottom: 4, left: 4, backgroundColor: 'rgba(0,0,0,0.68)' }}
                            className="px-1.5 py-0.5 rounded-md"
                          >
                            <Text className="text-white text-[9px] font-semibold">
                              {formatBytes(img.size)}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    ))}
                  </View>
                </ScrollView>
              ) : null}

              <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold mb-1">
                {destMode === 'saves' ? 'Link / Note for Later' : 'Reminder / Task Note'}
              </Text>
              <TextInput
                value={text}
                onChangeText={setText}
                multiline
                placeholder={
                  destMode === 'saves'
                    ? 'Add a note about this link, reel, or item…'
                    : 'Add reminder or task note…'
                }
                placeholderTextColor={palette.textMuted}
                style={{
                  backgroundColor: palette.bgInputField,
                  color: palette.textPrimary,
                  borderColor: palette.borderSubtle,
                  borderWidth: 1,
                  minHeight: 70,
                  textAlignVertical: 'top',
                }}
                className="rounded-xl p-3 text-sm mb-3"
              />

              {destMode === 'chats' ? (
                <>
                  <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold mb-1.5">
                    Status Tag
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-3">
                    <View className="flex-row gap-1.5">
                      {STATUS_STICKERS.filter((s) => ['pending', 'working', 'due', 'note'].includes(s.id)).map(
                        (st) => {
                          const active = status === st.id;
                          return (
                            <Pressable
                              key={st.id}
                              onPress={() => setStatus(st.id)}
                              style={{
                                backgroundColor: active
                                  ? isLight
                                    ? st.lightBg
                                    : st.darkBg
                                  : palette.bgActive,
                                borderColor: active ? st.dotColor : 'transparent',
                                borderWidth: 1,
                              }}
                              className="flex-row items-center gap-1 px-2.5 py-1.5 rounded-full"
                            >
                              <Text className="text-xs">{st.emoji}</Text>
                              <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                                {st.shortLabel}
                              </Text>
                            </Pressable>
                          );
                        }
                      )}
                    </View>
                  </ScrollView>
                </>
              ) : null}

              <View className="flex-row items-center justify-between mb-1.5">
                <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold">
                  {destMode === 'saves' ? 'Choose Folder' : 'Choose Chat Project'}
                </Text>
                {destMode === 'saves' ? (
                  <Pressable
                    onPress={() => setNewFolderOpen((v) => !v)}
                    className="flex-row items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/15"
                  >
                    <FolderPlus size={12} color={palette.fgSky} />
                    <Text style={{ color: palette.fgSky }} className="text-[11px] font-bold">
                      New Folder
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              {destMode === 'saves' && newFolderOpen ? (
                <View className="flex-row items-center gap-2 mb-2.5">
                  <TextInput
                    value={newFolderName}
                    onChangeText={setNewFolderName}
                    onSubmitEditing={handleCreateFolder}
                    placeholder="e.g. Shopping, Reels, Watch Later"
                    placeholderTextColor={palette.textMuted}
                    autoFocus
                    style={{
                      backgroundColor: palette.bgInputField,
                      color: palette.textPrimary,
                      borderColor: palette.fgSky,
                      borderWidth: 1,
                      flex: 1,
                    }}
                    className="rounded-xl px-3 py-2 text-xs"
                  />
                  <Pressable
                    onPress={handleCreateFolder}
                    disabled={creatingFolder}
                    style={{ backgroundColor: '#0284c7' }}
                    className="w-9 h-9 rounded-xl items-center justify-center"
                  >
                    <Plus size={16} color="#fff" strokeWidth={2.5} />
                  </Pressable>
                </View>
              ) : null}

              {rawTargets.length > 4 ? (
                <View
                  style={{
                    backgroundColor: palette.bgInputField,
                    borderColor: palette.borderSubtle,
                    borderWidth: 1,
                  }}
                  className="flex-row items-center gap-2 px-3 py-1.5 rounded-xl mb-2"
                >
                  <Search size={14} color={palette.textMuted} />
                  <TextInput
                    value={targetSearch}
                    onChangeText={setTargetSearch}
                    placeholder={destMode === 'saves' ? 'Filter folders…' : 'Filter projects…'}
                    placeholderTextColor={palette.textMuted}
                    style={{ color: palette.textPrimary, flex: 1, fontSize: 12, paddingVertical: 4 }}
                  />
                </View>
              ) : null}

              <View className="gap-1.5 mb-4">
                {visibleTargets.length === 0 ? (
                  <View
                    style={{
                      backgroundColor: palette.bgHeader,
                      borderColor: palette.borderSubtle,
                      borderWidth: 1,
                    }}
                    className="p-3 rounded-xl items-center"
                  >
                    <Text style={{ color: palette.textMuted }} className="text-xs text-center">
                      {destMode === 'saves'
                        ? 'No matching folders — tap "New Folder" above to create one.'
                        : 'No matching chat projects.'}
                    </Text>
                  </View>
                ) : (
                  visibleTargets.map((p) => {
                    const active = selectedProjectId === p.id;
                    const activeColor = destMode === 'saves' ? '#0ea5e9' : palette.accent;
                    const cat = p.category_id ? catMap.get(p.category_id) : null;
                    return (
                      <Pressable
                        key={p.id}
                        onPress={() => setSelectedProjectId(p.id)}
                        style={{
                          backgroundColor: active ? `${activeColor}22` : palette.bgHeader,
                          borderColor: active ? activeColor : palette.borderSubtle,
                          borderWidth: 1,
                        }}
                        className="flex-row items-center gap-2.5 p-2.5 rounded-xl"
                      >
                        <Text className="text-lg">{p.icon || (destMode === 'saves' ? '🔖' : '📁')}</Text>
                        <View className="flex-1 min-w-0">
                          <Text style={{ color: palette.textPrimary }} className="text-sm font-semibold" numberOfLines={1}>
                            {p.name}
                          </Text>
                          {cat ? (
                            <Text style={{ color: palette.textMuted }} className="text-[10px]" numberOfLines={1}>
                              {cat.icon || '📂'} {cat.name}
                            </Text>
                          ) : null}
                        </View>
                        {active ? <Check size={16} color={activeColor} strokeWidth={2.5} /> : null}
                      </Pressable>
                    );
                  })
                )}
              </View>

              <Pressable
                onPress={handleSave}
                disabled={!canSave}
                style={{
                  backgroundColor: destMode === 'saves' ? '#0284c7' : palette.accent,
                  opacity: canSave ? 1 : 0.55,
                }}
                className="py-3.5 rounded-xl items-center justify-center mb-2"
              >
                <Text style={{ color: destMode === 'saves' ? '#fff' : palette.accentFg }} className="text-sm font-bold">
                  {saving
                    ? 'Saving…'
                    : destMode === 'saves'
                      ? 'Save to Folder'
                      : 'Save to Chat'}
                </Text>
              </Pressable>
            </>
          )}
          <View className="h-3" />
        </ScrollView>
      </View>
    </ThemedBottomSheet>
  );
}
