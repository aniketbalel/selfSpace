import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Check, Plus, Tag, Wallet, X } from 'lucide-react-native';
import type { ThemePalette } from '../lib/constants';
import {
  formatMoney,
  formatReceiptDateTimeChip,
  getAllAvailableMoneyTags,
  getAllMoneyCategories,
  getMoneyCategoryMeta,
  nowTimeKey,
  todayDateKey,
  type CurrencySymbol,
  type ExpenseEntry,
  type MoneyAccount,
  type MoneyCategory,
} from '../lib/superFeatures';
import { AmountKeypad } from './AmountKeypad';
import { ThemedActionSheet, ThemedBottomSheet } from './ThemedSheet';

export interface AboutMoneyDraft {
  type: 'expense' | 'income';
  amount: string;
  title: string;
  category: string;
  tags: string[];
  note: string;
  accountId: string;
  date: string;
  time: string;
}

interface AboutMoneySpendBodyProps {
  palette: ThemePalette;
  isLight: boolean;
  thumbnailUri?: string | null;
  isAutoAdded?: boolean;
  scanning?: boolean;
  draft: AboutMoneyDraft;
  currency: CurrencySymbol;
  moneyAccounts: MoneyAccount[];
  customMoneyCategories: MoneyCategory[];
  moneySubcategories: Record<string, string[]>;
  moneyTags: string[];
  expenses: ExpenseEntry[];
  onChange: (patch: Partial<AboutMoneyDraft>) => void;
  onAddNewCategory?: (label: string, kind: 'expense' | 'income') => string | null;
  onAddNewTag?: (tag: string) => void;
  onUndoOrCancel: () => void;
  onDoneOrSave: () => void;
  undoLabel?: string;
  doneLabel?: string;
  saving?: boolean;
}

export function AboutMoneySpendBody({
  palette,
  isLight,
  thumbnailUri,
  isAutoAdded = false,
  scanning = false,
  draft,
  currency,
  moneyAccounts,
  customMoneyCategories,
  moneySubcategories,
  moneyTags,
  expenses,
  onChange,
  onAddNewCategory,
  onAddNewTag,
  onUndoOrCancel,
  onDoneOrSave,
  undoLabel = 'Undo',
  doneLabel = 'Done',
  saving = false,
}: AboutMoneySpendBodyProps) {
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [accountSheetOpen, setAccountSheetOpen] = useState(false);
  const [addingTag, setAddingTag] = useState(false);
  const [newTagDraft, setNewTagDraft] = useState('');
  const [addingCat, setAddingCat] = useState(false);
  const [newCatDraft, setNewCatDraft] = useState('');

  const categories = useMemo(
    () => getAllMoneyCategories(customMoneyCategories, draft.type === 'income' ? 'income' : 'expense'),
    [customMoneyCategories, draft.type]
  );
  const availableTags = useMemo(
    () =>
      getAllAvailableMoneyTags(moneyTags, moneySubcategories, [
        ...expenses,
        { id: '__draft__', title: '', amount: 0, currency, category: draft.category, date: draft.date, createdAt: '', tags: draft.tags },
      ]),
    [moneyTags, moneySubcategories, expenses, draft.tags, draft.category, draft.date, currency]
  );
  const activeCatMeta = getMoneyCategoryMeta(draft.category, customMoneyCategories);
  const nonEmiAccounts = useMemo(
    () => moneyAccounts.filter((a) => a?.type !== 'emi'),
    [moneyAccounts]
  );
  const selectedAccount = useMemo(
    () => nonEmiAccounts.find((a) => a.id === draft.accountId) || null,
    [nonEmiAccounts, draft.accountId]
  );

  function toggleTag(tag: string) {
    const exists = draft.tags.some((t) => t.toLowerCase() === tag.toLowerCase());
    const nextTags = exists
      ? draft.tags.filter((t) => t.toLowerCase() !== tag.toLowerCase())
      : [...draft.tags, tag].slice(0, 8);
    onChange({ tags: nextTags });
  }

  function commitNewCategory() {
    const clean = newCatDraft.trim().slice(0, 28);
    setNewCatDraft('');
    setAddingCat(false);
    if (!clean || !onAddNewCategory) return;
    const newId = onAddNewCategory(clean, draft.type === 'income' ? 'income' : 'expense');
    if (newId) onChange({ category: newId });
  }

  function commitNewTag() {
    const clean = newTagDraft.trim().replace(/^#+/, '').trim().slice(0, 28);
    setNewTagDraft('');
    setAddingTag(false);
    if (!clean) return;
    onAddNewTag?.(clean);
    if (!draft.tags.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      onChange({ tags: [...draft.tags, clean].slice(0, 8) });
    }
  }

  const numAmt = Number(String(draft.amount || '').replace(/,/g, '')) || 0;
  const dateChip = formatReceiptDateTimeChip(draft.date || todayDateKey(), draft.time || nowTimeKey());
  const activePillBg = isLight ? '#161D19' : '#FFFFFF';
  const activePillFg = isLight ? '#FFFFFF' : '#0E1511';

  return (
    <View className="gap-3.5">
      {/* Hero Row: Thumbnail + (Scanning OR "Added to SelfSpace" + Large Amount + Payee) */}
      <View className="flex-row items-center gap-3">
        {thumbnailUri ? (
          <Image
            source={{ uri: thumbnailUri }}
            style={{
              width: 64,
              height: 84,
              borderRadius: 14,
              borderColor: palette.borderSubtle,
              borderWidth: 1,
              backgroundColor: '#111827',
            }}
            resizeMode="cover"
          />
        ) : null}

        {scanning ? (
          <View className="flex-1 min-w-0 flex-row items-center justify-between gap-2">
            <View className="flex-1 min-w-0 gap-1">
              <Text style={{ color: palette.textPrimary }} className="text-base font-bold">
                Reading the receipt
              </Text>
              <Text style={{ color: palette.textSecondary }} className="text-xs leading-4">
                Pick a category now if you know it.
              </Text>
            </View>
            <ActivityIndicator size="small" color={palette.textSecondary} />
          </View>
        ) : (
        <View className="flex-1 min-w-0 gap-0.5">
          <View className="flex-row items-center justify-between gap-2 flex-wrap">
            <Text
              style={{ color: isAutoAdded ? palette.fgEmerald : palette.textSecondary }}
              className="text-xs font-semibold"
            >
              {isAutoAdded ? '✓ Added to SelfSpace' : 'Add to SelfSpace Spend'}
            </Text>
            <View
              style={{
                backgroundColor: palette.bgInputField,
                borderColor: palette.borderSubtle,
                borderWidth: 1,
              }}
              className="flex-row p-0.5 rounded-full"
            >
              {(['expense', 'income'] as const).map((k) => {
                const active = draft.type === k;
                return (
                  <Pressable
                    key={k}
                    onPress={() =>
                      onChange({
                        type: k,
                        category: k === 'income' ? 'salary' : 'other',
                      })
                    }
                    style={{
                      backgroundColor: active
                        ? k === 'income'
                          ? '#10b981'
                          : '#e11d48'
                        : 'transparent',
                    }}
                    className="px-2 py-0.5 rounded-full"
                  >
                    <Text
                      style={{ color: active ? '#fff' : palette.textSecondary }}
                      className="text-[10px] font-bold capitalize"
                    >
                      {k}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <Pressable onPress={() => setKeypadOpen((v) => !v)} hitSlop={4}>
            <Text
              style={{ color: palette.textPrimary, fontVariant: ['tabular-nums'] }}
              className="text-[30px] font-extrabold leading-9"
            >
              {numAmt > 0 ? formatMoney(numAmt, currency) : `${currency}0`}
            </Text>
          </Pressable>

          <TextInput
            value={draft.title}
            onChangeText={(val) => onChange({ title: val })}
            placeholder={draft.type === 'income' ? 'Received from…' : 'Paid to / Merchant…'}
            placeholderTextColor={palette.textMuted}
            style={{ color: palette.textSecondary, paddingVertical: 1, fontSize: 14, fontWeight: '500' }}
          />
          <Text style={{ color: palette.textMuted }} className="text-[11px]" numberOfLines={1}>
            {activeCatMeta.emoji} {activeCatMeta.label}
            {draft.tags.length > 0 ? ` · ${draft.tags.map((t) => `#${t}`).join(' ')}` : ''}
          </Text>
        </View>
        )}
      </View>

      {keypadOpen ? (
        <View
          style={{
            borderColor: palette.borderSubtle,
            borderWidth: 1,
            backgroundColor: palette.bgHeader,
          }}
          className="rounded-2xl p-2"
        >
          <AmountKeypad
            value={draft.amount}
            currency={currency}
            palette={palette}
            isLight={isLight}
            onChange={(val) => onChange({ amount: val })}
            onDone={() => setKeypadOpen(false)}
          />
        </View>
      ) : null}

      {/* Timestamp + Account Pills */}
      <View className="flex-row items-center gap-2 flex-wrap">
        <View
          style={{
            backgroundColor: palette.bgHover,
            borderColor: palette.borderSubtle,
            borderWidth: 1,
          }}
          className="px-3 py-1.5 rounded-full"
        >
          <Text style={{ color: palette.textPrimary, fontVariant: ['tabular-nums'] }} className="text-xs font-semibold">
            {dateChip}
          </Text>
        </View>

        <Pressable
          onPress={() => setAccountSheetOpen(true)}
          style={{
            backgroundColor: palette.bgHover,
            borderColor: palette.borderSubtle,
            borderWidth: 1,
          }}
          className="flex-row items-center gap-1.5 px-3 py-1.5 rounded-full"
        >
          {selectedAccount ? (
            <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
              {selectedAccount.icon} {selectedAccount.name}
            </Text>
          ) : (
            <>
              <Wallet size={13} color={palette.textMuted} />
              <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold">
                Account
              </Text>
            </>
          )}
        </Pressable>
      </View>

      {/* Category Chips */}
      <View className="gap-1.5">
        <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold">
          Category
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View className="flex-row gap-1.5">
            {categories.map((cat) => {
              const active = draft.category === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => onChange({ category: cat.id })}
                  style={{
                    backgroundColor: active ? activePillBg : palette.bgHover,
                    borderColor: active ? activePillBg : palette.borderSubtle,
                    borderWidth: 1,
                  }}
                  className="flex-row items-center gap-1.5 px-3.5 py-2 rounded-2xl"
                >
                  <Text className="text-xs">{cat.emoji}</Text>
                  <Text
                    style={{ color: active ? activePillFg : palette.textPrimary }}
                    className="text-xs font-bold"
                  >
                    {cat.label}
                  </Text>
                </Pressable>
              );
            })}
            {onAddNewCategory ? (
              addingCat ? (
                <TextInput
                  value={newCatDraft}
                  onChangeText={setNewCatDraft}
                  onSubmitEditing={commitNewCategory}
                  onBlur={commitNewCategory}
                  placeholder="Category name"
                  placeholderTextColor={palette.textMuted}
                  autoFocus
                  returnKeyType="done"
                  style={{
                    backgroundColor: palette.bgInputField,
                    color: palette.textPrimary,
                    borderColor: palette.accent,
                    borderWidth: 1,
                    minWidth: 112,
                  }}
                  className="px-3 py-1.5 rounded-2xl text-xs font-semibold"
                />
              ) : (
                <Pressable
                  onPress={() => setAddingCat(true)}
                  style={{
                    backgroundColor: palette.bgHover,
                    borderColor: palette.borderSubtle,
                    borderWidth: 1,
                    borderStyle: 'dashed',
                  }}
                  className="flex-row items-center gap-1 px-3 py-2 rounded-2xl"
                >
                  <Plus size={13} color={palette.textPrimary} />
                  <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                    New
                  </Text>
                </Pressable>
              )
            ) : null}
          </View>
        </ScrollView>
      </View>

      {/* Tags Chips + Inline New Tag */}
      <View className="gap-1.5">
        <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold">
          Tags
        </Text>
        <View className="flex-row flex-wrap gap-1.5">
          {availableTags.map((tag) => {
            const active = draft.tags.some((t) => t.toLowerCase() === tag.toLowerCase());
            return (
              <Pressable
                key={tag}
                onPress={() => toggleTag(tag)}
                style={{
                  backgroundColor: active ? 'rgba(16,185,129,0.2)' : palette.bgHover,
                  borderColor: active ? '#10b981' : palette.borderSubtle,
                  borderWidth: 1,
                }}
                className="flex-row items-center gap-1 px-3 py-1.5 rounded-2xl"
              >
                <Tag size={11} color={active ? palette.fgEmerald : palette.textSecondary} />
                <Text
                  style={{ color: active ? palette.fgEmerald : palette.textPrimary }}
                  className="text-xs font-semibold"
                >
                  {tag}
                </Text>
                {active ? <Check size={11} color={palette.fgEmerald} strokeWidth={3} /> : null}
              </Pressable>
            );
          })}

          {addingTag ? (
            <TextInput
              value={newTagDraft}
              onChangeText={setNewTagDraft}
              onSubmitEditing={commitNewTag}
              onBlur={commitNewTag}
              placeholder="Tag name"
              placeholderTextColor={palette.textMuted}
              autoFocus
              returnKeyType="done"
              style={{
                backgroundColor: palette.bgInputField,
                color: palette.textPrimary,
                borderColor: palette.accent,
                borderWidth: 1,
                minWidth: 100,
              }}
              className="px-3 py-1 rounded-2xl text-xs font-semibold"
            />
          ) : (
            <Pressable
              onPress={() => setAddingTag(true)}
              style={{
                backgroundColor: palette.bgHover,
                borderColor: palette.borderSubtle,
                borderWidth: 1,
                borderStyle: 'dashed',
              }}
              className="flex-row items-center gap-1 px-3 py-1.5 rounded-2xl"
            >
              <Plus size={13} color={palette.textPrimary} />
              <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                New tag
              </Text>
            </Pressable>
          )}
        </View>
      </View>

      {/* Note Input */}
      <TextInput
        value={draft.note}
        onChangeText={(val) => onChange({ note: val })}
        placeholder="Add note (optional)…"
        placeholderTextColor={palette.textMuted}
        style={{
          backgroundColor: palette.bgInputField,
          color: palette.textPrimary,
          borderColor: palette.borderSubtle,
          borderWidth: 1,
        }}
        className="rounded-xl px-3 py-2.5 text-xs"
      />

      {/* Bottom Undo | Done Pills */}
      <View className="flex-row gap-2.5 pt-1">
        <Pressable
          onPress={onUndoOrCancel}
          disabled={saving}
          style={{
            backgroundColor: palette.bgHover,
            borderColor: palette.borderSubtle,
            borderWidth: 1,
            flex: 1,
            opacity: saving ? 0.5 : 1,
          }}
          className="py-3.5 rounded-full items-center justify-center"
        >
          <Text style={{ color: palette.textPrimary }} className="text-sm font-bold">
            {undoLabel}
          </Text>
        </Pressable>
        <Pressable
          onPress={onDoneOrSave}
          disabled={saving || numAmt <= 0}
          style={{
            backgroundColor: activePillBg,
            flex: 1,
            opacity: saving || numAmt <= 0 ? 0.45 : 1,
          }}
          className="py-3.5 rounded-full items-center justify-center"
        >
          <Text style={{ color: activePillFg }} className="text-sm font-bold">
            {saving ? 'Saving…' : doneLabel}
          </Text>
        </Pressable>
      </View>

      <ThemedActionSheet
        visible={accountSheetOpen}
        palette={palette}
        title="Select Account"
        onClose={() => setAccountSheetOpen(false)}
        actions={[
          {
            label: 'No Account',
            accent: !draft.accountId,
            onPress: () => onChange({ accountId: '' }),
          },
          ...nonEmiAccounts.map((acc) => ({
            label: `${acc.icon} ${acc.name}`,
            accent: draft.accountId === acc.id,
            onPress: () => onChange({ accountId: acc.id }),
          })),
        ]}
      />
    </View>
  );
}

interface ReceiptConfirmSheetProps extends AboutMoneySpendBodyProps {
  visible: boolean;
  title?: string;
  onClose: () => void;
}

export function ReceiptConfirmSheet({
  visible,
  title = 'Payment Receipt',
  onClose,
  ...bodyProps
}: ReceiptConfirmSheetProps) {
  return (
    <ThemedBottomSheet
      visible={visible}
      palette={bodyProps.palette}
      onClose={onClose}
      title={title}
      maxHeightClass="max-h-[92%]"
      headerRight={
        <Pressable onPress={onClose} hitSlop={8}>
          <X size={20} color={bodyProps.palette.textSecondary} />
        </Pressable>
      }
    >
      <ScrollView className="p-4" style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled">
        <AboutMoneySpendBody {...bodyProps} />
        <View className="h-4" />
      </ScrollView>
    </ThemedBottomSheet>
  );
}
