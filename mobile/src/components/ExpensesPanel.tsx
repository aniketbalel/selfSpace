import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  Settings,
  Trash2,
  Wallet,
  X,
} from 'lucide-react-native';
import type { ThemePalette } from '../lib/constants';
import { uuid } from '../lib/helpers';
import {
  ACCOUNT_GROUP_COLORS,
  ACCOUNT_TYPES,
  CURRENCIES,
  computeAccountBalances,
  defaultGroupIdForAccountType,
  formatDateGroupLabel,
  formatDisplayTime12h,
  formatMoney,
  formatMonthLabel,
  getAllAccountGroups,
  getAllMoneyCategories,
  getMoneyCategoryMeta,
  groupMoneyAccounts,
  nowTimeKey,
  parseExpenseFromText,
  resolveAccountGroupId,
  shiftMonthKey,
  todayDateKey,
  type AccountType,
  type CurrencySymbol,
  type ExpenseEntry,
  type MoneyAccount,
  type MoneyAccountGroup,
  type MoneyCategory,
  type MoneyTxType,
} from '../lib/superFeatures';
import type { Message, Project } from '../lib/types';
import { AmountKeypad } from './AmountKeypad';
import { ThemedActionSheet, ThemedConfirmModal } from './ThemedSheet';

interface ExpensesPanelProps {
  expenses: ExpenseEntry[];
  moneyAccounts: MoneyAccount[];
  moneyAccountGroups: MoneyAccountGroup[];
  customMoneyCategories: MoneyCategory[];
  moneySubcategories: Record<string, string[]>;
  defaultCurrency: CurrencySymbol;
  messages: Message[];
  projects: Project[];
  palette: ThemePalette;
  isLight: boolean;
  bottomInset: number;
  settingsOpen: boolean;
  onCloseSettings: () => void;
  onOpenSettings: () => void;
  onSaveExpenses: (next: ExpenseEntry[]) => Promise<void> | void;
  onSaveAccounts: (next: MoneyAccount[]) => Promise<void> | void;
  onSaveAccountGroups: (next: MoneyAccountGroup[]) => Promise<void> | void;
  onSaveCustomCategories: (next: MoneyCategory[]) => Promise<void> | void;
  onSaveSubcategories: (next: Record<string, string[]>) => Promise<void> | void;
  onSaveDefaultCurrency: (next: CurrencySymbol) => Promise<void> | void;
  onToast: (msg: string) => void;
}

const ACCOUNT_PRESETS: {
  name: string;
  icon: string;
  type: AccountType;
  groupId: string;
  color: string;
}[] = [
  { name: 'Cash', icon: '💵', type: 'cash', groupId: 'cash', color: '#10b981' },
  { name: 'Bank Account', icon: '🏦', type: 'bank', groupId: 'bank', color: '#38bdf8' },
  { name: 'UPI / Wallet', icon: '📱', type: 'wallet', groupId: 'cash', color: '#a78bfa' },
  { name: 'Credit Card', icon: '💳', type: 'card', groupId: 'card', color: '#f59e0b' },
];

const GROUP_EMOJIS = ['🗂️', '🏦', '💳', '💵', '📈', '🏠', '💼', '🎯', '🪙', '📦', '🚗', '🎓'];
const CAT_EMOJIS = ['🏷️', '☕', '🎓', '🎮', '✈️', '🏠', '📱', '🐕', '💼', '🎁', '📈', '💡'];

export function ExpensesPanel({
  expenses,
  moneyAccounts,
  moneyAccountGroups,
  customMoneyCategories,
  moneySubcategories,
  defaultCurrency,
  messages,
  projects,
  palette,
  isLight,
  bottomInset,
  settingsOpen,
  onCloseSettings,
  onOpenSettings,
  onSaveExpenses,
  onSaveAccounts,
  onSaveAccountGroups,
  onSaveCustomCategories,
  onSaveSubcategories,
  onSaveDefaultCurrency,
  onToast,
}: ExpensesPanelProps) {
  const insets = useSafeAreaInsets();
  const currentMonthKey = todayDateKey().slice(0, 7);
  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey);
  const [typeFilter, setTypeFilter] = useState<'all' | MoneyTxType>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [pickerMode, setPickerMode] = useState<null | 'account' | 'toAccount' | 'category' | 'subcategory' | 'subcatTarget'>(null);
  const [txType, setTxType] = useState<MoneyTxType>('expense');
  const [txAmount, setTxAmount] = useState('');
  const [txTitle, setTxTitle] = useState('');
  const [txCategory, setTxCategory] = useState('food');
  const [txSubcategory, setTxSubcategory] = useState('');
  const [txAccountId, setTxAccountId] = useState<string>('');
  const [txToAccountId, setTxToAccountId] = useState<string>('');
  const [txDate, setTxDate] = useState(() => todayDateKey());
  const [txTime, setTxTime] = useState(() => nowTimeKey());
  const [subCatTargetId, setSubCatTargetId] = useState('food');
  const [subCatInput, setSubCatInput] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<ExpenseEntry | null>(null);

  // Spend Settings state
  const [settingsTab, setSettingsTab] = useState<'accounts' | 'groups' | 'categories' | 'currency'>('accounts');
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<AccountType>('bank');
  const [accGroupId, setAccGroupId] = useState<string>('bank');
  const [accOpening, setAccOpening] = useState('');
  const [groupName, setGroupName] = useState('');
  const [groupEmoji, setGroupEmoji] = useState('📈');
  const [groupColor, setGroupColor] = useState(ACCOUNT_GROUP_COLORS[0]);
  const [movingAccount, setMovingAccount] = useState<MoneyAccount | null>(null);
  const [catLabel, setCatLabel] = useState('');
  const [catKind, setCatKind] = useState<'expense' | 'income'>('expense');
  const [catEmoji, setCatEmoji] = useState('🏷️');

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects]);
  const accountMap = useMemo(() => new Map(moneyAccounts.map((a) => [a.id, a])), [moneyAccounts]);

  // Combine ledger entries + auto-parsed currency chat messages (zero duplicate DB rows)
  const combined = useMemo<ExpenseEntry[]>(() => {
    const manual = expenses.map((e) => ({ ...e, type: e.type || ('expense' as MoneyTxType) }));
    const fromChats: ExpenseEntry[] = [];
    for (const m of messages) {
      if (!m.content || m.type === 'voice') continue;
      if (/https?:\/\//i.test(m.content)) continue;
      const parsed = parseExpenseFromText(
        m.content,
        m.created_at?.slice(0, 10) || todayDateKey(),
        defaultCurrency
      );
      if (parsed) {
        fromChats.push({
          id: `msg_${m.id}`,
          ...parsed,
          createdAt: m.created_at,
          fromMessageId: m.id,
          projectName: projectMap.get(m.project_id) || undefined,
        });
      }
    }
    return [...manual, ...fromChats].sort((a, b) =>
      String(b.createdAt).localeCompare(String(a.createdAt))
    );
  }, [expenses, messages, projectMap, defaultCurrency]);

  const balances = useMemo(
    () => computeAccountBalances(moneyAccounts, expenses),
    [moneyAccounts, expenses]
  );
  const allAccountGroups = useMemo(
    () => getAllAccountGroups(moneyAccountGroups),
    [moneyAccountGroups]
  );
  const groupedAccounts = useMemo(
    () => groupMoneyAccounts(moneyAccounts, moneyAccountGroups, balances),
    [moneyAccounts, moneyAccountGroups, balances]
  );
  const nonEmptyAccountGroups = useMemo(
    () => groupedAccounts.filter((b) => b.accounts.length > 0),
    [groupedAccounts]
  );
  const totalBalance = useMemo(
    () => moneyAccounts.reduce((sum, a) => sum + (balances[a.id] ?? 0), 0),
    [moneyAccounts, balances]
  );

  const today = todayDateKey();
  const monthEntries = useMemo(
    () => combined.filter((e) => String(e.date || '').startsWith(selectedMonth)),
    [combined, selectedMonth]
  );

  const monthStats = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const e of monthEntries) {
      const t = e.type || 'expense';
      if (t === 'income') income += e.amount;
      else if (t === 'expense') expense += e.amount;
    }
    return { income, expense, net: income - expense };
  }, [monthEntries]);

  const filtered = useMemo(() => {
    return monthEntries.filter((e) => {
      const t = e.type || 'expense';
      if (typeFilter !== 'all' && t !== typeFilter) return false;
      if (accountFilter !== 'all' && e.accountId !== accountFilter && e.toAccountId !== accountFilter) {
        return false;
      }
      return true;
    });
  }, [monthEntries, typeFilter, accountFilter]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, ExpenseEntry[]>();
    for (const item of filtered) {
      const key = item.date || today;
      const arr = map.get(key) || [];
      arr.push(item);
      map.set(key, arr);
    }
    return Array.from(map.entries())
      .sort((a, b) => String(b[0]).localeCompare(String(a[0])))
      .map(([dateKey, items]) => {
        const sortedItems = [...items].sort((a, b) =>
          String(b.createdAt).localeCompare(String(a.createdAt))
        );
        let dayNet = 0;
        for (const it of sortedItems) {
          const k = it.type || 'expense';
          if (k === 'income') dayNet += it.amount;
          else if (k === 'expense') dayNet -= it.amount;
        }
        return { dateKey, items: sortedItems, dayNet };
      });
  }, [filtered, today]);

  const activeCategories = useMemo(
    () => getAllMoneyCategories(customMoneyCategories, txType === 'income' ? 'income' : 'expense'),
    [customMoneyCategories, txType]
  );
  const allCategoriesList = useMemo(
    () => [
      ...getAllMoneyCategories(customMoneyCategories, 'expense'),
      ...getAllMoneyCategories(customMoneyCategories, 'income'),
    ],
    [customMoneyCategories]
  );
  const availableSubcats = useMemo(
    () => (txType !== 'transfer' ? moneySubcategories[txCategory] || [] : []),
    [moneySubcategories, txCategory, txType]
  );

  function openAddModal(nextType: MoneyTxType = 'expense') {
    setTxType(nextType);
    setTxAmount('');
    setTxTitle('');
    setTxCategory(nextType === 'income' ? 'salary' : 'food');
    setTxSubcategory('');
    setTxAccountId(moneyAccounts[0]?.id || '');
    setTxToAccountId(moneyAccounts[1]?.id || '');
    setTxDate(selectedMonth === currentMonthKey ? todayDateKey() : `${selectedMonth}-01`);
    setTxTime(nowTimeKey());
    setKeypadOpen(false);
    setPickerMode(null);
    setTxModalOpen(true);
  }

  async function handleSaveTx() {
    const amt = Number(txAmount.replace(/,/g, ''));
    if (!Number.isFinite(amt) || amt <= 0) {
      setKeypadOpen(true);
      onToast('Enter a valid amount');
      return;
    }
    if (txType === 'transfer') {
      if (!txAccountId || !txToAccountId || txAccountId === txToAccountId) {
        onToast('Pick two different accounts for transfer');
        return;
      }
    }
    const entry: ExpenseEntry = {
      id: uuid(),
      type: txType,
      title:
        txTitle.trim() ||
        (txType === 'transfer'
          ? `${accountMap.get(txAccountId)?.name || 'From'} → ${accountMap.get(txToAccountId)?.name || 'To'}`
          : txSubcategory
            ? `${getMoneyCategoryMeta(txCategory, customMoneyCategories).label} · ${txSubcategory}`
            : getMoneyCategoryMeta(txCategory, customMoneyCategories).label),
      amount: Math.round(amt * 100) / 100,
      currency: defaultCurrency,
      category: txType === 'transfer' ? 'transfer' : txCategory,
      ...(txType !== 'transfer' && txSubcategory ? { subcategory: txSubcategory } : {}),
      ...(txAccountId ? { accountId: txAccountId } : {}),
      ...(txType === 'transfer' && txToAccountId ? { toAccountId: txToAccountId } : {}),
      date: /^\d{4}-\d{2}-\d{2}$/.test(txDate) ? txDate : todayDateKey(),
      ...(typeof txTime === 'string' && /^\d{2}:\d{2}$/.test(txTime) ? { time: txTime } : {}),
      createdAt: new Date().toISOString(),
    };
    await onSaveExpenses([entry, ...expenses]);
    setKeypadOpen(false);
    setTxModalOpen(false);
    onToast(
      txType === 'income'
        ? `Added income ${formatMoney(amt, defaultCurrency)}`
        : txType === 'transfer'
          ? `Transferred ${formatMoney(amt, defaultCurrency)}`
          : `Added expense ${formatMoney(amt, defaultCurrency)}`
    );
  }

  async function handleAddAccount(preset?: {
    name: string;
    icon: string;
    type: AccountType;
    groupId: string;
    color: string;
  }) {
    const name = preset ? preset.name : accName.trim();
    if (!name) {
      onToast('Enter an account name');
      return;
    }
    const typeVal = preset ? preset.type : accType;
    const groupVal = preset
      ? preset.groupId || defaultGroupIdForAccountType(typeVal)
      : accGroupId || defaultGroupIdForAccountType(typeVal);
    const meta = ACCOUNT_TYPES.find((t) => t.id === typeVal) || ACCOUNT_TYPES[0];
    const nextAcc: MoneyAccount = {
      id: uuid(),
      name,
      icon: preset ? preset.icon : meta.emoji,
      color: preset ? preset.color : meta.color,
      type: typeVal,
      groupId: groupVal,
      openingBalance: preset ? 0 : Number(accOpening.replace(/,/g, '')) || 0,
    };
    await onSaveAccounts([...moneyAccounts, nextAcc]);
    setAccName('');
    setAccOpening('');
    onToast(`Added account "${name}"`);
  }

  async function handleAddGroup() {
    const name = groupName.trim();
    if (!name) {
      onToast('Enter a group name');
      return;
    }
    const id = `grp_${uuid().slice(0, 8)}`;
    const nextGroup: MoneyAccountGroup = {
      id,
      name,
      icon: groupEmoji,
      color: groupColor,
      isDefault: false,
    };
    await onSaveAccountGroups([...moneyAccountGroups, nextGroup]);
    setAccGroupId(id);
    setGroupName('');
    onToast(`Added group "${name}"`);
  }

  async function handleDeleteGroup(group: MoneyAccountGroup) {
    await onSaveAccountGroups(moneyAccountGroups.filter((g) => g.id !== group.id));
    if (moneyAccounts.some((a) => a.groupId === group.id)) {
      await onSaveAccounts(
        moneyAccounts.map((a) =>
          a.groupId === group.id ? { ...a, groupId: defaultGroupIdForAccountType(a.type) } : a
        )
      );
    }
    if (accGroupId === group.id) setAccGroupId('bank');
    onToast(`Deleted group "${group.name}"`);
  }

  async function handleAddCategory() {
    if (!catLabel.trim()) {
      onToast('Enter a category name');
      return;
    }
    const nextCat: MoneyCategory = {
      id: `custom_${uuid().slice(0, 8)}`,
      label: catLabel.trim(),
      emoji: catEmoji,
      color: catKind === 'income' ? '#10b981' : '#f59e0b',
      kind: catKind,
    };
    await onSaveCustomCategories([...customMoneyCategories, nextCat]);
    setCatLabel('');
    onToast(`Added ${catKind} category`);
  }

  async function handleAddSubcategory() {
    const val = subCatInput.trim().slice(0, 28);
    if (!val || !subCatTargetId) {
      onToast('Enter a subcategory name');
      return;
    }
    const prevList = moneySubcategories[subCatTargetId] || [];
    if (prevList.some((x) => x.toLowerCase() === val.toLowerCase())) {
      setSubCatInput('');
      return;
    }
    await onSaveSubcategories({
      ...moneySubcategories,
      [subCatTargetId]: [...prevList, val],
    });
    setSubCatInput('');
    onToast(`Added "${val}"`);
  }

  async function handleDeleteSubcategory(catId: string, subName: string) {
    const nextList = (moneySubcategories[catId] || []).filter((x) => x !== subName);
    const nextMap = { ...moneySubcategories };
    if (nextList.length > 0) nextMap[catId] = nextList;
    else delete nextMap[catId];
    await onSaveSubcategories(nextMap);
  }

  return (
    <View style={{ flex: 1, backgroundColor: palette.bgApp }}>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: Math.max(bottomInset, 16) + 84,
          gap: 10,
        }}
      >
        {/* Month Switcher + One-Row Income / Expense / Total Card */}
        <View
          style={{
            backgroundColor: isLight ? '#FFFFFF' : '#161D19',
            borderColor: palette.borderSubtle,
            borderWidth: 1,
          }}
          className="rounded-2xl p-3 gap-2.5"
        >
          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-row items-center gap-0.5">
              <Pressable
                onPress={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
                hitSlop={8}
                className="w-7 h-7 rounded-full items-center justify-center"
                accessibilityLabel="Previous month"
              >
                <ChevronLeft size={18} color={palette.textSecondary} />
              </Pressable>
              <Pressable onPress={() => setSelectedMonth(currentMonthKey)} hitSlop={6}>
                <Text style={{ color: palette.textPrimary }} className="text-[13px] font-bold px-1.5">
                  {formatMonthLabel(selectedMonth)}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}
                hitSlop={8}
                className="w-7 h-7 rounded-full items-center justify-center"
                accessibilityLabel="Next month"
              >
                <ChevronRight size={18} color={palette.textSecondary} />
              </Pressable>
            </View>
            <View className="flex-row items-center gap-2">
              {moneyAccounts.length > 0 ? (
                <View className="flex-row items-center gap-1">
                  <Wallet size={12} color="#F59E0B" />
                  <Text
                    style={{ color: palette.textMuted, fontVariant: ['tabular-nums'] }}
                    className="text-[11px] font-semibold"
                  >
                    {formatMoney(totalBalance, defaultCurrency)}
                  </Text>
                </View>
              ) : null}
              <Pressable
                onPress={onOpenSettings}
                style={{ backgroundColor: palette.bgHover, borderColor: palette.borderSubtle, borderWidth: 1 }}
                className="w-8 h-8 rounded-full items-center justify-center"
                accessibilityLabel="Spend settings"
              >
                <Settings size={15} color={palette.textSecondary} />
              </Pressable>
            </View>
          </View>

          <View className="flex-row gap-1.5">
            <View
              style={{ backgroundColor: isLight ? '#EEF6EE' : '#1A211D' }}
              className="flex-1 rounded-xl px-2 py-2 items-center"
            >
              <Text style={{ color: palette.textMuted }} className="text-[10px] font-semibold">
                Income
              </Text>
              <Text
                style={{ color: '#10b981', fontVariant: ['tabular-nums'] }}
                className="text-[12.5px] font-bold mt-0.5"
                numberOfLines={1}
              >
                +{formatMoney(monthStats.income, defaultCurrency)}
              </Text>
            </View>
            <View
              style={{ backgroundColor: isLight ? '#FFF1F2' : '#24181A' }}
              className="flex-1 rounded-xl px-2 py-2 items-center"
            >
              <Text style={{ color: palette.textMuted }} className="text-[10px] font-semibold">
                Expense
              </Text>
              <Text
                style={{ color: isLight ? '#DC2626' : '#FB7185', fontVariant: ['tabular-nums'] }}
                className="text-[12.5px] font-bold mt-0.5"
                numberOfLines={1}
              >
                -{formatMoney(monthStats.expense, defaultCurrency)}
              </Text>
            </View>
            <View
              style={{
                backgroundColor: isLight ? '#F4F8F4' : '#141B17',
                borderColor: palette.borderSubtle,
                borderWidth: 1,
              }}
              className="flex-1 rounded-xl px-2 py-2 items-center"
            >
              <Text style={{ color: palette.textMuted }} className="text-[10px] font-semibold">
                Total
              </Text>
              <Text
                style={{
                  color: monthStats.net < 0 ? (isLight ? '#DC2626' : '#FB7185') : palette.textPrimary,
                  fontVariant: ['tabular-nums'],
                }}
                className="text-[12.5px] font-bold mt-0.5"
                numberOfLines={1}
              >
                {formatMoney(monthStats.net, defaultCurrency)}
              </Text>
            </View>
          </View>
        </View>

        {/* Grouped Accounts Overview */}
        {nonEmptyAccountGroups.length > 0 ? (
          <View
            style={{
              backgroundColor: isLight ? '#FFFFFF' : '#161D19',
              borderColor: palette.borderSubtle,
              borderWidth: 1,
            }}
            className="rounded-2xl p-3 gap-2.5"
          >
            <View className="flex-row items-center justify-between">
              <Pressable
                onPress={() => setAccountFilter('all')}
                style={{
                  backgroundColor: accountFilter === 'all' ? 'rgba(245,158,11,0.2)' : 'transparent',
                  borderColor: accountFilter === 'all' ? '#F59E0B' : 'transparent',
                  borderWidth: 1,
                }}
                className="px-2.5 py-0.5 rounded-full"
              >
                <Text
                  style={{ color: accountFilter === 'all' ? (isLight ? '#B45309' : '#FBBF24') : palette.textSecondary }}
                  className="text-[11px] font-bold"
                >
                  All Accounts
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setSettingsTab('groups');
                  onOpenSettings();
                }}
                hitSlop={8}
              >
                <Text style={{ color: palette.fgSky }} className="text-[11px] font-semibold">
                  Manage Groups
                </Text>
              </Pressable>
            </View>

            <View className="gap-2">
              {nonEmptyAccountGroups.map(({ group, accounts, totalBalance: grpTotal }) => (
                <View key={group.id} className="gap-1.5">
                  <View className="flex-row items-center justify-between px-0.5">
                    <Text
                      style={{ color: palette.textMuted }}
                      className="text-[10px] font-bold uppercase tracking-wide"
                    >
                      {group.icon} {group.name}
                    </Text>
                    <Text
                      style={{ color: palette.textSecondary, fontVariant: ['tabular-nums'] }}
                      className="text-[10px] font-bold"
                    >
                      {formatMoney(grpTotal, defaultCurrency)}
                    </Text>
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View className="flex-row gap-2">
                      {accounts.map((acc) => {
                        const active = accountFilter === acc.id;
                        const bal = balances[acc.id] ?? 0;
                        return (
                          <Pressable
                            key={acc.id}
                            onPress={() => setAccountFilter(active ? 'all' : acc.id)}
                            style={{
                              backgroundColor: active ? `${acc.color}22` : isLight ? '#F4F8F4' : '#1A211D',
                              borderColor: active ? acc.color : palette.borderSubtle,
                              borderWidth: 1,
                            }}
                            className="px-3 py-2 rounded-xl min-w-[108px]"
                          >
                            <Text
                              style={{ color: palette.textSecondary }}
                              className="text-[11px] font-semibold"
                              numberOfLines={1}
                            >
                              {acc.icon} {acc.name}
                            </Text>
                            <Text
                              style={{ color: palette.textPrimary, fontVariant: ['tabular-nums'] }}
                              className="text-[12px] font-bold mt-0.5"
                            >
                              {formatMoney(bal, defaultCurrency)}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </ScrollView>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {/* Type Filter Pills */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View className="flex-row gap-1.5 py-0.5">
            {(
              [
                { id: 'all', label: `All (${monthEntries.length})` },
                { id: 'expense', label: 'Expense' },
                { id: 'income', label: 'Income' },
                { id: 'transfer', label: 'Transfer' },
              ] as const
            ).map((f) => {
              const active = typeFilter === f.id;
              return (
                <Pressable
                  key={f.id}
                  onPress={() => setTypeFilter(f.id)}
                  style={{
                    backgroundColor: active ? 'rgba(245,158,11,0.2)' : palette.bgHover,
                    borderColor: active ? '#F59E0B' : palette.borderSubtle,
                    borderWidth: 1,
                  }}
                  className="px-3 py-1 rounded-full"
                >
                  <Text
                    style={{ color: active ? (isLight ? '#B45309' : '#FBBF24') : palette.textSecondary }}
                    className="text-[11px] font-semibold"
                  >
                    {f.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>

        {/* Date-Grouped Transactions List */}
        {groupedByDate.length === 0 ? (
          <View className="items-center justify-center py-12 px-8">
            <Text className="text-4xl mb-2">💸</Text>
            <Text style={{ color: palette.textPrimary }} className="text-base font-bold">
              No transactions in {formatMonthLabel(selectedMonth)}
            </Text>
            <Text style={{ color: palette.textSecondary }} className="text-xs text-center mt-1">
              Tap the + button below to add an Expense, Income, or Transfer.
            </Text>
          </View>
        ) : (
          <View className="gap-3">
            {groupedByDate.map(({ dateKey, items, dayNet }) => (
              <View key={dateKey} className="gap-1.5">
                <View className="flex-row items-center justify-between px-1">
                  <Text
                    style={{ color: palette.textMuted }}
                    className="text-[11px] font-bold uppercase tracking-wide"
                  >
                    {formatDateGroupLabel(dateKey, today)}
                  </Text>
                  <Text
                    style={{
                      color:
                        dayNet > 0
                          ? '#10b981'
                          : dayNet < 0
                            ? isLight
                              ? '#DC2626'
                              : '#FB7185'
                            : palette.textMuted,
                      fontVariant: ['tabular-nums'],
                    }}
                    className="text-[11px] font-bold"
                  >
                    {dayNet > 0 ? '+' : ''}
                    {formatMoney(dayNet, defaultCurrency)}
                  </Text>
                </View>
                {items.map((item) => {
                  const txKind = item.type || 'expense';
                  const cat =
                    txKind === 'transfer'
                      ? { emoji: '🔁', label: 'Transfer', color: '#38bdf8' }
                      : getMoneyCategoryMeta(item.category, customMoneyCategories);
                  const acc = item.accountId ? accountMap.get(item.accountId) : null;
                  const toAcc = item.toAccountId ? accountMap.get(item.toAccountId) : null;
                  const amtColor =
                    txKind === 'income'
                      ? '#10b981'
                      : txKind === 'transfer'
                        ? palette.fgSky
                        : isLight
                          ? '#DC2626'
                          : '#FB7185';
                  const prefix = txKind === 'income' ? '+' : txKind === 'transfer' ? '' : '-';
                  return (
                    <View
                      key={item.id}
                      style={{
                        backgroundColor: isLight ? '#FFFFFF' : '#1A211D',
                        borderColor: palette.borderSubtle,
                        borderWidth: 1,
                      }}
                      className="rounded-2xl px-3.5 py-3 flex-row items-center justify-between gap-2"
                    >
                      <View className="flex-row items-center gap-3 flex-1 min-w-0">
                        <View
                          style={{ backgroundColor: `${cat.color}22` }}
                          className="w-10 h-10 rounded-full items-center justify-center shrink-0"
                        >
                          <Text className="text-lg">{cat.emoji}</Text>
                        </View>
                        <View className="flex-1 min-w-0">
                          <Text style={{ color: palette.textPrimary }} className="text-[14px] font-semibold" numberOfLines={1}>
                            {item.title}
                          </Text>
                          <Text style={{ color: palette.textMuted }} className="text-[11px]" numberOfLines={1}>
                            {cat.label}
                            {txKind !== 'transfer' && item.subcategory ? ` › ${item.subcategory}` : ''}
                            {acc ? (txKind === 'transfer' && toAcc ? ` · ${acc.name} → ${toAcc.name}` : ` · ${acc.name}`) : ''}
                            {formatDisplayTime12h(item.time, item.createdAt)
                              ? ` · ${formatDisplayTime12h(item.time, item.createdAt)}`
                              : ''}
                          </Text>
                        </View>
                      </View>
                      <View className="flex-row items-center gap-2 shrink-0">
                        <Text style={{ color: amtColor, fontVariant: ['tabular-nums'] }} className="text-[14px] font-bold">
                          {prefix}
                          {formatMoney(item.amount, item.currency)}
                        </Text>
                        {!item.fromMessageId ? (
                          <Pressable onPress={() => setConfirmDelete(item)} hitSlop={8} className="p-1">
                            <Trash2 size={14} color={palette.textMuted} />
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* WhatsApp-Style Single Floating + Button for Spend */}
      <Pressable
        onPress={() => openAddModal('expense')}
        accessibilityLabel="Add transaction"
        style={({ pressed }) => ({
          position: 'absolute',
          right: 18,
          bottom: Math.max(bottomInset, 16) + 14,
          width: 56,
          height: 56,
          borderRadius: 16,
          backgroundColor: '#F59E0B',
          alignItems: 'center',
          justifyContent: 'center',
          transform: [{ scale: pressed ? 0.94 : 1 }],
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.32,
          shadowRadius: 8,
          elevation: 7,
        })}
      >
        <Plus size={26} color="#1C1917" strokeWidth={2.5} />
      </Pressable>

      {/* Add Transaction Modal */}
      <Modal
        visible={txModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setKeypadOpen(false);
          setTxModalOpen(false);
        }}
      >
        <KeyboardAvoidingView behavior="padding" className="flex-1 justify-end bg-black/60">
          <View
            style={{
              backgroundColor: palette.bgModal,
              borderColor: palette.borderSubtle,
              borderTopWidth: 1,
              paddingBottom: Math.max(insets.bottom, 16),
            }}
            className="rounded-t-3xl max-h-[88%]"
          >
            <View className="flex-row items-center justify-between px-4 py-3.5 border-b border-slate-500/20">
              <Text style={{ color: palette.textPrimary }} className="text-base font-bold capitalize">
                Add {txType}
              </Text>
              <Pressable
                onPress={() => {
                  setKeypadOpen(false);
                  setTxModalOpen(false);
                }}
                hitSlop={8}
              >
                <X size={20} color={palette.textSecondary} />
              </Pressable>
            </View>
            <ScrollView className="p-4" keyboardShouldPersistTaps="handled">
              {/* Type Tabs */}
              <View className="flex-row gap-1.5 mb-3">
                {(['expense', 'income', 'transfer'] as MoneyTxType[]).map((t) => (
                  <Pressable
                    key={t}
                    onPress={() => {
                      setTxType(t);
                      setTxSubcategory('');
                      if (t === 'income') setTxCategory('salary');
                      if (t === 'expense') setTxCategory('food');
                    }}
                    style={{
                      backgroundColor:
                        txType === t
                          ? t === 'income'
                            ? '#10b981'
                            : t === 'transfer'
                              ? '#0284c7'
                              : '#e11d48'
                          : palette.bgHover,
                    }}
                    className="flex-1 py-2 rounded-xl items-center"
                  >
                    <Text style={{ color: txType === t ? '#fff' : palette.textSecondary }} className="text-xs font-bold capitalize">
                      {t}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {/* Amount tap box — opens bottom-docked in-app keypad */}
              <Pressable
                onPress={() => setKeypadOpen(true)}
                style={{
                  backgroundColor: palette.bgInputField,
                  borderColor: keypadOpen ? palette.accent : palette.borderSubtle,
                  borderWidth: 1,
                }}
                className="rounded-xl px-3.5 py-3 flex-row items-center justify-between mb-3"
              >
                <Text style={{ color: palette.textMuted }} className="text-xs font-semibold">
                  Amount (tap for keypad)
                </Text>
                <Text
                  style={{ color: palette.textPrimary, fontVariant: ['tabular-nums'] }}
                  className="text-xl font-bold"
                >
                  {defaultCurrency}
                  {txAmount || '0'}
                </Text>
              </Pressable>

              {/* Date & Time */}
              <View className="flex-row gap-2 mb-3">
                <View style={{ flex: 1 }}>
                  <Text style={{ color: palette.textSecondary }} className="text-[11px] font-semibold mb-1">
                    Date
                  </Text>
                  <TextInput
                    value={txDate}
                    onFocus={() => setKeypadOpen(false)}
                    onChangeText={setTxDate}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={palette.textMuted}
                    style={{
                      backgroundColor: palette.bgInputField,
                      color: palette.textPrimary,
                      borderColor: palette.borderSubtle,
                      borderWidth: 1,
                      fontVariant: ['tabular-nums'],
                    }}
                    className="rounded-xl px-3 py-2 text-xs font-semibold"
                  />
                </View>
                <View style={{ width: 108 }}>
                  <Text style={{ color: palette.textSecondary }} className="text-[11px] font-semibold mb-1">
                    Time
                  </Text>
                  <TextInput
                    value={txTime}
                    onFocus={() => setKeypadOpen(false)}
                    onChangeText={setTxTime}
                    placeholder="HH:mm"
                    placeholderTextColor={palette.textMuted}
                    style={{
                      backgroundColor: palette.bgInputField,
                      color: palette.textPrimary,
                      borderColor: palette.borderSubtle,
                      borderWidth: 1,
                      fontVariant: ['tabular-nums'],
                    }}
                    className="rounded-xl px-3 py-2 text-xs font-semibold"
                  />
                </View>
              </View>

              {/* Account Dropdown(s) — ALWAYS shown */}
              <View className="gap-2 mb-3">
                <View>
                  <View className="flex-row items-center justify-between mb-1">
                    <Text style={{ color: palette.textSecondary }} className="text-[11px] font-semibold">
                      {txType === 'income'
                        ? 'Account (Deposit To)'
                        : txType === 'transfer'
                          ? 'From Account'
                          : 'Account (Paid From)'}
                    </Text>
                    <Pressable
                      onPress={() => {
                        setKeypadOpen(false);
                        setTxModalOpen(false);
                        setSettingsTab('accounts');
                        onOpenSettings();
                      }}
                      hitSlop={8}
                    >
                      <Text style={{ color: palette.fgSky }} className="text-[11px] font-semibold">
                        + Add Account
                      </Text>
                    </Pressable>
                  </View>
                  <Pressable
                    onPress={() => {
                      setKeypadOpen(false);
                      if (moneyAccounts.length === 0) {
                        setTxModalOpen(false);
                        setSettingsTab('accounts');
                        onOpenSettings();
                        return;
                      }
                      setPickerMode('account');
                    }}
                    style={{
                      backgroundColor: palette.bgInputField,
                      borderColor: palette.borderSubtle,
                      borderWidth: 1,
                    }}
                    className="rounded-xl px-3.5 py-2.5 flex-row items-center justify-between"
                  >
                    <Text
                      style={{ color: txAccountId && accountMap.get(txAccountId) ? palette.textPrimary : palette.textMuted }}
                      className="text-sm font-medium flex-1"
                      numberOfLines={1}
                    >
                      {txAccountId && accountMap.get(txAccountId)
                        ? `${accountMap.get(txAccountId)!.icon} ${accountMap.get(txAccountId)!.name}`
                        : moneyAccounts.length === 0
                          ? 'No accounts yet — tap to add'
                          : 'Select account'}
                    </Text>
                    <ChevronDown size={16} color={palette.textMuted} />
                  </Pressable>
                </View>

                {txType === 'transfer' ? (
                  <View>
                    <Text style={{ color: palette.textSecondary }} className="text-[11px] font-semibold mb-1">
                      To Account
                    </Text>
                    <Pressable
                      onPress={() => {
                        setKeypadOpen(false);
                        if (moneyAccounts.length < 2) {
                          setTxModalOpen(false);
                          setSettingsTab('accounts');
                          onOpenSettings();
                          return;
                        }
                        setPickerMode('toAccount');
                      }}
                      style={{
                        backgroundColor: palette.bgInputField,
                        borderColor: palette.borderSubtle,
                        borderWidth: 1,
                      }}
                      className="rounded-xl px-3.5 py-2.5 flex-row items-center justify-between"
                    >
                      <Text
                        style={{ color: txToAccountId && accountMap.get(txToAccountId) ? palette.textPrimary : palette.textMuted }}
                        className="text-sm font-medium flex-1"
                        numberOfLines={1}
                      >
                        {txToAccountId && accountMap.get(txToAccountId)
                          ? `${accountMap.get(txToAccountId)!.icon} ${accountMap.get(txToAccountId)!.name}`
                          : moneyAccounts.length < 2
                            ? 'Add at least 2 accounts first'
                            : 'Select destination account'}
                      </Text>
                      <ChevronDown size={16} color={palette.textMuted} />
                    </Pressable>
                  </View>
                ) : null}
              </View>

              {/* Category & Optional Subcategory Dropdowns (Expense & Income ONLY) */}
              {txType !== 'transfer' ? (
                <View className="gap-2 mb-3">
                  <View>
                    <View className="flex-row items-center justify-between mb-1">
                      <Text style={{ color: palette.textSecondary }} className="text-[11px] font-semibold">
                        Category
                      </Text>
                      <Pressable
                        onPress={() => {
                          setKeypadOpen(false);
                          setTxModalOpen(false);
                          setSettingsTab('categories');
                          onOpenSettings();
                        }}
                        hitSlop={8}
                      >
                        <Text style={{ color: palette.fgSky }} className="text-[11px] font-semibold">
                          Manage
                        </Text>
                      </Pressable>
                    </View>
                    <Pressable
                      onPress={() => {
                        setKeypadOpen(false);
                        setPickerMode('category');
                      }}
                      style={{
                        backgroundColor: palette.bgInputField,
                        borderColor: palette.borderSubtle,
                        borderWidth: 1,
                      }}
                      className="rounded-xl px-3.5 py-2.5 flex-row items-center justify-between"
                    >
                      <Text style={{ color: palette.textPrimary }} className="text-sm font-medium" numberOfLines={1}>
                        {(() => {
                          const cat = getMoneyCategoryMeta(txCategory, customMoneyCategories);
                          return `${cat.emoji} ${cat.label}`;
                        })()}
                      </Text>
                      <ChevronDown size={16} color={palette.textMuted} />
                    </Pressable>
                  </View>

                  {availableSubcats.length > 0 ? (
                    <View>
                      <Text style={{ color: palette.textSecondary }} className="text-[11px] font-semibold mb-1">
                        Subcategory (optional)
                      </Text>
                      <Pressable
                        onPress={() => {
                          setKeypadOpen(false);
                          setPickerMode('subcategory');
                        }}
                        style={{
                          backgroundColor: palette.bgInputField,
                          borderColor: palette.borderSubtle,
                          borderWidth: 1,
                        }}
                        className="rounded-xl px-3.5 py-2.5 flex-row items-center justify-between"
                      >
                        <Text
                          style={{ color: txSubcategory ? palette.textPrimary : palette.textMuted }}
                          className="text-sm font-medium"
                          numberOfLines={1}
                        >
                          {txSubcategory || 'None (optional)'}
                        </Text>
                        <ChevronDown size={16} color={palette.textMuted} />
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              ) : null}

              <View className="mb-3">
                <Text style={{ color: palette.textSecondary }} className="text-[11px] font-semibold mb-1">
                  Note (optional)
                </Text>
                <TextInput
                  value={txTitle}
                  onFocus={() => setKeypadOpen(false)}
                  onChangeText={setTxTitle}
                  placeholder={txType === 'transfer' ? 'e.g. ATM withdrawal' : 'e.g. Lunch, Salary'}
                  placeholderTextColor={palette.textMuted}
                  style={{
                    backgroundColor: palette.bgInputField,
                    color: palette.textPrimary,
                    borderColor: palette.borderSubtle,
                    borderWidth: 1,
                  }}
                  className="rounded-xl px-3.5 py-2 text-sm"
                />
              </View>

              <Pressable
                onPress={handleSaveTx}
                style={{
                  backgroundColor:
                    txType === 'income' ? '#10b981' : txType === 'transfer' ? '#0284c7' : '#e11d48',
                }}
                className="py-3.5 rounded-2xl items-center mb-2"
              >
                <Text className="text-white text-sm font-bold capitalize">Save {txType}</Text>
              </Pressable>
            </ScrollView>
          </View>

          {/* Bottom-Docked In-App Amount Keypad / Calculator Overlay */}
          {keypadOpen ? (
            <Pressable
              onPress={() => setKeypadOpen(false)}
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: 0,
                bottom: 0,
                justifyContent: 'flex-end',
                backgroundColor: 'rgba(0,0,0,0.35)',
              }}
            >
              <Pressable
                onPress={(e) => e.stopPropagation?.()}
                style={{ paddingHorizontal: 10, paddingBottom: Math.max(insets.bottom, 10) }}
              >
                <AmountKeypad
                  value={txAmount}
                  currency={defaultCurrency}
                  palette={palette}
                  isLight={isLight}
                  onChange={setTxAmount}
                  onDone={() => setKeypadOpen(false)}
                />
              </Pressable>
            </Pressable>
          ) : null}
        </KeyboardAvoidingView>
      </Modal>

      {/* Dedicated Spend Settings Modal */}
      <Modal visible={settingsOpen} transparent animationType="slide" onRequestClose={onCloseSettings}>
        <KeyboardAvoidingView behavior="padding" className="flex-1 justify-end bg-black/60">
          <View
            style={{
              backgroundColor: palette.bgModal,
              borderColor: palette.borderSubtle,
              borderTopWidth: 1,
              paddingBottom: Math.max(insets.bottom, 16),
            }}
            className="rounded-t-3xl max-h-[90%]"
          >
            <View className="flex-row items-center justify-between px-4 py-3.5 border-b border-slate-500/20">
              <Text style={{ color: palette.textPrimary }} className="text-base font-bold">
                Spend Settings
              </Text>
              <Pressable onPress={onCloseSettings} hitSlop={8}>
                <X size={20} color={palette.textSecondary} />
              </Pressable>
            </View>

            <View className="flex-row gap-1.5 px-4 pt-3 pb-2">
              {(
                [
                  { id: 'accounts', label: 'Accounts' },
                  { id: 'groups', label: 'Groups' },
                  { id: 'categories', label: 'Categories' },
                  { id: 'currency', label: 'Currency' },
                ] as const
              ).map((t) => (
                <Pressable
                  key={t.id}
                  onPress={() => setSettingsTab(t.id)}
                  style={{
                    backgroundColor: settingsTab === t.id ? '#F59E0B' : palette.bgHover,
                  }}
                  className="flex-1 py-2 rounded-xl items-center"
                >
                  <Text style={{ color: settingsTab === t.id ? '#1C1917' : palette.textSecondary }} className="text-[11px] font-bold">
                    {t.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <ScrollView className="px-4 py-2" keyboardShouldPersistTaps="handled">
              {settingsTab === 'accounts' ? (
                <View className="gap-3 pb-6">
                  <Text style={{ color: palette.textMuted }} className="text-xs">
                    Quick add your banks, cash, wallets, or cards:
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View className="flex-row gap-1.5">
                      {ACCOUNT_PRESETS.map((pr) => (
                        <Pressable
                          key={pr.name}
                          onPress={() => handleAddAccount(pr)}
                          style={{ backgroundColor: palette.bgHover, borderColor: palette.borderSubtle, borderWidth: 1 }}
                          className="flex-row items-center gap-1.5 px-3 py-1.5 rounded-full"
                        >
                          <Text>{pr.icon}</Text>
                          <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                            + {pr.name}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </ScrollView>

                  <View
                    style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
                    className="gap-2 p-3 rounded-2xl"
                  >
                    <TextInput
                      value={accName}
                      onChangeText={setAccName}
                      placeholder="Account name (e.g. HDFC Bank, ICICI Card)"
                      placeholderTextColor={palette.textMuted}
                      style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary, borderColor: palette.borderSubtle, borderWidth: 1 }}
                      className="rounded-xl px-3.5 py-2.5 text-sm"
                    />
                    <View className="flex-row gap-1.5">
                      {ACCOUNT_TYPES.map((at) => (
                        <Pressable
                          key={at.id}
                          onPress={() => {
                            setAccType(at.id);
                            setAccGroupId(defaultGroupIdForAccountType(at.id));
                          }}
                          style={{
                            backgroundColor: accType === at.id ? `${at.color}28` : palette.bgHover,
                            borderColor: accType === at.id ? at.color : palette.borderSubtle,
                            borderWidth: 1,
                          }}
                          className="flex-1 py-2 rounded-xl items-center"
                        >
                          <Text className="text-sm">{at.emoji}</Text>
                          <Text style={{ color: palette.textSecondary }} className="text-[10px] font-semibold">
                            {at.label.split(' ')[0]}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                    <View className="gap-1.5">
                      <View className="flex-row items-center justify-between">
                        <Text style={{ color: palette.textMuted }} className="text-[11px] font-semibold">
                          Group
                        </Text>
                        <Pressable onPress={() => setSettingsTab('groups')} hitSlop={8}>
                          <Text style={{ color: palette.fgSky }} className="text-[11px] font-semibold">
                            + New Group
                          </Text>
                        </Pressable>
                      </View>
                      <View className="flex-row flex-wrap gap-1.5">
                        {allAccountGroups.map((g) => {
                          const active = accGroupId === g.id;
                          return (
                            <Pressable
                              key={g.id}
                              onPress={() => setAccGroupId(g.id)}
                              style={{
                                backgroundColor: active ? `${g.color}28` : palette.bgHover,
                                borderColor: active ? g.color : palette.borderSubtle,
                                borderWidth: 1,
                              }}
                              className="px-2.5 py-1 rounded-full"
                            >
                              <Text style={{ color: palette.textPrimary }} className="text-[11px] font-semibold">
                                {g.icon} {g.name}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                    <View className="flex-row gap-2">
                      <TextInput
                        value={accOpening}
                        onChangeText={setAccOpening}
                        keyboardType="decimal-pad"
                        placeholder={`Opening balance (${defaultCurrency}0)`}
                        placeholderTextColor={palette.textMuted}
                        style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary, borderColor: palette.borderSubtle, borderWidth: 1, flex: 1 }}
                        className="rounded-xl px-3.5 py-2.5 text-sm"
                      />
                      <Pressable
                        onPress={() => handleAddAccount()}
                        style={{ backgroundColor: palette.accent }}
                        className="px-4 rounded-xl items-center justify-center flex-row gap-1"
                      >
                        <Plus size={16} color="#fff" />
                        <Text className="text-white text-xs font-bold">Add</Text>
                      </Pressable>
                    </View>
                  </View>

                  <View className="gap-2.5 mt-1">
                    {nonEmptyAccountGroups.length === 0 ? (
                      <Text style={{ color: palette.textMuted }} className="text-xs text-center py-4">
                        No accounts yet. Add your banks, credit cards, or cash above.
                      </Text>
                    ) : (
                      nonEmptyAccountGroups.map(({ group, accounts, totalBalance: grpTotal }) => (
                        <View key={group.id} className="gap-1.5">
                          <View className="flex-row items-center justify-between px-1">
                            <Text style={{ color: palette.textMuted }} className="text-[10px] font-bold uppercase tracking-wide">
                              {group.icon} {group.name} ({accounts.length})
                            </Text>
                            <Text style={{ color: palette.textSecondary, fontVariant: ['tabular-nums'] }} className="text-[10px] font-bold">
                              {formatMoney(grpTotal, defaultCurrency)}
                            </Text>
                          </View>
                          {accounts.map((acc) => (
                            <View
                              key={acc.id}
                              style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
                              className="flex-row items-center justify-between px-3 py-2.5 rounded-xl gap-2"
                            >
                              <View className="flex-row items-center gap-2.5 flex-1 min-w-0">
                                <Text className="text-lg">{acc.icon}</Text>
                                <View className="flex-1 min-w-0">
                                  <Text style={{ color: palette.textPrimary }} className="text-sm font-semibold" numberOfLines={1}>
                                    {acc.name}
                                  </Text>
                                  <Text style={{ color: palette.textMuted, fontVariant: ['tabular-nums'] }} className="text-[11px]">
                                    Balance: {formatMoney(balances[acc.id] ?? 0, defaultCurrency)}
                                  </Text>
                                </View>
                              </View>
                              <View className="flex-row items-center gap-1.5 shrink-0">
                                <Pressable
                                  onPress={() => setMovingAccount(acc)}
                                  style={{ backgroundColor: palette.bgHover, borderColor: palette.borderSubtle, borderWidth: 1 }}
                                  className="px-2 py-1 rounded-lg"
                                >
                                  <Text style={{ color: palette.fgSky }} className="text-[10px] font-semibold">
                                    Move Group
                                  </Text>
                                </Pressable>
                                <Pressable
                                  onPress={() => onSaveAccounts(moneyAccounts.filter((x) => x.id !== acc.id))}
                                  hitSlop={8}
                                  className="p-1"
                                >
                                  <Trash2 size={16} color="#fb7185" />
                                </Pressable>
                              </View>
                            </View>
                          ))}
                        </View>
                      ))
                    )}
                  </View>
                </View>
              ) : settingsTab === 'groups' ? (
                <View className="gap-3 pb-6">
                  <Text style={{ color: palette.textMuted }} className="text-xs">
                    Organize banks, credit cards, cash, wallets, or add custom groups like Investments &amp; Loans.
                  </Text>
                  <View
                    style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
                    className="gap-2.5 p-3 rounded-2xl"
                  >
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      <View className="flex-row gap-1.5">
                        {GROUP_EMOJIS.map((em) => (
                          <Pressable
                            key={em}
                            onPress={() => setGroupEmoji(em)}
                            style={{
                              backgroundColor: groupEmoji === em ? 'rgba(16,185,129,0.22)' : palette.bgHover,
                              borderColor: groupEmoji === em ? palette.accent : 'transparent',
                              borderWidth: 1.5,
                            }}
                            className="w-8 h-8 rounded-xl items-center justify-center"
                          >
                            <Text className="text-base">{em}</Text>
                          </Pressable>
                        ))}
                      </View>
                    </ScrollView>
                    <View className="flex-row items-center gap-2">
                      {ACCOUNT_GROUP_COLORS.map((col) => (
                        <Pressable
                          key={col}
                          onPress={() => setGroupColor(col)}
                          style={{
                            backgroundColor: col,
                            borderWidth: groupColor === col ? 2 : 0,
                            borderColor: '#ffffff',
                          }}
                          className="w-6 h-6 rounded-full"
                        />
                      ))}
                    </View>
                    <View className="flex-row gap-2">
                      <TextInput
                        value={groupName}
                        onChangeText={setGroupName}
                        placeholder="New group (e.g. Investments, Business)"
                        placeholderTextColor={palette.textMuted}
                        style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary, borderColor: palette.borderSubtle, borderWidth: 1, flex: 1 }}
                        className="rounded-xl px-3.5 py-2.5 text-sm"
                      />
                      <Pressable
                        onPress={handleAddGroup}
                        style={{ backgroundColor: palette.accent }}
                        className="px-4 rounded-xl items-center justify-center"
                      >
                        <Text className="text-white text-xs font-bold">Add</Text>
                      </Pressable>
                    </View>
                  </View>

                  <View className="gap-1.5">
                    {groupedAccounts.map(({ group, accounts, totalBalance: grpTotal }) => (
                      <View
                        key={group.id}
                        style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
                        className="flex-row items-center justify-between px-3 py-2.5 rounded-xl gap-2"
                      >
                        <View className="flex-row items-center gap-2.5 flex-1 min-w-0">
                          <View
                            style={{ backgroundColor: `${group.color}24` }}
                            className="w-9 h-9 rounded-xl items-center justify-center shrink-0"
                          >
                            <Text className="text-lg">{group.icon}</Text>
                          </View>
                          <View className="flex-1 min-w-0">
                            <View className="flex-row items-center gap-1.5">
                              <Text style={{ color: palette.textPrimary }} className="text-sm font-semibold" numberOfLines={1}>
                                {group.name}
                              </Text>
                              {group.isDefault ? (
                                <View style={{ backgroundColor: palette.bgHover }} className="px-1.5 py-0.5 rounded-full">
                                  <Text style={{ color: palette.textMuted }} className="text-[9px] font-semibold">
                                    Default
                                  </Text>
                                </View>
                              ) : null}
                            </View>
                            <Text style={{ color: palette.textMuted, fontVariant: ['tabular-nums'] }} className="text-[11px]">
                              {accounts.length} {accounts.length === 1 ? 'account' : 'accounts'} · {formatMoney(grpTotal, defaultCurrency)}
                            </Text>
                          </View>
                        </View>
                        {!group.isDefault ? (
                          <Pressable onPress={() => handleDeleteGroup(group)} hitSlop={8} className="p-1">
                            <Trash2 size={16} color="#fb7185" />
                          </Pressable>
                        ) : null}
                      </View>
                    ))}
                  </View>
                </View>
              ) : settingsTab === 'categories' ? (
                <View className="gap-3 pb-6">
                  <View className="flex-row gap-1.5">
                    {(['expense', 'income'] as const).map((k) => (
                      <Pressable
                        key={k}
                        onPress={() => setCatKind(k)}
                        style={{ backgroundColor: catKind === k ? (k === 'income' ? '#10b981' : '#e11d48') : palette.bgHover }}
                        className="flex-1 py-2 rounded-xl items-center"
                      >
                        <Text style={{ color: catKind === k ? '#fff' : palette.textSecondary }} className="text-xs font-bold capitalize">
                          {k} Category
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View className="flex-row gap-1.5">
                      {CAT_EMOJIS.map((em) => (
                        <Pressable
                          key={em}
                          onPress={() => setCatEmoji(em)}
                          style={{
                            backgroundColor: catEmoji === em ? 'rgba(16,185,129,0.22)' : palette.bgHover,
                            borderColor: catEmoji === em ? palette.accent : 'transparent',
                            borderWidth: 1.5,
                          }}
                          className="w-9 h-9 rounded-xl items-center justify-center"
                        >
                          <Text className="text-lg">{em}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </ScrollView>
                  <View className="flex-row gap-2">
                    <TextInput
                      value={catLabel}
                      onChangeText={setCatLabel}
                      placeholder={`New ${catKind} category`}
                      placeholderTextColor={palette.textMuted}
                      style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary, borderColor: palette.borderSubtle, borderWidth: 1, flex: 1 }}
                      className="rounded-xl px-3.5 py-2.5 text-sm"
                    />
                    <Pressable
                      onPress={handleAddCategory}
                      style={{ backgroundColor: palette.accent }}
                      className="px-4 rounded-xl items-center justify-center"
                    >
                      <Text className="text-white text-xs font-bold">Add</Text>
                    </Pressable>
                  </View>

                  <View className="gap-1.5 mt-1">
                    {customMoneyCategories.length === 0 ? (
                      <Text style={{ color: palette.textMuted }} className="text-xs text-center py-2">
                        No custom categories yet. Default Expense &amp; Income categories are always available.
                      </Text>
                    ) : (
                      customMoneyCategories.map((c) => (
                        <View
                          key={c.id}
                          style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
                          className="flex-row items-center justify-between px-3 py-2.5 rounded-xl"
                        >
                          <View className="flex-row items-center gap-2">
                            <Text className="text-base">{c.emoji}</Text>
                            <Text style={{ color: palette.textPrimary }} className="text-sm font-semibold">
                              {c.label}
                            </Text>
                            <Text style={{ color: palette.textMuted }} className="text-[10px] uppercase">
                              ({c.kind})
                            </Text>
                          </View>
                          <Pressable
                            onPress={() => onSaveCustomCategories(customMoneyCategories.filter((x) => x.id !== c.id))}
                            hitSlop={8}
                          >
                            <Trash2 size={16} color="#fb7185" />
                          </Pressable>
                        </View>
                      ))
                    )}
                  </View>

                  {/* Subcategories Manager */}
                  <View
                    style={{ borderTopColor: palette.borderSubtle, borderTopWidth: 1 }}
                    className="pt-3 mt-1 gap-2"
                  >
                    <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">
                      Subcategories (Optional)
                    </Text>
                    <Pressable
                      onPress={() => setPickerMode('subcatTarget')}
                      style={{
                        backgroundColor: palette.bgInputField,
                        borderColor: palette.borderSubtle,
                        borderWidth: 1,
                      }}
                      className="rounded-xl px-3.5 py-2.5 flex-row items-center justify-between"
                    >
                      <Text style={{ color: palette.textPrimary }} className="text-sm font-medium">
                        {(() => {
                          const cat = getMoneyCategoryMeta(subCatTargetId, customMoneyCategories);
                          return `${cat.emoji} ${cat.label} (${cat.kind})`;
                        })()}
                      </Text>
                      <ChevronDown size={16} color={palette.textMuted} />
                    </Pressable>
                    <View className="flex-row gap-2">
                      <TextInput
                        value={subCatInput}
                        onChangeText={setSubCatInput}
                        placeholder="Add subcategory (e.g. Dining Out, Fuel)"
                        placeholderTextColor={palette.textMuted}
                        style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary, borderColor: palette.borderSubtle, borderWidth: 1, flex: 1 }}
                        className="rounded-xl px-3.5 py-2.5 text-sm"
                      />
                      <Pressable
                        onPress={handleAddSubcategory}
                        style={{ backgroundColor: '#0284c7' }}
                        className="px-4 rounded-xl items-center justify-center"
                      >
                        <Text className="text-white text-xs font-bold">Add</Text>
                      </Pressable>
                    </View>
                    <View className="flex-row flex-wrap gap-1.5">
                      {(moneySubcategories[subCatTargetId] || []).length === 0 ? (
                        <Text style={{ color: palette.textMuted }} className="text-xs">
                          No subcategories under this category yet.
                        </Text>
                      ) : (
                        (moneySubcategories[subCatTargetId] || []).map((sub) => (
                          <View
                            key={sub}
                            style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
                            className="flex-row items-center gap-1.5 px-2.5 py-1 rounded-full"
                          >
                            <Text style={{ color: palette.textPrimary }} className="text-xs font-medium">
                              {sub}
                            </Text>
                            <Pressable onPress={() => handleDeleteSubcategory(subCatTargetId, sub)} hitSlop={6}>
                              <X size={12} color="#fb7185" />
                            </Pressable>
                          </View>
                        ))
                      )}
                    </View>
                  </View>
                </View>
              ) : (
                <View className="gap-2 pb-6">
                  <Text style={{ color: palette.textMuted }} className="text-xs mb-1">
                    Default currency for Spend &amp; Balances
                  </Text>
                  <View className="flex-row gap-2">
                    {CURRENCIES.map((cur) => (
                      <Pressable
                        key={cur}
                        onPress={() => {
                          onSaveDefaultCurrency(cur);
                          onToast(`Currency set to ${cur}`);
                        }}
                        style={{
                          backgroundColor: defaultCurrency === cur ? palette.accent : palette.bgHover,
                          borderColor: defaultCurrency === cur ? palette.accent : palette.borderSubtle,
                          borderWidth: 1,
                        }}
                        className="flex-1 py-4 rounded-2xl items-center"
                      >
                        <Text style={{ color: defaultCurrency === cur ? '#fff' : palette.textPrimary }} className="text-xl font-bold">
                          {cur}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Scrollable Themed Picker Sheet for Account / Category / Subcategory (zero Alert.alert) */}
      <ThemedActionSheet
        visible={pickerMode !== null}
        palette={palette}
        title={
          pickerMode === 'account'
            ? txType === 'income'
              ? 'Deposit To Account'
              : 'From Account'
            : pickerMode === 'toAccount'
              ? 'To Account'
              : pickerMode === 'category'
                ? 'Select Category'
                : pickerMode === 'subcategory'
                  ? 'Select Subcategory (Optional)'
                  : 'Choose Category for Subcategories'
        }
        onClose={() => setPickerMode(null)}
        actions={
          pickerMode === 'account' || pickerMode === 'toAccount'
            ? nonEmptyAccountGroups.flatMap(({ group, accounts }) =>
                accounts.map((acc) => ({
                  label: `${acc.icon} ${acc.name}`,
                  subtitle: `${group.icon} ${group.name} · ${formatMoney(balances[acc.id] ?? 0, defaultCurrency)}`,
                  accent: (pickerMode === 'account' ? txAccountId : txToAccountId) === acc.id,
                  onPress: () => {
                    if (pickerMode === 'account') setTxAccountId(acc.id);
                    else setTxToAccountId(acc.id);
                    setPickerMode(null);
                  },
                }))
              )
            : pickerMode === 'category'
              ? activeCategories.map((c) => ({
                  label: `${c.emoji} ${c.label}`,
                  accent: txCategory === c.id,
                  onPress: () => {
                    setTxCategory(c.id);
                    setTxSubcategory('');
                    setPickerMode(null);
                  },
                }))
              : pickerMode === 'subcategory'
                ? [
                    {
                      label: 'None (optional)',
                      accent: !txSubcategory,
                      onPress: () => {
                        setTxSubcategory('');
                        setPickerMode(null);
                      },
                    },
                    ...availableSubcats.map((sub) => ({
                      label: sub,
                      accent: txSubcategory === sub,
                      onPress: () => {
                        setTxSubcategory(sub);
                        setPickerMode(null);
                      },
                    })),
                  ]
                : pickerMode === 'subcatTarget'
                  ? allCategoriesList.map((c) => ({
                      label: `${c.emoji} ${c.label}`,
                      subtitle: c.kind.toUpperCase(),
                      accent: subCatTargetId === c.id,
                      onPress: () => {
                        setSubCatTargetId(c.id);
                        setPickerMode(null);
                      },
                    }))
                  : []
        }
      />

      {/* Move Account to Group Sheet (themed, zero Alert.alert) */}
      <ThemedActionSheet
        visible={movingAccount !== null}
        palette={palette}
        title={movingAccount ? `Move "${movingAccount.name}"` : 'Move Account'}
        subtitle="Select which account group it belongs to"
        onClose={() => setMovingAccount(null)}
        actions={
          movingAccount
            ? allAccountGroups.map((g) => ({
                label: `${g.icon} ${g.name}`,
                accent: resolveAccountGroupId(movingAccount, moneyAccountGroups) === g.id,
                onPress: async () => {
                  const target = movingAccount;
                  setMovingAccount(null);
                  await onSaveAccounts(
                    moneyAccounts.map((a) => (a.id === target.id ? { ...a, groupId: g.id } : a))
                  );
                  onToast(`Moved to ${g.name}`);
                },
              }))
            : []
        }
      />

      <ThemedConfirmModal
        visible={confirmDelete !== null}
        palette={palette}
        title="Delete transaction?"
        message={`Remove "${confirmDelete?.title || ''}" (${formatMoney(confirmDelete?.amount || 0, confirmDelete?.currency || defaultCurrency)})?`}
        confirmLabel="Delete"
        danger
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          const target = confirmDelete;
          setConfirmDelete(null);
          if (!target) return;
          await onSaveExpenses(expenses.filter((e) => e.id !== target.id));
          onToast('Transaction deleted');
        }}
      />
    </View>
  );
}
