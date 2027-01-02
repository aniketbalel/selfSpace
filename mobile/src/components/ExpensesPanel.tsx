import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import * as XLSX from 'xlsx';
import {
  CalendarClock,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  FileSpreadsheet,
  Landmark,
  PieChart,
  Plus,
  ReceiptText,
  ScanLine,
  Settings,
  SlidersHorizontal,
  Tag,
  Trash2,
  Upload,
  Wallet,
  X,
} from 'lucide-react-native';
import type { ThemePalette } from '../lib/constants';
import { uuid } from '../lib/helpers';
import {
  parseBackupPayload,
  shareSingleBackup,
} from '../lib/backup';
import {
  buildMoneyCsvExport,
  buildMoneyImportPlan,
  computeSpendStats,
  extractSheetRowsFromWorkbook,
  type MoneyImportPlan,
} from '../lib/moneyImport';
import { recognizeReceiptText } from '../lib/nativeBridge';
import {
  ACCOUNT_GROUP_COLORS,
  ACCOUNT_TYPES,
  CURRENCIES,
  accountTypeForGroupId,
  computeAccountBalances,
  computeCardStatementStats,
  computeEmiStats,
  computeLiquidBalance,
  defaultGroupIdForAccountType,
  formatDateGroupLabel,
  formatDisplayTime12h,
  formatMoney,
  formatMonthLabel,
  getAllAccountGroups,
  getAllAvailableMoneyTags,
  getAllMoneyCategories,
  getEffectiveEntryTags,
  getMoneyCategoryMeta,
  groupMoneyAccounts,
  normalizeMoneyTags,
  nowTimeKey,
  parseExpenseFromText,
  parsePaymentReceipt,
  resolveAccountGroupId,
  shiftMonthKey,
  todayDateKey,
  type AccountType,
  type CurrencySymbol,
  type EmiMeta,
  type ExpenseEntry,
  type MoneyAccount,
  type MoneyAccountGroup,
  type MoneyCategory,
  type MoneyTxType,
} from '../lib/superFeatures';
import type { Message, Project } from '../lib/types';
import { AmountKeypad } from './AmountKeypad';
import { ReceiptConfirmSheet, type AboutMoneyDraft } from './ReceiptConfirmSheet';
import { ThemedActionSheet, ThemedConfirmModal } from './ThemedSheet';

interface ExpensesPanelProps {
  expenses: ExpenseEntry[];
  moneyAccounts: MoneyAccount[];
  moneyAccountGroups: MoneyAccountGroup[];
  customMoneyCategories: MoneyCategory[];
  moneySubcategories: Record<string, string[]>;
  moneyTags: string[];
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
  onSaveSubcategories?: (next: Record<string, string[]>) => Promise<void> | void;
  onSaveMoneyTags: (next: string[]) => Promise<void> | void;
  onSaveDefaultCurrency: (next: CurrencySymbol) => Promise<void> | void;
  onScroll?: (e: any) => void;
  onToast: (msg: string) => void;
}

const ACCOUNT_PRESETS: {
  name: string;
  icon: string;
  type: AccountType;
  groupId: string;
  color: string;
}[] = [
  { name: 'Bank Account', icon: '🏦', type: 'bank', groupId: 'bank', color: '#38bdf8' },
  { name: 'UPI / Wallet', icon: '📱', type: 'wallet', groupId: 'cash', color: '#a78bfa' },
  { name: 'Credit Card', icon: '💳', type: 'card', groupId: 'card', color: '#f59e0b' },
  { name: 'Debit Card', icon: '🏧', type: 'debit_card', groupId: 'bank', color: '#06b6d4' },
  { name: 'Cash', icon: '💵', type: 'cash', groupId: 'cash', color: '#10b981' },
  { name: 'EMI / Loan', icon: '📅', type: 'emi', groupId: 'emi', color: '#f43f5e' },
  { name: 'Investment', icon: '📈', type: 'investment', groupId: 'investment', color: '#22c55e' },
];

const GROUP_EMOJIS = ['🗂️', '🏦', '💳', '💵', '📈', '🏠', '💼', '🎯', '🪙', '📦', '🚗', '🎓'];
const CAT_EMOJIS = ['🏷️', '☕', '🎓', '🎮', '✈️', '🏠', '📱', '🐕', '💼', '🎁', '📈', '💡'];

function ordinalDay(d: number | null) {
  if (!d || d < 1 || d > 31) return '';
  if (d % 100 >= 11 && d % 100 <= 13) return `${d}th`;
  if (d % 10 === 1) return `${d}st`;
  if (d % 10 === 2) return `${d}nd`;
  if (d % 10 === 3) return `${d}rd`;
  return `${d}th`;
}

export function ExpensesPanel({
  expenses,
  moneyAccounts,
  moneyAccountGroups,
  customMoneyCategories,
  moneySubcategories,
  moneyTags,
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
  onSaveMoneyTags,
  onSaveDefaultCurrency,
  onScroll,
  onToast,
}: ExpensesPanelProps) {
  const insets = useSafeAreaInsets();
  const currentMonthKey = todayDateKey().slice(0, 7);
  const [spendTab, setSpendTab] = useState<'transactions' | 'stats' | 'accounts' | 'more'>('transactions');
  const [statsKind, setStatsKind] = useState<'expense' | 'income'>('expense');
  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey);
  const [typeFilter, setTypeFilter] = useState<'all' | MoneyTxType>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');

  const [importingFile, setImportingFile] = useState(false);
  const [importError, setImportError] = useState('');
  const [importNotice, setImportNotice] = useState('');
  const [importPreview, setImportPreview] = useState<{
    fileName: string;
    sheetName: string;
    plan: MoneyImportPlan;
  } | null>(null);

  useEffect(() => {
    if (settingsOpen) {
      setSpendTab('more');
      onCloseSettings();
    }
  }, [settingsOpen, onCloseSettings]);

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [pickerMode, setPickerMode] = useState<null | 'account' | 'toAccount' | 'category' | 'emiFrom' | 'emiLinked'>(null);
  const [txType, setTxType] = useState<MoneyTxType>('expense');
  const [txAmount, setTxAmount] = useState('');
  const [txTitle, setTxTitle] = useState('');
  const [txNote, setTxNote] = useState('');
  const [txCategory, setTxCategory] = useState('food');
  const [txTags, setTxTags] = useState<string[]>([]);
  const [txAddingTag, setTxAddingTag] = useState(false);
  const [txNewTagDraft, setTxNewTagDraft] = useState('');
  const [txAccountId, setTxAccountId] = useState<string>('');
  const [txToAccountId, setTxToAccountId] = useState<string>('');
  const [txDate, setTxDate] = useState(() => todayDateKey());
  const [txTime, setTxTime] = useState(() => nowTimeKey());
  const [confirmDelete, setConfirmDelete] = useState<ExpenseEntry | null>(null);

  // Spend Settings state
  const [settingsTab, setSettingsTab] = useState<'accounts' | 'groups' | 'categories' | 'currency'>('accounts');
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<AccountType>('bank');
  const [accGroupId, setAccGroupId] = useState<string>('bank');
  const [accOpening, setAccOpening] = useState('');
  const [emiTotal, setEmiTotal] = useState('');
  const [emiMonthly, setEmiMonthly] = useState('');
  const [emiTenure, setEmiTenure] = useState('');
  const [emiPaidBefore, setEmiPaidBefore] = useState('');
  const [emiDueDay, setEmiDueDay] = useState('');
  const [emiStartMonth, setEmiStartMonth] = useState('');
  const [emiLinkedAccId, setEmiLinkedAccId] = useState('');
  const [cardStmtDay, setCardStmtDay] = useState('');
  const [cardDueDay, setCardDueDay] = useState('');
  const [cardLimit, setCardLimit] = useState('');

  const [groupName, setGroupName] = useState('');
  const [groupEmoji, setGroupEmoji] = useState('📈');
  const [groupColor, setGroupColor] = useState(ACCOUNT_GROUP_COLORS[0]);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [deleteAccountTarget, setDeleteAccountTarget] = useState<{ account: MoneyAccount; txCount: number } | null>(null);
  const [deleteMoveToId, setDeleteMoveToId] = useState<string>('__unlink__');
  const [deleteGroupTarget, setDeleteGroupTarget] = useState<{ group: MoneyAccountGroup; accCount: number; txCount: number } | null>(null);
  const [movingAccount, setMovingAccount] = useState<MoneyAccount | null>(null);
  const [catLabel, setCatLabel] = useState('');
  const [catKind, setCatKind] = useState<'expense' | 'income'>('expense');
  const [catEmoji, setCatEmoji] = useState('🏷️');
  const [newTagInput, setNewTagInput] = useState('');

  // Quick Pay EMI Sheet
  const [payingEmiAcc, setPayingEmiAcc] = useState<MoneyAccount | null>(null);
  const [payEmiAmount, setPayEmiAmount] = useState('');
  const [payEmiFromId, setPayEmiFromId] = useState('');
  const [payEmiCountExpense, setPayEmiCountExpense] = useState(true);
  const [payEmiNote, setPayEmiNote] = useState('');
  const [payEmiDate, setPayEmiDate] = useState(() => todayDateKey());

  // In-app Receipt Scanner / Paste Modal
  const [scanOpen, setScanOpen] = useState(false);
  const [scanPasteText, setScanPasteText] = useState('');
  const [scanThumbUri, setScanThumbUri] = useState<string | null>(null);
  const [scanningOcr, setScanningOcr] = useState(false);
  const [receiptSheetOpen, setReceiptSheetOpen] = useState(false);
  const [receiptDraft, setReceiptDraft] = useState<AboutMoneyDraft>({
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

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects]);
  const accountMap = useMemo(() => new Map(moneyAccounts.map((a) => [a.id, a])), [moneyAccounts]);
  const nonEmiAccounts = useMemo(() => moneyAccounts.filter((a) => a?.type !== 'emi'), [moneyAccounts]);
  const emiAccounts = useMemo(() => moneyAccounts.filter((a) => a?.type === 'emi'), [moneyAccounts]);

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
  const liquidBalance = useMemo(
    () => computeLiquidBalance(moneyAccounts, balances),
    [moneyAccounts, balances]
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
  const allAvailableTags = useMemo(
    () => getAllAvailableMoneyTags(moneyTags, moneySubcategories, expenses),
    [moneyTags, moneySubcategories, expenses]
  );

  const today = todayDateKey();
  const monthEntries = useMemo(
    () =>
      combined.filter((e) => {
        if (!String(e.date || '').startsWith(selectedMonth)) return false;
        if (
          accountFilter !== 'all' &&
          e.accountId !== accountFilter &&
          e.toAccountId !== accountFilter &&
          e.emiAccountId !== accountFilter
        ) {
          return false;
        }
        return true;
      }),
    [combined, selectedMonth, accountFilter]
  );

  const monthTags = useMemo(() => {
    const raw: string[] = [];
    for (const e of monthEntries) raw.push(...getEffectiveEntryTags(e));
    return normalizeMoneyTags(raw);
  }, [monthEntries]);

  const tagScopedEntries = useMemo(() => {
    if (tagFilter === 'all') return monthEntries;
    const target = tagFilter.toLowerCase();
    return monthEntries.filter((e) =>
      getEffectiveEntryTags(e).some((t) => t.toLowerCase() === target)
    );
  }, [monthEntries, tagFilter]);

  const monthStats = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const e of tagScopedEntries) {
      const t = e.type || 'expense';
      if (t === 'income') income += e.amount;
      else if (t === 'expense') expense += e.amount;
    }
    return { income, expense, net: income - expense };
  }, [tagScopedEntries]);

  const filtered = useMemo(() => {
    return tagScopedEntries.filter((e) => {
      const t = e.type || 'expense';
      if (typeFilter !== 'all' && t !== typeFilter) return false;
      return true;
    });
  }, [tagScopedEntries, typeFilter]);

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

  function openAddModal(nextType: MoneyTxType = 'expense') {
    setEditingTxId(null);
    setTxType(nextType);
    setTxAmount('');
    setTxTitle('');
    setTxNote('');
    setTxCategory(nextType === 'income' ? 'salary' : 'food');
    setTxTags([]);
    setTxAddingTag(false);
    setTxNewTagDraft('');
    setTxAccountId(nonEmiAccounts[0]?.id || moneyAccounts[0]?.id || '');
    setTxToAccountId(moneyAccounts[1]?.id || '');
    setTxDate(selectedMonth === currentMonthKey ? todayDateKey() : `${selectedMonth}-01`);
    setTxTime(nowTimeKey());
    setKeypadOpen(false);
    setPickerMode(null);
    setTxModalOpen(true);
  }

  function openEditTxModal(item: ExpenseEntry) {
    if (!item || item.fromMessageId) return;
    const kind: MoneyTxType = item.type || 'expense';
    setEditingTxId(item.id);
    setTxType(kind);
    setTxAmount(item.amount != null ? String(item.amount) : '');
    setTxTitle(item.title || '');
    setTxNote(item.note || '');
    setTxCategory(kind === 'transfer' ? 'food' : item.category || (kind === 'income' ? 'salary' : 'food'));
    setTxTags(getEffectiveEntryTags(item));
    setTxAddingTag(false);
    setTxNewTagDraft('');
    setTxAccountId(item.accountId || '');
    setTxToAccountId(item.toAccountId || '');
    setTxDate(item.date && /^\d{4}-\d{2}-\d{2}$/.test(item.date) ? item.date : todayDateKey());
    setTxTime(item.time && /^\d{2}:\d{2}$/.test(item.time) ? item.time : nowTimeKey());
    setKeypadOpen(false);
    setPickerMode(null);
    setTxModalOpen(true);
  }

  function resetAccountForm() {
    setEditingAccountId(null);
    setAccName('');
    setAccType('bank');
    setAccGroupId('bank');
    setAccOpening('');
    setEmiTotal('');
    setEmiMonthly('');
    setEmiTenure('');
    setEmiPaidBefore('');
    setEmiDueDay('');
    setEmiStartMonth('');
    setEmiLinkedAccId('');
    setCardStmtDay('');
    setCardDueDay('');
    setCardLimit('');
  }

  function startEditAccount(acc: MoneyAccount) {
    setEditingAccountId(acc.id);
    setAccName(acc.name || '');
    setAccType(acc.type || 'bank');
    setAccGroupId(resolveAccountGroupId(acc, moneyAccountGroups));
    setAccOpening(String(acc.openingBalance ?? 0));
    setEmiTotal(acc.emi?.totalAmount ? String(acc.emi.totalAmount) : '');
    setEmiMonthly(acc.emi?.monthlyEmi ? String(acc.emi.monthlyEmi) : '');
    setEmiTenure(acc.emi?.tenureMonths ? String(acc.emi.tenureMonths) : '');
    setEmiPaidBefore(acc.emi?.initialPaidMonths ? String(acc.emi.initialPaidMonths) : '');
    setEmiDueDay(acc.emi?.dueDay ? String(acc.emi.dueDay) : '');
    setEmiStartMonth(acc.emi?.startMonth || '');
    setEmiLinkedAccId(acc.emi?.linkedAccountId || '');
    setCardStmtDay(acc.cardBilling?.statementDay ? String(acc.cardBilling.statementDay) : '');
    setCardDueDay(acc.cardBilling?.dueDay ? String(acc.cardBilling.dueDay) : '');
    setCardLimit(acc.creditLimit ? String(acc.creditLimit) : '');
    setSettingsTab('accounts');
    setSpendTab('more');
  }

  async function handleSaveTx() {
    const amt = Number(txAmount.replace(/,/g, ''));
    if (!Number.isFinite(amt) || amt <= 0) {
      setKeypadOpen(true);
      onToast('Enter a valid amount');
      return;
    }
    if (txType === 'transfer' && (!txAccountId || !txToAccountId || txAccountId === txToAccountId)) {
      onToast('Pick two different accounts for transfer');
      return;
    }
    const cleanTags = normalizeMoneyTags(txTags).slice(0, 8);
    const cleanNote = txNote.trim().slice(0, 160);
    const existingTx = editingTxId ? expenses.find((x) => x.id === editingTxId) : null;
    const entry: ExpenseEntry = {
      id: existingTx ? existingTx.id : uuid(),
      type: txType,
      title:
        txTitle.trim() ||
        (txType === 'transfer'
          ? `${accountMap.get(txAccountId)?.name || 'From'} → ${accountMap.get(txToAccountId)?.name || 'To'}`
          : getMoneyCategoryMeta(txCategory, customMoneyCategories).label),
      amount: Math.round(amt * 100) / 100,
      currency: existingTx?.currency || defaultCurrency,
      category: txType === 'transfer' ? 'transfer' : txCategory,
      ...(txType !== 'transfer' && cleanTags.length > 0 ? { tags: cleanTags } : {}),
      ...(cleanNote ? { note: cleanNote } : {}),
      ...(txAccountId ? { accountId: txAccountId } : {}),
      ...(txType === 'transfer' && txToAccountId ? { toAccountId: txToAccountId } : {}),
      ...(existingTx?.emiAccountId ? { emiAccountId: existingTx.emiAccountId } : {}),
      date: /^\d{4}-\d{2}-\d{2}$/.test(txDate) ? txDate : todayDateKey(),
      ...(typeof txTime === 'string' && /^\d{2}:\d{2}$/.test(txTime) ? { time: txTime } : {}),
      createdAt: existingTx?.createdAt || new Date().toISOString(),
    };
    if (existingTx) {
      await onSaveExpenses(expenses.map((x) => (x.id === existingTx.id ? entry : x)));
    } else {
      await onSaveExpenses([entry, ...expenses]);
    }
    if (cleanTags.length > 0) {
      const merged = normalizeMoneyTags([...moneyTags, ...cleanTags]);
      if (merged.length !== moneyTags.length) await onSaveMoneyTags(merged);
    }
    setEditingTxId(null);
    setKeypadOpen(false);
    setTxModalOpen(false);
    onToast(
      existingTx
        ? `Updated ${txType} ${formatMoney(amt, entry.currency)}`
        : txType === 'income'
          ? `Added income ${formatMoney(amt, defaultCurrency)}`
          : txType === 'transfer'
            ? `Transferred ${formatMoney(amt, defaultCurrency)}`
            : `Added expense ${formatMoney(amt, defaultCurrency)}`
    );
  }

  function commitTxNewTag() {
    const clean = txNewTagDraft.trim().replace(/^#+/, '').trim().slice(0, 28);
    setTxNewTagDraft('');
    setTxAddingTag(false);
    if (!clean) return;
    if (!txTags.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setTxTags((prev) => [...prev, clean].slice(0, 8));
    }
    const merged = normalizeMoneyTags([...moneyTags, clean]);
    if (merged.length !== moneyTags.length) {
      Promise.resolve(onSaveMoneyTags(merged)).catch(() => {});
    }
  }

  async function handleSaveAccount(preset?: {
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

    let openingBalance = preset ? 0 : Number(accOpening.replace(/,/g, '')) || 0;
    let emiMeta: EmiMeta | undefined;
    let cardBilling: { statementDay?: number; dueDay?: number } | undefined;
    let creditLimitVal: number | undefined;
    if (typeVal === 'card' && !preset) {
      const sd = Math.round(Number(cardStmtDay) || 0);
      const dd = Math.round(Number(cardDueDay) || 0);
      if ((sd >= 1 && sd <= 31) || (dd >= 1 && dd <= 31)) {
        cardBilling = {
          ...(sd >= 1 && sd <= 31 ? { statementDay: sd } : {}),
          ...(dd >= 1 && dd <= 31 ? { dueDay: dd } : {}),
        };
      }
      const lim = Number(cardLimit.replace(/,/g, '')) || 0;
      if (lim > 0) creditLimitVal = Math.round(lim * 100) / 100;
    }
    if (typeVal === 'emi' && !preset) {
      const total = Math.max(0, Number(emiTotal.replace(/,/g, '')) || 0);
      const monthly = Math.max(0, Number(emiMonthly.replace(/,/g, '')) || 0);
      const tenureRaw = Number(emiTenure);
      const tenure = Math.max(
        1,
        Number.isFinite(tenureRaw) && tenureRaw > 0
          ? Math.round(tenureRaw)
          : monthly > 0
            ? Math.ceil(total / monthly)
            : 1
      );
      const paidBefore = Math.max(0, Math.min(tenure, Math.round(Number(emiPaidBefore) || 0)));
      const due = Math.round(Number(emiDueDay) || 0);
      const cleanStart = /^\d{4}-\d{2}$/.test(emiStartMonth.trim()) ? emiStartMonth.trim() : '';
      emiMeta = {
        totalAmount: total,
        monthlyEmi: monthly,
        tenureMonths: tenure,
        ...(paidBefore > 0 ? { initialPaidMonths: paidBefore } : {}),
        ...(due >= 1 && due <= 31 ? { dueDay: due } : {}),
        ...(cleanStart ? { startMonth: cleanStart } : {}),
        ...(emiLinkedAccId ? { linkedAccountId: emiLinkedAccId } : {}),
      };
      openingBalance = -Math.max(0, Math.round((total - paidBefore * monthly) * 100) / 100);
    }

    if (editingAccountId && !preset) {
      await onSaveAccounts(
        moneyAccounts.map((a) =>
          a.id === editingAccountId
            ? {
                ...a,
                name,
                icon: meta.emoji,
                color: meta.color,
                type: typeVal,
                groupId: groupVal,
                openingBalance,
                ...(cardBilling ? { cardBilling } : { cardBilling: undefined }),
                ...(creditLimitVal ? { creditLimit: creditLimitVal } : { creditLimit: undefined }),
                ...(emiMeta ? { emi: emiMeta } : { emi: undefined }),
              }
            : a
        )
      );
      onToast(`Updated "${name}"`);
    } else {
      await onSaveAccounts([
        ...moneyAccounts,
        {
          id: uuid(),
          name,
          icon: preset ? preset.icon : meta.emoji,
          color: preset ? preset.color : meta.color,
          type: typeVal,
          groupId: groupVal,
          openingBalance,
          ...(cardBilling ? { cardBilling } : {}),
          ...(creditLimitVal ? { creditLimit: creditLimitVal } : {}),
          ...(emiMeta ? { emi: emiMeta } : {}),
        },
      ]);
      onToast(`Added account "${name}"`);
    }
    resetAccountForm();
  }

  function openPayEmi(emiAcc: MoneyAccount) {
    const stats = computeEmiStats(emiAcc, expenses, selectedMonth);
    const defaultAmt =
      stats.monthlyEmi > 0 ? Math.min(stats.monthlyEmi, stats.remainingDue || stats.monthlyEmi) : stats.remainingDue;
    setPayingEmiAcc(emiAcc);
    setPayEmiAmount(defaultAmt > 0 ? String(defaultAmt) : '');
    setPayEmiFromId(emiAcc.emi?.linkedAccountId || nonEmiAccounts[0]?.id || '');
    setPayEmiCountExpense(true);
    setPayEmiNote(`${emiAcc.name} — EMI #${Math.min(stats.tenureMonths, stats.paidInstallments + 1)}`);
    setPayEmiDate(todayDateKey());
  }

  async function handleConfirmPayEmi() {
    if (!payingEmiAcc) return;
    const amt = Math.round((Number(payEmiAmount.replace(/,/g, '')) || 0) * 100) / 100;
    if (amt <= 0) {
      onToast('Enter a valid EMI amount');
      return;
    }
    const entry: ExpenseEntry = payEmiCountExpense
      ? {
          id: uuid(),
          type: 'expense',
          title: payEmiNote.trim() || `${payingEmiAcc.name} EMI`,
          amount: amt,
          currency: defaultCurrency,
          category: 'emi',
          emiAccountId: payingEmiAcc.id,
          ...(payEmiFromId ? { accountId: payEmiFromId } : {}),
          ...(payEmiNote.trim() ? { note: payEmiNote.trim() } : {}),
          date: payEmiDate || todayDateKey(),
          time: nowTimeKey(),
          createdAt: new Date().toISOString(),
        }
      : {
          id: uuid(),
          type: 'transfer',
          title: payEmiNote.trim() || `${payingEmiAcc.name} EMI`,
          amount: amt,
          currency: defaultCurrency,
          category: 'transfer',
          ...(payEmiFromId ? { accountId: payEmiFromId } : {}),
          toAccountId: payingEmiAcc.id,
          ...(payEmiNote.trim() ? { note: payEmiNote.trim() } : {}),
          date: payEmiDate || todayDateKey(),
          time: nowTimeKey(),
          createdAt: new Date().toISOString(),
        };
    await onSaveExpenses([entry, ...expenses]);
    setPayingEmiAcc(null);
    onToast(`Paid ${formatMoney(amt, defaultCurrency)} toward ${payingEmiAcc.name}`);
  }

  async function handlePickReceiptImage() {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        onToast('Gallery permission required');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.9,
      });
      if (res.canceled || !res.assets?.length) return;
      const uri = res.assets[0].uri;
      setScanThumbUri(uri);
      setScanningOcr(true);
      try {
        const ocrText = await recognizeReceiptText(uri);
        const parsed = parsePaymentReceipt(ocrText, {
          defaultCurrency,
          accounts: moneyAccounts,
          customCategories: customMoneyCategories,
        });
        setReceiptDraft({
          type: parsed.type === 'income' ? 'income' : 'expense',
          amount: parsed.amount > 0 ? String(parsed.amount) : '',
          title: parsed.title || '',
          category: parsed.category || 'other',
          tags: [],
          note: '',
          accountId: parsed.matchedAccountId || nonEmiAccounts[0]?.id || '',
          date: parsed.date || todayDateKey(),
          time: parsed.time || nowTimeKey(),
        });
        setScanOpen(false);
        setReceiptSheetOpen(true);
      } finally {
        setScanningOcr(false);
      }
    } catch {
      onToast('Could not read receipt screenshot');
    }
  }

  async function handleParsePastedReceipt() {
    const parsed = parsePaymentReceipt(scanPasteText, {
      defaultCurrency,
      accounts: moneyAccounts,
      customCategories: customMoneyCategories,
    });
    setScanThumbUri(null);
    const resolvedCat = await resolveSuggestedCategory(parsed);
    setReceiptDraft({
      type: parsed.type === 'income' ? 'income' : 'expense',
      amount: parsed.amount > 0 ? String(parsed.amount) : '',
      title: parsed.title || '',
      category: resolvedCat,
      tags: [],
      note: '',
      accountId: parsed.matchedAccountId || nonEmiAccounts[0]?.id || '',
      date: parsed.date || todayDateKey(),
      time: parsed.time || nowTimeKey(),
    });
    setScanOpen(false);
    setReceiptSheetOpen(true);
  }

  async function handleSaveReceiptSheet() {
    const amt = Math.round((Number(String(receiptDraft.amount || '').replace(/,/g, '')) || 0) * 100) / 100;
    if (amt <= 0) {
      onToast('Enter a valid amount');
      return;
    }
    const catMeta = getMoneyCategoryMeta(receiptDraft.category, customMoneyCategories);
    const cleanTags = normalizeMoneyTags(receiptDraft.tags).slice(0, 8);
    const cleanNote = String(receiptDraft.note || '').trim().slice(0, 160);
    const entry: ExpenseEntry = {
      id: uuid(),
      type: receiptDraft.type === 'income' ? 'income' : 'expense',
      title: String(receiptDraft.title || '').trim() || catMeta.label,
      amount: amt,
      currency: defaultCurrency,
      category: receiptDraft.category || 'other',
      ...(cleanTags.length > 0 ? { tags: cleanTags } : {}),
      ...(cleanNote ? { note: cleanNote } : {}),
      ...(receiptDraft.accountId ? { accountId: receiptDraft.accountId } : {}),
      date: receiptDraft.date || todayDateKey(),
      time: receiptDraft.time || nowTimeKey(),
      createdAt: new Date().toISOString(),
    };
    await onSaveExpenses([entry, ...expenses]);
    if (cleanTags.length > 0) {
      const merged = normalizeMoneyTags([...moneyTags, ...cleanTags]);
      if (merged.length !== moneyTags.length) await onSaveMoneyTags(merged);
    }
    setScanThumbUri(null);
    setScanPasteText('');
    setReceiptSheetOpen(false);
    onToast(`Saved ${formatMoney(amt, defaultCurrency)} to Spend`);
  }

  function countTxForAccount(accountId: string) {
    return expenses.filter(
      (e) => e.accountId === accountId || e.toAccountId === accountId || e.emiAccountId === accountId
    ).length;
  }

  function requestDeleteAccount(acc: MoneyAccount) {
    const txCount = countTxForAccount(acc.id);
    const firstAlt = moneyAccounts.find((a) => a.id !== acc.id && a.type !== 'emi');
    setDeleteMoveToId(firstAlt ? firstAlt.id : '__unlink__');
    setDeleteAccountTarget({ account: acc, txCount });
  }

  async function confirmDeleteAccount() {
    if (!deleteAccountTarget) return;
    const { account, txCount } = deleteAccountTarget;
    if (txCount > 0) {
      const targetId = deleteMoveToId === '__unlink__' ? undefined : deleteMoveToId;
      const nextExpenses = expenses.map((e) => {
        let changed = false;
        const copy: ExpenseEntry = { ...e };
        if (copy.accountId === account.id) {
          copy.accountId = targetId;
          changed = true;
        }
        if (copy.toAccountId === account.id) {
          copy.toAccountId = targetId;
          changed = true;
        }
        if (copy.emiAccountId === account.id) {
          copy.emiAccountId = undefined;
          changed = true;
        }
        return changed ? copy : e;
      });
      await onSaveExpenses(nextExpenses);
    }
    await onSaveAccounts(moneyAccounts.filter((x) => x.id !== account.id));
    if (accountFilter === account.id) setAccountFilter('all');
    if (editingAccountId === account.id) resetAccountForm();
    setDeleteAccountTarget(null);
    onToast(txCount > 0 ? 'Account deleted; transactions preserved' : 'Account deleted');
  }

  async function resolveSuggestedCategory(parsed: ReturnType<typeof parsePaymentReceipt>) {
    let resolvedCategory = parsed.category || (parsed.type === 'income' ? 'income_other' : 'other');
    if (parsed.suggestedCategory) {
      const exists = customMoneyCategories.find(
        (c) =>
          c &&
          c.kind === parsed.suggestedCategory!.kind &&
          String(c.label || '').trim().toLowerCase() === parsed.suggestedCategory!.label.toLowerCase()
      );
      if (exists) {
        resolvedCategory = exists.id;
      } else {
        const newCat: MoneyCategory = {
          id: `auto_${parsed.suggestedCategory.kind}_${parsed.suggestedCategory.label.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
          label: parsed.suggestedCategory.label,
          emoji: parsed.suggestedCategory.emoji,
          color: parsed.suggestedCategory.color,
          kind: parsed.suggestedCategory.kind,
        };
        resolvedCategory = newCat.id;
        await onSaveCustomCategories([...customMoneyCategories, newCat]);
        onToast(`Created category: ${newCat.emoji} ${newCat.label}`);
      }
    }
    return resolvedCategory;
  }

  function resetGroupForm() {
    setEditingGroupId(null);
    setGroupName('');
    setGroupEmoji('📈');
    setGroupColor(ACCOUNT_GROUP_COLORS[0]);
  }

  function startEditGroup(group: MoneyAccountGroup) {
    setEditingGroupId(group.id);
    setGroupName(group.name || '');
    setGroupEmoji(group.icon || '🗂️');
    setGroupColor(group.color || ACCOUNT_GROUP_COLORS[0]);
    setSettingsTab('groups');
  }

  async function handleAddGroup() {
    const name = groupName.trim();
    if (!name) {
      onToast('Enter a group name');
      return;
    }
    if (editingGroupId) {
      await onSaveAccountGroups(
        moneyAccountGroups.map((g) =>
          g.id === editingGroupId ? { ...g, name, icon: groupEmoji, color: groupColor } : g
        )
      );
      resetGroupForm();
      onToast(`Updated group "${name}"`);
      return;
    }
    const id = `grp_${uuid().slice(0, 8)}`;
    await onSaveAccountGroups([
      ...moneyAccountGroups,
      { id, name, icon: groupEmoji, color: groupColor, isDefault: false },
    ]);
    setAccGroupId(id);
    resetGroupForm();
    onToast(`Added group "${name}"`);
  }

  function requestDeleteGroup(group: MoneyAccountGroup) {
    const groupAccs = moneyAccounts.filter(
      (a) => resolveAccountGroupId(a, moneyAccountGroups) === group.id
    );
    const txCount = groupAccs.reduce((sum, a) => sum + countTxForAccount(a.id), 0);
    setDeleteGroupTarget({ group, accCount: groupAccs.length, txCount });
  }

  async function confirmDeleteGroup() {
    if (!deleteGroupTarget) return;
    const { group } = deleteGroupTarget;
    await onSaveAccountGroups(moneyAccountGroups.filter((g) => g.id !== group.id));
    if (moneyAccounts.some((a) => a.groupId === group.id)) {
      await onSaveAccounts(
        moneyAccounts.map((a) =>
          a.groupId === group.id ? { ...a, groupId: defaultGroupIdForAccountType(a.type) } : a
        )
      );
    }
    if (accGroupId === group.id) setAccGroupId('bank');
    if (editingGroupId === group.id) resetGroupForm();
    setDeleteGroupTarget(null);
    onToast(`Deleted group "${group.name}"`);
  }

  async function handleAddCategory() {
    if (!catLabel.trim()) {
      onToast('Enter a category name');
      return;
    }
    await onSaveCustomCategories([
      ...customMoneyCategories,
      {
        id: `custom_${uuid().slice(0, 8)}`,
        label: catLabel.trim(),
        emoji: catEmoji,
        color: catKind === 'income' ? '#10b981' : '#f59e0b',
        kind: catKind,
      },
    ]);
    setCatLabel('');
    onToast(`Added ${catKind} category`);
  }

  async function handleAddTagSetting() {
    const clean = newTagInput.trim().replace(/^#+/, '').trim().slice(0, 28);
    if (!clean) {
      onToast('Enter a tag name');
      return;
    }
    await onSaveMoneyTags(normalizeMoneyTags([...moneyTags, clean]));
    setNewTagInput('');
  }

  const creditCardAccounts = useMemo(
    () => moneyAccounts.filter((a) => a?.type === 'card'),
    [moneyAccounts]
  );
  const standaloneEmiAccounts = useMemo(
    () =>
      emiAccounts.filter((a) => {
        const lid = a?.emi?.linkedAccountId;
        return !lid || !creditCardAccounts.some((c) => c.id === lid);
      }),
    [emiAccounts, creditCardAccounts]
  );
  const cardStatsMap = useMemo(() => {
    const map: Record<string, ReturnType<typeof computeCardStatementStats>> = {};
    for (const c of creditCardAccounts) {
      map[c.id] = computeCardStatementStats(c, moneyAccounts, expenses, today);
    }
    return map;
  }, [creditCardAccounts, moneyAccounts, expenses, today]);
  const dueThisMonthSummary = useMemo(() => {
    let totalDue = 0;
    for (const c of creditCardAccounts) {
      const st = cardStatsMap[c.id];
      if (st && st.dueBucket === 'this_month') totalDue += st.remainingStatementDue;
    }
    for (const e of standaloneEmiAccounts) {
      totalDue += computeEmiStats(e, expenses, selectedMonth, moneyAccounts).dueThisMonth;
    }
    return Math.round(totalDue * 100) / 100;
  }, [creditCardAccounts, cardStatsMap, standaloneEmiAccounts, expenses, selectedMonth, moneyAccounts]);

  const monthAllEntries = useMemo(
    () => combined.filter((e) => String(e.date || '').startsWith(selectedMonth)),
    [combined, selectedMonth]
  );
  const activeStats = useMemo(
    () => computeSpendStats(monthAllEntries, customMoneyCategories, statsKind),
    [monthAllEntries, customMoneyCategories, statsKind]
  );
  const accountSummary = useMemo(() => {
    let assets = 0;
    let liabilities = 0;
    for (const a of moneyAccounts) {
      const bal = Number(balances[a.id] ?? a.openingBalance ?? 0) || 0;
      if (a.type === 'emi') {
        liabilities += computeEmiStats(a, expenses, selectedMonth).remainingDue;
      } else if (bal < 0) {
        liabilities += Math.abs(bal);
      } else {
        assets += bal;
      }
    }
    return {
      assets: Math.round(assets * 100) / 100,
      liabilities: Math.round(liabilities * 100) / 100,
      netWorth: Math.round((assets - liabilities) * 100) / 100,
    };
  }, [moneyAccounts, balances, expenses, selectedMonth]);

  const donutSegments = useMemo(() => {
    const r = 54;
    const c = 2 * Math.PI * r;
    let offset = 0;
    return activeStats.byCategory.slice(0, 8).map((cat) => {
      const len = activeStats.total > 0 ? (cat.amount / activeStats.total) * c : 0;
      const seg = { ...cat, r, c, dasharray: `${Math.max(len, 0)},${c}`, dashoffset: -offset };
      offset += len;
      return seg;
    });
  }, [activeStats]);

  async function handlePickImportFile() {
    setImportError('');
    setImportNotice('');
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: [
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.ms-excel',
          'text/csv',
          'text/comma-separated-values',
          '*/*',
        ],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.length) return;
      const asset = res.assets[0];
      setImportingFile(true);
      const b64 = await FileSystem.readAsStringAsync(asset.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const wb = XLSX.read(b64, { type: 'base64', cellDates: true });
      const { sheetName, rows } = extractSheetRowsFromWorkbook(XLSX, wb);
      if (!rows.length) {
        setImportError('No rows found in this file.');
        return;
      }
      const plan = buildMoneyImportPlan(rows, {
        existingExpenses: expenses,
        existingAccounts: moneyAccounts,
        existingCustomCategories: customMoneyCategories,
        existingTags: moneyTags,
        defaultCurrency,
      });
      setImportPreview({ fileName: asset.name || 'workbook.xlsx', sheetName, plan });
    } catch (err: any) {
      setImportError(String(err?.message || 'Could not read Excel/CSV file.'));
    } finally {
      setImportingFile(false);
    }
  }

  async function handleConfirmImport() {
    if (!importPreview?.plan) return;
    const { plan } = importPreview;
    if (plan.newAccounts.length > 0) {
      await onSaveAccounts([...moneyAccounts, ...plan.newAccounts]);
    }
    if (plan.newCategories.length > 0) {
      await onSaveCustomCategories([...customMoneyCategories, ...plan.newCategories]);
    }
    if (plan.newTags.length > 0) {
      await onSaveMoneyTags(normalizeMoneyTags([...moneyTags, ...plan.newTags]));
    }
    if (plan.entries.length > 0) {
      const next = [...plan.entries, ...expenses].sort((a, b) =>
        String(b.createdAt).localeCompare(String(a.createdAt))
      );
      await onSaveExpenses(next);
      const latestDate = plan.entries
        .map((x) => x.date)
        .filter(Boolean)
        .sort()
        .pop();
      if (latestDate) setSelectedMonth(latestDate.slice(0, 7));
    }
    const msg =
      `Imported ${plan.entries.length} tx` +
      (plan.newAccounts.length ? `, ${plan.newAccounts.length} accounts` : '') +
      (plan.skippedDuplicates ? ` (${plan.skippedDuplicates} dupes skipped)` : '');
    setImportNotice(msg);
    setImportPreview(null);
    setSpendTab('transactions');
    onToast(msg);
  }

  async function handleBackupSpendJson() {
    try {
      const fn = await shareSingleBackup('spend', {
        projects,
        categories: [],
        messages,
        folderProjectIds: [],
        linkMeta: {},
        expenses,
        moneyAccounts,
        moneyAccountGroups,
        customMoneyCategories,
        moneySubcategories,
        moneyTags,
        defaultCurrency,
      });
      setImportError('');
      setImportNotice(`Backup ready: ${fn}`);
      onToast(`Backup ready: ${fn}`);
    } catch (err: any) {
      onToast(String(err?.message || 'Spend backup failed'));
    }
  }

  async function handleRestoreSpendJson() {
    setImportError('');
    setImportNotice('');
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/*'],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.length) return;
      const text = await FileSystem.readAsStringAsync(res.assets[0].uri);
      const parsed = parseBackupPayload(text);
      if (parsed.scope !== 'spend' && parsed.scope !== 'all') {
        setImportError(`This is a "${parsed.scope}" backup. Use Global Settings → Backups to restore it.`);
        return;
      }
      const sp = parsed.data?.spend;
      if (!sp) {
        setImportError('No Spend data found in this backup file.');
        return;
      }
      if (Array.isArray(sp.expenses)) await onSaveExpenses(sp.expenses);
      if (Array.isArray(sp.moneyAccounts)) await onSaveAccounts(sp.moneyAccounts);
      if (Array.isArray(sp.moneyAccountGroups)) await onSaveAccountGroups(sp.moneyAccountGroups);
      if (Array.isArray(sp.customMoneyCategories)) await onSaveCustomCategories(sp.customMoneyCategories);
      if (Array.isArray(sp.moneyTags)) await onSaveMoneyTags(sp.moneyTags);
      if (sp.defaultCurrency) await onSaveDefaultCurrency(sp.defaultCurrency);
      const msg = `Restored Spend backup (${(sp.expenses || []).length} tx)`;
      setImportNotice(msg);
      onToast(msg);
    } catch (err: any) {
      setImportError(String(err?.message || 'Invalid Spend backup file.'));
    }
  }

  async function handleExportCsv() {
    try {
      const csv = buildMoneyCsvExport(expenses, moneyAccounts, customMoneyCategories, defaultCurrency);
      const dest = `${FileSystem.cacheDirectory || FileSystem.documentDirectory}selfspace-spend-${todayDateKey()}.csv`;
      await FileSystem.writeAsStringAsync(dest, csv);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(dest, { mimeType: 'text/csv' });
      } else {
        onToast('CSV exported to cache');
      }
    } catch (err: any) {
      onToast(String(err?.message || 'CSV export failed'));
    }
  }

  const activeFilterAccount = accountFilter !== 'all' ? accountMap.get(accountFilter) : null;

  return (
    <View style={{ flex: 1, backgroundColor: palette.bgApp }}>
      <ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{
          paddingHorizontal: 14,
          paddingTop: 10,
          paddingBottom: 92,
          gap: 10,
        }}
      >
        {/* Compact Month Header (Transactions & Stats only) */}
        {spendTab === 'transactions' || spendTab === 'stats' ? (
          <View
            style={{
              backgroundColor: isLight ? '#FFFFFF' : '#161D19',
              borderColor: palette.borderSubtle,
              borderWidth: 1,
            }}
            className="rounded-2xl px-2.5 py-2 gap-2"
          >
            <View className="flex-row items-center justify-between gap-2">
              <View className="flex-row items-center gap-0.5">
                <Pressable
                  onPress={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
                  hitSlop={8}
                  className="w-7 h-7 rounded-full items-center justify-center"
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
                >
                  <ChevronRight size={18} color={palette.textSecondary} />
                </Pressable>
              </View>
              <View className="flex-row items-center gap-1.5">
                {nonEmiAccounts.length > 0 ? (
                  <Pressable
                    onPress={() => setSpendTab('accounts')}
                    style={{ backgroundColor: palette.bgHover }}
                    className="flex-row items-center gap-1 px-2 py-1 rounded-full"
                  >
                    <Wallet size={11} color="#F59E0B" />
                    <Text
                      style={{ color: palette.textSecondary, fontVariant: ['tabular-nums'] }}
                      className="text-[10.5px] font-semibold"
                    >
                      {formatMoney(liquidBalance, defaultCurrency)}
                    </Text>
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={() => setScanOpen(true)}
                  style={{
                    backgroundColor: 'rgba(245,158,11,0.16)',
                    borderColor: 'rgba(245,158,11,0.4)',
                    borderWidth: 1,
                  }}
                  className="w-7 h-7 rounded-full items-center justify-center"
                  accessibilityLabel="Scan or paste payment receipt"
                >
                  <ScanLine size={14} color="#F59E0B" />
                </Pressable>
              </View>
            </View>

            {spendTab === 'transactions' ? (
              <View className="flex-row gap-1.5">
                <View
                  style={{ backgroundColor: isLight ? '#EEF6EE' : '#1A211D' }}
                  className="flex-1 rounded-xl px-2 py-1.5 items-center"
                >
                  <Text style={{ color: palette.textMuted }} className="text-[9.5px] font-semibold">
                    Income
                  </Text>
                  <Text
                    style={{ color: '#10b981', fontVariant: ['tabular-nums'] }}
                    className="text-[12px] font-bold"
                    numberOfLines={1}
                  >
                    {`${monthStats.income > 0 ? '+' : ''}${formatMoney(monthStats.income, defaultCurrency)}`}
                  </Text>
                </View>
                <View
                  style={{ backgroundColor: isLight ? '#FFF1F2' : '#24181A' }}
                  className="flex-1 rounded-xl px-2 py-1.5 items-center"
                >
                  <Text style={{ color: palette.textMuted }} className="text-[9.5px] font-semibold">
                    Expense
                  </Text>
                  <Text
                    style={{ color: isLight ? '#DC2626' : '#FB7185', fontVariant: ['tabular-nums'] }}
                    className="text-[12px] font-bold"
                    numberOfLines={1}
                  >
                    {`${monthStats.expense > 0 ? '-' : ''}${formatMoney(monthStats.expense, defaultCurrency)}`}
                  </Text>
                </View>
                <View
                  style={{
                    backgroundColor: isLight ? '#F4F8F4' : '#141B17',
                    borderColor: palette.borderSubtle,
                    borderWidth: 1,
                  }}
                  className="flex-1 rounded-xl px-2 py-1.5 items-center"
                >
                  <Text style={{ color: palette.textMuted }} className="text-[9.5px] font-semibold">
                    Total
                  </Text>
                  <Text
                    style={{
                      color: monthStats.net < 0 ? (isLight ? '#DC2626' : '#FB7185') : palette.textPrimary,
                      fontVariant: ['tabular-nums'],
                    }}
                    className="text-[12px] font-bold"
                    numberOfLines={1}
                  >
                    {`${monthStats.net > 0 ? '+' : ''}${formatMoney(monthStats.net, defaultCurrency)}`}
                  </Text>
                </View>
              </View>
            ) : null}
          </View>
        ) : null}

        {importNotice ? (
          <View
            style={{
              backgroundColor: 'rgba(16,185,129,0.14)',
              borderColor: 'rgba(16,185,129,0.4)',
              borderWidth: 1,
            }}
            className="flex-row items-center justify-between px-3 py-2 rounded-xl gap-2"
          >
            <Text style={{ color: palette.fgEmerald }} className="text-[11px] font-semibold flex-1" numberOfLines={2}>
              ✓ {importNotice}
            </Text>
            <Pressable onPress={() => setImportNotice('')} hitSlop={8}>
              <X size={14} color={palette.fgEmerald} />
            </Pressable>
          </View>
        ) : null}

        {/* ==================== TAB 1: TRANSACTIONS ==================== */}
        {spendTab === 'transactions' ? (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View className="flex-row gap-1.5 py-0.5">
                {(
                  [
                    { id: 'all', label: `All (${tagScopedEntries.length})` },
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
                {activeFilterAccount ? (
                  <Pressable
                    onPress={() => setAccountFilter('all')}
                    style={{
                      backgroundColor: 'rgba(14,165,233,0.18)',
                      borderColor: 'rgba(14,165,233,0.5)',
                      borderWidth: 1,
                    }}
                    className="flex-row items-center gap-1 px-2.5 py-1 rounded-full"
                  >
                    <Text style={{ color: palette.fgSky }} className="text-[11px] font-semibold">
                      {activeFilterAccount.icon} {activeFilterAccount.name}
                    </Text>
                    <X size={11} color={palette.fgSky} />
                  </Pressable>
                ) : null}
              </View>
            </ScrollView>

            {monthTags.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View className="flex-row gap-1.5">
                  <Pressable
                    onPress={() => setTagFilter('all')}
                    style={{
                      backgroundColor: tagFilter === 'all' ? 'rgba(16,185,129,0.2)' : 'transparent',
                      borderColor: tagFilter === 'all' ? '#10b981' : palette.borderSubtle,
                      borderWidth: 1,
                    }}
                    className="flex-row items-center gap-1 px-2.5 py-1 rounded-full"
                  >
                    <Tag size={10} color={tagFilter === 'all' ? palette.fgEmerald : palette.textMuted} />
                    <Text
                      style={{ color: tagFilter === 'all' ? palette.fgEmerald : palette.textMuted }}
                      className="text-[10.5px] font-semibold"
                    >
                      All tags
                    </Text>
                  </Pressable>
                  {monthTags.map((t) => {
                    const active = tagFilter === t;
                    return (
                      <Pressable
                        key={t}
                        onPress={() => setTagFilter(active ? 'all' : t)}
                        style={{
                          backgroundColor: active ? 'rgba(16,185,129,0.2)' : 'transparent',
                          borderColor: active ? '#10b981' : palette.borderSubtle,
                          borderWidth: 1,
                        }}
                        className="px-2.5 py-1 rounded-full"
                      >
                        <Text
                          style={{ color: active ? palette.fgEmerald : palette.textSecondary }}
                          className="text-[10.5px] font-semibold"
                        >
                          #{t}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>
            ) : null}

            {groupedByDate.length === 0 ? (
              <View className="items-center justify-center py-12 px-8">
                <Text className="text-4xl mb-2">💸</Text>
                <Text style={{ color: palette.textPrimary }} className="text-base font-bold">
                  No transactions in {formatMonthLabel(selectedMonth)}
                </Text>
                <Text style={{ color: palette.textSecondary }} className="text-xs text-center mt-1">
                  Tap + below, scan a receipt, or import Excel in the More tab.
                </Text>
              </View>
            ) : (
              <View className="gap-3">
                {groupedByDate.map(({ dateKey, items, dayNet }) => (
                  <View key={dateKey} className="gap-1.5">
                    <View className="flex-row items-center justify-between px-1">
                      <Text style={{ color: palette.textMuted }} className="text-[11px] font-bold uppercase tracking-wide">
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
                        {`${dayNet > 0 ? '+' : ''}${formatMoney(dayNet, defaultCurrency)}`}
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
                      const itemTags = getEffectiveEntryTags(item);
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
                        <Pressable
                          key={item.id}
                          disabled={Boolean(item.fromMessageId)}
                          onPress={() => openEditTxModal(item)}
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
                                {acc ? (txKind === 'transfer' && toAcc ? ` · ${acc.name} → ${toAcc.name}` : ` · ${acc.name}`) : ''}
                                {formatDisplayTime12h(item.time, item.createdAt)
                                  ? ` · ${formatDisplayTime12h(item.time, item.createdAt)}`
                                  : ''}
                              </Text>
                              {itemTags.length > 0 || item.note ? (
                                <View className="flex-row items-center flex-wrap gap-1 mt-1">
                                  {itemTags.map((tg) => (
                                    <View
                                      key={tg}
                                      style={{
                                        backgroundColor: 'rgba(16,185,129,0.14)',
                                        borderColor: 'rgba(16,185,129,0.3)',
                                        borderWidth: 1,
                                      }}
                                      className="px-1.5 py-0.5 rounded-full"
                                    >
                                      <Text style={{ color: palette.fgEmerald }} className="text-[9.5px] font-semibold">
                                        #{tg}
                                      </Text>
                                    </View>
                                  ))}
                                  {item.note ? (
                                    <Text
                                      style={{ color: palette.textSecondary, fontStyle: 'italic' }}
                                      className="text-[10px]"
                                      numberOfLines={1}
                                    >
                                      {item.note}
                                    </Text>
                                  ) : null}
                                </View>
                              ) : null}
                            </View>
                          </View>
                          <View className="flex-row items-center gap-2 shrink-0">
                            <Text style={{ color: amtColor, fontVariant: ['tabular-nums'] }} className="text-[14px] font-bold">
                              {`${prefix}${formatMoney(item.amount, item.currency)}`}
                            </Text>
                            {!item.fromMessageId ? (
                              <>
                                <Pressable onPress={() => openEditTxModal(item)} hitSlop={8} className="p-1" accessibilityLabel="Edit transaction">
                                  <Edit3 size={14} color={palette.textSecondary} />
                                </Pressable>
                                <Pressable onPress={() => setConfirmDelete(item)} hitSlop={8} className="p-1" accessibilityLabel="Delete transaction">
                                  <Trash2 size={14} color={palette.textMuted} />
                                </Pressable>
                              </>
                            ) : null}
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
              </View>
            )}
          </>
        ) : null}

        {/* ==================== TAB 2: STATISTICS ==================== */}
        {spendTab === 'stats' ? (
          <View className="gap-3">
            <View
              style={{
                backgroundColor: isLight ? '#FFFFFF' : '#161D19',
                borderColor: palette.borderSubtle,
                borderWidth: 1,
              }}
              className="flex-row p-1 rounded-xl gap-1"
            >
              {(
                [
                  { id: 'expense', label: `Expense (${formatMoney(monthStats.expense, defaultCurrency)})` },
                  { id: 'income', label: `Income (${formatMoney(monthStats.income, defaultCurrency)})` },
                ] as const
              ).map((k) => {
                const active = statsKind === k.id;
                return (
                  <Pressable
                    key={k.id}
                    onPress={() => setStatsKind(k.id)}
                    style={{
                      backgroundColor: active ? (k.id === 'income' ? '#10b981' : '#e11d48') : 'transparent',
                      flex: 1,
                    }}
                    className="py-2 rounded-lg items-center px-2"
                  >
                    <Text
                      style={{ color: active ? '#fff' : palette.textSecondary }}
                      className="text-[11.5px] font-bold"
                      numberOfLines={1}
                    >
                      {k.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {activeStats.total <= 0 ? (
              <View
                style={{
                  backgroundColor: isLight ? '#FFFFFF' : '#161D19',
                  borderColor: palette.borderSubtle,
                  borderWidth: 1,
                }}
                className="rounded-2xl py-10 px-4 items-center gap-1.5"
              >
                <PieChart size={30} color={palette.textMuted} />
                <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">
                  No {statsKind} data in {formatMonthLabel(selectedMonth)}
                </Text>
                <Text style={{ color: palette.textMuted }} className="text-[11px] text-center">
                  Add transactions or import Excel from More to view charts.
                </Text>
              </View>
            ) : (
              <>
                <View
                  style={{
                    backgroundColor: isLight ? '#FFFFFF' : '#161D19',
                    borderColor: palette.borderSubtle,
                    borderWidth: 1,
                  }}
                  className="rounded-2xl p-4 items-center gap-4"
                >
                  <View style={{ width: 148, height: 148, alignItems: 'center', justifyContent: 'center' }}>
                    <Svg width={148} height={148} viewBox="0 0 140 140">
                      <Circle cx={70} cy={70} r={54} fill="none" stroke={palette.bgHover} strokeWidth={18} />
                      {donutSegments.map((seg) => (
                        <Circle
                          key={seg.id}
                          cx={70}
                          cy={70}
                          r={seg.r}
                          fill="none"
                          stroke={seg.color}
                          strokeWidth={18}
                          strokeDasharray={seg.dasharray}
                          strokeDashoffset={seg.dashoffset}
                          transform="rotate(-90 70 70)"
                        />
                      ))}
                    </Svg>
                    <View style={{ position: 'absolute', alignItems: 'center', paddingHorizontal: 14 }}>
                      <Text style={{ color: palette.textMuted }} className="text-[9.5px] font-bold uppercase">
                        {statsKind}
                      </Text>
                      <Text
                        style={{ color: palette.textPrimary, fontVariant: ['tabular-nums'] }}
                        className="text-sm font-extrabold"
                        numberOfLines={1}
                      >
                        {formatMoney(activeStats.total, defaultCurrency)}
                      </Text>
                      <Text style={{ color: palette.textMuted }} className="text-[9.5px]">
                        {activeStats.count} tx
                      </Text>
                    </View>
                  </View>

                  <View className="w-full gap-2.5">
                    <Text style={{ color: palette.textMuted }} className="text-[10.5px] font-bold uppercase tracking-wide">
                      Category Breakdown
                    </Text>
                    {activeStats.byCategory.map((cat) => (
                      <View key={cat.id} className="gap-1">
                        <View className="flex-row items-center justify-between gap-2">
                          <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold flex-1" numberOfLines={1}>
                            {cat.emoji} {cat.label}{' '}
                            <Text style={{ color: palette.textMuted, fontSize: 10 }}>({cat.count})</Text>
                          </Text>
                          <Text style={{ color: palette.textPrimary, fontVariant: ['tabular-nums'] }} className="text-xs font-bold">
                            {formatMoney(cat.amount, defaultCurrency)}{' '}
                            <Text style={{ color: palette.textMuted, fontSize: 10 }}>{cat.pct}%</Text>
                          </Text>
                        </View>
                        <View style={{ backgroundColor: palette.bgHover }} className="h-1.5 w-full rounded-full overflow-hidden">
                          <View
                            style={{
                              width: `${Math.min(100, Math.max(2, cat.pct))}%`,
                              height: '100%',
                              backgroundColor: cat.color,
                              borderRadius: 99,
                            }}
                          />
                        </View>
                      </View>
                    ))}
                  </View>
                </View>

                {activeStats.byTag.length > 0 ? (
                  <View
                    style={{
                      backgroundColor: isLight ? '#FFFFFF' : '#161D19',
                      borderColor: palette.borderSubtle,
                      borderWidth: 1,
                    }}
                    className="rounded-2xl p-3.5 gap-2.5"
                  >
                    <View className="flex-row items-center gap-1.5">
                      <Tag size={13} color={palette.fgEmerald} />
                      <Text style={{ color: palette.fgEmerald }} className="text-[11px] font-bold uppercase tracking-wide">
                        By Tag ({activeStats.byTag.length})
                      </Text>
                    </View>
                    {activeStats.byTag.map((t) => (
                      <Pressable
                        key={t.tag}
                        onPress={() => {
                          setTagFilter(t.tag);
                          setTypeFilter(statsKind);
                          setSpendTab('transactions');
                        }}
                        className="gap-1"
                      >
                        <View className="flex-row items-center justify-between">
                          <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                            #{t.tag} <Text style={{ color: palette.textMuted, fontSize: 10 }}>({t.count})</Text>
                          </Text>
                          <Text style={{ color: palette.fgEmerald, fontVariant: ['tabular-nums'] }} className="text-xs font-bold">
                            {formatMoney(t.amount, defaultCurrency)}{' '}
                            <Text style={{ color: palette.textMuted, fontSize: 10 }}>{t.pct}%</Text>
                          </Text>
                        </View>
                        <View style={{ backgroundColor: palette.bgHover }} className="h-1.5 w-full rounded-full overflow-hidden">
                          <View
                            style={{
                              width: `${Math.min(100, Math.max(2, t.pct))}%`,
                              height: '100%',
                              backgroundColor: '#10b981',
                              borderRadius: 99,
                            }}
                          />
                        </View>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </>
            )}
          </View>
        ) : null}

        {/* ==================== TAB 3: ACCOUNTS & EMIs ==================== */}
        {spendTab === 'accounts' ? (
          <View className="gap-3">
            <View
              style={{
                backgroundColor: isLight ? '#FFFFFF' : '#161D19',
                borderColor: palette.borderSubtle,
                borderWidth: 1,
              }}
              className="rounded-2xl p-3 flex-row gap-2"
            >
              <View style={{ backgroundColor: isLight ? '#EEF6EE' : '#1A211D' }} className="flex-1 rounded-xl px-2 py-2 items-center">
                <Text style={{ color: palette.textMuted }} className="text-[9.5px] font-semibold">Assets</Text>
                <Text style={{ color: '#10b981', fontVariant: ['tabular-nums'] }} className="text-[12.5px] font-bold" numberOfLines={1}>
                  {formatMoney(accountSummary.assets, defaultCurrency)}
                </Text>
              </View>
              <View style={{ backgroundColor: isLight ? '#FFF1F2' : '#24181A' }} className="flex-1 rounded-xl px-2 py-2 items-center">
                <Text style={{ color: palette.textMuted }} className="text-[9.5px] font-semibold">Liabilities</Text>
                <Text style={{ color: isLight ? '#DC2626' : '#FB7185', fontVariant: ['tabular-nums'] }} className="text-[12.5px] font-bold" numberOfLines={1}>
                  {formatMoney(accountSummary.liabilities, defaultCurrency)}
                </Text>
              </View>
              <View style={{ backgroundColor: isLight ? '#F4F8F4' : '#141B17', borderColor: palette.borderSubtle, borderWidth: 1 }} className="flex-1 rounded-xl px-2 py-2 items-center">
                <Text style={{ color: palette.textMuted }} className="text-[9.5px] font-semibold">Net Worth</Text>
                <Text
                  style={{
                    color: accountSummary.netWorth < 0 ? (isLight ? '#DC2626' : '#FB7185') : palette.textPrimary,
                    fontVariant: ['tabular-nums'],
                  }}
                  className="text-[12.5px] font-bold"
                  numberOfLines={1}
                >
                  {formatMoney(accountSummary.netWorth, defaultCurrency)}
                </Text>
              </View>
            </View>

            <View className="flex-row items-center justify-between px-0.5">
              <Text style={{ color: palette.textMuted }} className="text-[11px] font-bold uppercase tracking-wide">
                Your Accounts ({moneyAccounts.length})
              </Text>
              <View className="flex-row items-center gap-2">
                <Pressable onPress={() => { resetAccountForm(); setSettingsTab('groups'); setSpendTab('more'); }}>
                  <Text style={{ color: palette.fgSky }} className="text-[11px] font-semibold">Groups</Text>
                </Pressable>
                <Pressable
                  onPress={() => { resetAccountForm(); setSettingsTab('accounts'); setSpendTab('more'); }}
                  style={{ backgroundColor: 'rgba(245,158,11,0.18)', borderColor: 'rgba(245,158,11,0.45)', borderWidth: 1 }}
                  className="flex-row items-center gap-1 px-2.5 py-1 rounded-full"
                >
                  <Plus size={12} color="#F59E0B" />
                  <Text style={{ color: isLight ? '#B45309' : '#FBBF24' }} className="text-[11px] font-bold">Add Account</Text>
                </Pressable>
              </View>
            </View>

            {(creditCardAccounts.length > 0 || standaloneEmiAccounts.length > 0) ? (
              <View
                style={{
                  backgroundColor: dueThisMonthSummary > 0 ? 'rgba(245,158,11,0.12)' : 'rgba(16,185,129,0.12)',
                  borderColor: dueThisMonthSummary > 0 ? 'rgba(245,158,11,0.4)' : 'rgba(16,185,129,0.38)',
                  borderWidth: 1,
                }}
                className="rounded-xl px-3 py-2 flex-row items-center justify-between gap-2"
              >
                <View className="flex-row items-center gap-1.5 flex-1">
                  <CalendarClock size={14} color={dueThisMonthSummary > 0 ? palette.fgAmber : palette.fgEmerald} />
                  <Text style={{ color: dueThisMonthSummary > 0 ? palette.fgAmber : palette.fgEmerald }} className="text-[11.5px] font-bold">
                    {dueThisMonthSummary > 0 ? 'Due This Month (Cards & EMIs)' : 'This Month: All Clear'}
                  </Text>
                </View>
                <Text style={{ color: dueThisMonthSummary > 0 ? palette.fgAmber : palette.fgEmerald, fontVariant: ['tabular-nums'] }} className="text-xs font-extrabold">
                  {dueThisMonthSummary > 0 ? formatMoney(dueThisMonthSummary, defaultCurrency) : `${defaultCurrency}0 Due ✓`}
                </Text>
              </View>
            ) : null}

            {standaloneEmiAccounts.length > 0 ? (
              <View
                style={{
                  backgroundColor: isLight ? '#FFF1F2' : 'rgba(244,63,94,0.08)',
                  borderColor: 'rgba(244,63,94,0.32)',
                  borderWidth: 1,
                }}
                className="rounded-2xl p-3 gap-2"
              >
                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center gap-1.5">
                    <CalendarClock size={14} color={palette.fgRose} />
                    <Text style={{ color: palette.fgRose }} className="text-[11px] font-bold uppercase tracking-wide">
                      EMIs &amp; Loans ({standaloneEmiAccounts.length})
                    </Text>
                  </View>
                  <Pressable onPress={() => { resetAccountForm(); setAccType('emi'); setAccGroupId('emi'); setSettingsTab('accounts'); setSpendTab('more'); }}>
                    <Text style={{ color: palette.fgSky }} className="text-[11px] font-semibold">+ Add EMI</Text>
                  </Pressable>
                </View>
                {standaloneEmiAccounts.map((acc) => {
                  const stats = computeEmiStats(acc, expenses, selectedMonth, moneyAccounts);
                  const isDone = stats.monthlyStatus === 'completed';
                  const isPaid = stats.monthlyStatus === 'paid';
                  const notStarted = stats.monthlyStatus === 'not_started';
                  return (
                    <View
                      key={acc.id}
                      style={{ backgroundColor: isLight ? '#FFFFFF' : '#161D19', borderColor: palette.borderSubtle, borderWidth: 1 }}
                      className="rounded-2xl p-3 gap-2"
                    >
                      <View className="flex-row items-start justify-between gap-2">
                        <View className="flex-1 min-w-0">
                          <Text style={{ color: palette.textPrimary }} className="text-[13px] font-bold" numberOfLines={1}>
                            {acc.icon} {acc.name}
                          </Text>
                          <Text style={{ color: palette.textMuted, fontVariant: ['tabular-nums'] }} className="text-[11px] mt-0.5">
                            {formatMoney(stats.monthlyEmi, defaultCurrency)}/mo · {stats.paidInstallments}/{stats.tenureMonths} paid
                          </Text>
                        </View>
                        <View
                          style={{
                            backgroundColor: isDone || isPaid
                              ? 'rgba(16,185,129,0.18)'
                              : notStarted
                                ? 'rgba(14,165,233,0.18)'
                                : 'rgba(245,158,11,0.2)',
                          }}
                          className="px-2 py-0.5 rounded-full"
                        >
                          <Text
                            style={{
                              color: isDone || isPaid
                                ? palette.fgEmerald
                                : notStarted
                                  ? palette.fgSky
                                  : palette.fgAmber,
                              fontVariant: ['tabular-nums'],
                            }}
                            className="text-[10px] font-bold"
                          >
                            {isDone
                              ? 'Completed'
                              : isPaid
                                ? `Paid · ${defaultCurrency}0 Due ✓`
                                : notStarted
                                  ? `Starts ${stats.startMonth}`
                                  : stats.effectiveDueDay
                                    ? `Due ${formatMoney(stats.dueThisMonth, defaultCurrency)} · ${ordinalDay(stats.effectiveDueDay)}`
                                    : `Due ${formatMoney(stats.dueThisMonth, defaultCurrency)}`}
                          </Text>
                        </View>
                      </View>
                      <View style={{ backgroundColor: palette.bgHover }} className="h-1.5 w-full rounded-full overflow-hidden">
                        <View style={{ width: `${stats.progressPct}%`, height: '100%', backgroundColor: isDone ? '#10b981' : '#f43f5e', borderRadius: 99 }} />
                      </View>
                      <View className="flex-row items-center justify-between">
                        <Text style={{ color: palette.textSecondary, fontVariant: ['tabular-nums'] }} className="text-[11px]">
                          Total Remaining: <Text style={{ color: palette.textPrimary, fontWeight: '700' }}>{formatMoney(stats.remainingDue, defaultCurrency)}</Text>
                        </Text>
                        <Text style={{ color: palette.textMuted, fontVariant: ['tabular-nums'] }} className="text-[10.5px]">
                          of {formatMoney(stats.totalAmount, defaultCurrency)}
                        </Text>
                      </View>
                      <View className="flex-row items-center gap-2 pt-0.5">
                        {!isDone && !isPaid && !notStarted ? (
                          <Pressable onPress={() => openPayEmi(acc)} style={{ backgroundColor: '#e11d48', flex: 1 }} className="py-2 rounded-xl items-center">
                            <Text className="text-white text-[11.5px] font-bold">Pay EMI</Text>
                          </Pressable>
                        ) : null}
                        <Pressable
                          onPress={() => startEditAccount(acc)}
                          style={{ backgroundColor: palette.bgHover, borderColor: palette.borderSubtle, borderWidth: 1 }}
                          className="flex-row items-center justify-center gap-1 px-3 py-2 rounded-xl"
                        >
                          <Edit3 size={12} color={palette.textPrimary} />
                          <Text style={{ color: palette.textPrimary }} className="text-[11px] font-semibold">Manage</Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </View>
            ) : null}

            {nonEmptyAccountGroups.length === 0 ? (
              <View style={{ backgroundColor: isLight ? '#FFFFFF' : '#161D19', borderColor: palette.borderSubtle, borderWidth: 1 }} className="rounded-2xl py-10 px-4 items-center gap-1.5">
                <Landmark size={30} color={palette.textMuted} />
                <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">No accounts yet</Text>
                <Text style={{ color: palette.textMuted }} className="text-[11px] text-center">
                  Add banks, cards, cash, or import Excel in the More tab.
                </Text>
              </View>
            ) : (
              nonEmptyAccountGroups.map(({ group, accounts, totalBalance: grpTotal }) => (
                <View
                  key={group.id}
                  style={{ backgroundColor: isLight ? '#FFFFFF' : '#161D19', borderColor: palette.borderSubtle, borderWidth: 1 }}
                  className="rounded-2xl p-3 gap-2"
                >
                  <View className="flex-row items-center justify-between px-0.5">
                    <Text style={{ color: palette.textMuted }} className="text-[10.5px] font-bold uppercase tracking-wide">
                      {group.icon} {group.name}
                    </Text>
                    <Text style={{ color: palette.textSecondary, fontVariant: ['tabular-nums'] }} className="text-[11px] font-bold">
                      {formatMoney(grpTotal, defaultCurrency)}
                    </Text>
                  </View>
                  {accounts.map((acc) => {
                    const bal = balances[acc.id] ?? 0;
                    const cardSt = acc.type === 'card' ? cardStatsMap[acc.id] : null;
                    return (
                      <View
                        key={acc.id}
                        style={{ backgroundColor: isLight ? '#F4F8F4' : '#1A211D', borderColor: palette.borderSubtle, borderWidth: 1 }}
                        className="rounded-xl px-3 py-2 gap-2"
                      >
                        <View className="flex-row items-center justify-between gap-2">
                          <Pressable
                            onPress={() => {
                              setAccountFilter(acc.id);
                              setSpendTab('transactions');
                            }}
                            className="flex-row items-center gap-2.5 flex-1 min-w-0"
                          >
                            <View style={{ backgroundColor: `${acc.color}22` }} className="w-8 h-8 rounded-full items-center justify-center">
                              <Text>{acc.icon}</Text>
                            </View>
                            <View className="flex-1 min-w-0">
                              <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold" numberOfLines={1}>
                                {acc.name}
                              </Text>
                              <Text style={{ color: palette.textMuted }} className="text-[10px]">
                                {acc.type.replace('_', ' ')} · Tap to filter
                              </Text>
                            </View>
                          </Pressable>
                          <View className="flex-row items-center gap-1.5">
                            <Text
                              style={{ color: bal < 0 ? palette.fgRose : palette.textPrimary, fontVariant: ['tabular-nums'] }}
                              className="text-xs font-bold mr-1"
                            >
                              {formatMoney(bal, defaultCurrency)}
                            </Text>
                            <Pressable onPress={() => startEditAccount(acc)} hitSlop={6} className="p-1">
                              <Edit3 size={13} color={palette.textSecondary} />
                            </Pressable>
                            <Pressable onPress={() => requestDeleteAccount(acc)} hitSlop={6} className="p-1">
                              <Trash2 size={13} color={palette.fgRose} />
                            </Pressable>
                          </View>
                        </View>

                        {cardSt && (cardSt.hasBillingCycle || cardSt.creditLimit || cardSt.linkedEmis.length > 0) ? (
                          <View style={{ borderTopColor: palette.borderSubtle, borderTopWidth: 1 }} className="pt-1.5 gap-1.5">
                            {cardSt.hasBillingCycle ? (
                              <View className="flex-row items-center justify-between flex-wrap gap-1">
                                <View
                                  style={{
                                    backgroundColor:
                                      cardSt.dueBucket === 'this_month'
                                        ? 'rgba(245,158,11,0.18)'
                                        : cardSt.dueBucket === 'next_month'
                                          ? 'rgba(14,165,233,0.18)'
                                          : 'rgba(16,185,129,0.18)',
                                  }}
                                  className="px-2 py-0.5 rounded-full"
                                >
                                  <Text
                                    style={{
                                      color:
                                        cardSt.dueBucket === 'this_month'
                                          ? palette.fgAmber
                                          : cardSt.dueBucket === 'next_month'
                                            ? palette.fgSky
                                            : palette.fgEmerald,
                                      fontVariant: ['tabular-nums'],
                                    }}
                                    className="text-[10px] font-bold"
                                  >
                                    {cardSt.dueBucket === 'this_month'
                                      ? `Due This Month: ${formatMoney(cardSt.remainingStatementDue, defaultCurrency)}${cardSt.effectiveDueDay ? ` · ${ordinalDay(cardSt.effectiveDueDay)}` : ''}`
                                      : cardSt.dueBucket === 'next_month'
                                        ? cardSt.remainingStatementDue > 0
                                          ? `Next Month: ${formatMoney(cardSt.remainingStatementDue, defaultCurrency)}${cardSt.effectiveDueDay ? ` · ${ordinalDay(cardSt.effectiveDueDay)}` : ''}`
                                          : `Clear ✓ · Unbilled: ${formatMoney(cardSt.unbilledAmount, defaultCurrency)}`
                                        : `Clear ✓ · ${defaultCurrency}0 Due`}
                                  </Text>
                                </View>
                                {cardSt.unbilledAmount > 0 && cardSt.remainingStatementDue > 0 ? (
                                  <Text style={{ color: palette.textMuted, fontVariant: ['tabular-nums'] }} className="text-[9.5px]">
                                    Unbilled: {formatMoney(cardSt.unbilledAmount, defaultCurrency)}
                                  </Text>
                                ) : null}
                              </View>
                            ) : null}

                            {cardSt.creditLimit && cardSt.utilizationPct !== null ? (
                              <View className="gap-0.5">
                                <View className="flex-row justify-between">
                                  <Text style={{ color: palette.textMuted, fontVariant: ['tabular-nums'] }} className="text-[9.5px]">
                                    Limit used: {cardSt.utilizationPct}%
                                  </Text>
                                  <Text style={{ color: palette.textMuted, fontVariant: ['tabular-nums'] }} className="text-[9.5px]">
                                    {formatMoney(cardSt.totalOutstanding, defaultCurrency)} / {formatMoney(cardSt.creditLimit, defaultCurrency)}
                                  </Text>
                                </View>
                                <View style={{ backgroundColor: palette.bgHover }} className="h-1 w-full rounded-full overflow-hidden">
                                  <View
                                    style={{
                                      width: `${cardSt.utilizationPct}%`,
                                      height: '100%',
                                      borderRadius: 99,
                                      backgroundColor:
                                        cardSt.utilizationPct >= 80
                                          ? '#f43f5e'
                                          : cardSt.utilizationPct >= 50
                                            ? '#f59e0b'
                                            : '#10b981',
                                    }}
                                  />
                                </View>
                              </View>
                            ) : null}

                            {cardSt.linkedEmis.length > 0 ? (
                              <View className="gap-1 pt-1">
                                <Text style={{ color: palette.fgRose }} className="text-[9.5px] font-bold uppercase tracking-wide">
                                  Card EMIs ({cardSt.linkedEmis.length})
                                </Text>
                                {cardSt.linkedEmis.map((emiAcc) => {
                                  const es = computeEmiStats(emiAcc, expenses, selectedMonth, moneyAccounts);
                                  return (
                                    <View
                                      key={emiAcc.id}
                                      style={{
                                        backgroundColor: isLight ? '#FFFFFF' : '#141B17',
                                        borderColor: palette.borderSubtle,
                                        borderWidth: 1,
                                      }}
                                      className="rounded-lg px-2.5 py-1.5 gap-1"
                                    >
                                      <View className="flex-row items-center justify-between gap-2">
                                        <Text style={{ color: palette.textPrimary }} className="text-[10.5px] font-semibold flex-1" numberOfLines={1}>
                                          ↳ {emiAcc.icon} {emiAcc.name}
                                        </Text>
                                        <Text
                                          style={{
                                            color:
                                              es.monthlyStatus === 'completed' || es.monthlyStatus === 'paid'
                                                ? palette.fgEmerald
                                                : es.monthlyStatus === 'not_started'
                                                  ? palette.fgSky
                                                  : palette.fgAmber,
                                            fontVariant: ['tabular-nums'],
                                          }}
                                          className="text-[9.5px] font-bold"
                                        >
                                          {es.monthlyStatus === 'completed'
                                            ? 'Done'
                                            : es.monthlyStatus === 'paid'
                                              ? 'Paid ✓'
                                              : es.monthlyStatus === 'not_started'
                                                ? `Starts ${es.startMonth}`
                                                : `${formatMoney(es.dueThisMonth, defaultCurrency)}/mo`}
                                        </Text>
                                      </View>
                                      <View className="flex-row items-center gap-2">
                                        <View style={{ backgroundColor: palette.bgHover, flex: 1 }} className="h-1 rounded-full overflow-hidden">
                                          <View
                                            style={{
                                              width: `${es.progressPct}%`,
                                              height: '100%',
                                              borderRadius: 99,
                                              backgroundColor: es.remainingDue <= 0 ? '#10b981' : '#f43f5e',
                                            }}
                                          />
                                        </View>
                                        <Text style={{ color: palette.textMuted, fontVariant: ['tabular-nums'] }} className="text-[9.5px]">
                                          {es.paidInstallments}/{es.tenureMonths}
                                        </Text>
                                        <Pressable onPress={() => startEditAccount(emiAcc)} hitSlop={6}>
                                          <Text style={{ color: palette.fgSky }} className="text-[9.5px] font-semibold">Edit</Text>
                                        </Pressable>
                                      </View>
                                    </View>
                                  );
                                })}
                              </View>
                            ) : null}
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              ))
            )}
          </View>
        ) : null}

        {/* ==================== TAB 4: MORE (IMPORT / EXPORT / SETTINGS) ==================== */}
        {spendTab === 'more' ? (
          <View className="gap-3">
            <View
              style={{
                backgroundColor: isLight ? 'rgba(16,185,129,0.08)' : 'rgba(16,185,129,0.1)',
                borderColor: 'rgba(16,185,129,0.35)',
                borderWidth: 1,
              }}
              className="rounded-2xl p-3 gap-2.5"
            >
              <View className="flex-row items-center gap-2">
                <FileSpreadsheet size={18} color={palette.fgEmerald} />
                <View className="flex-1">
                  <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">
                    Spend Backup &amp; Excel / CSV (Spend Only)
                  </Text>
                  <Text style={{ color: palette.textMuted }} className="text-[10.5px]">
                    Backup/restore Spend (.json) or import/export Excel &amp; CSV. Subcategory skipped.
                  </Text>
                </View>
              </View>
              {importError ? (
                <Text style={{ color: palette.fgRose }} className="text-[11px] font-semibold">
                  {importError}
                </Text>
              ) : null}
              <View className="flex-row gap-2">
                <Pressable
                  disabled={importingFile}
                  onPress={handlePickImportFile}
                  style={{ backgroundColor: '#10b981', flex: 1 }}
                  className="flex-row items-center justify-center gap-1.5 py-2.5 rounded-xl"
                >
                  {importingFile ? (
                    <ActivityIndicator size="small" color="#052e16" />
                  ) : (
                    <Upload size={14} color="#052e16" />
                  )}
                  <Text className="text-slate-950 text-xs font-bold">
                    {importingFile ? 'Reading…' : 'Import Excel'}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={handleExportCsv}
                  style={{ backgroundColor: palette.bgHover, borderColor: palette.borderSubtle, borderWidth: 1 }}
                  className="flex-row items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl"
                >
                  <Download size={14} color={palette.textPrimary} />
                  <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">CSV</Text>
                </Pressable>
                <Pressable
                  onPress={() => setScanOpen(true)}
                  style={{ backgroundColor: 'rgba(245,158,11,0.16)', borderColor: 'rgba(245,158,11,0.4)', borderWidth: 1 }}
                  className="flex-row items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl"
                >
                  <ScanLine size={14} color="#F59E0B" />
                  <Text style={{ color: isLight ? '#B45309' : '#FBBF24' }} className="text-xs font-bold">Scan</Text>
                </Pressable>
              </View>
              <View style={{ borderTopColor: palette.borderSubtle, borderTopWidth: 1 }} className="pt-2 flex-row gap-2">
                <Pressable
                  onPress={handleBackupSpendJson}
                  style={{
                    backgroundColor: palette.bgHeader,
                    borderColor: 'rgba(245,158,11,0.38)',
                    borderWidth: 1,
                    flex: 1,
                  }}
                  className="flex-row items-center justify-center gap-1.5 py-2 rounded-xl"
                >
                  <Download size={13} color={palette.fgAmber} />
                  <Text style={{ color: palette.fgAmber }} className="text-[11px] font-bold">Backup Spend (.json)</Text>
                </Pressable>
                <Pressable
                  onPress={handleRestoreSpendJson}
                  style={{
                    backgroundColor: palette.bgHeader,
                    borderColor: 'rgba(56,189,248,0.38)',
                    borderWidth: 1,
                    flex: 1,
                  }}
                  className="flex-row items-center justify-center gap-1.5 py-2 rounded-xl"
                >
                  <Upload size={13} color={palette.fgSky} />
                  <Text style={{ color: palette.fgSky }} className="text-[11px] font-bold">Restore Spend (.json)</Text>
                </Pressable>
              </View>
            </View>

            <View
              style={{ backgroundColor: isLight ? '#FFFFFF' : '#161D19', borderColor: palette.borderSubtle, borderWidth: 1 }}
              className="rounded-2xl overflow-hidden"
            >
              <View style={{ backgroundColor: palette.bgHeader, borderBottomColor: palette.borderSubtle, borderBottomWidth: 1 }} className="flex-row p-2 gap-1">
                {(
                  [
                    { id: 'accounts', label: 'Accounts' },
                    { id: 'groups', label: 'Groups' },
                    { id: 'categories', label: 'Cat & Tags' },
                  ] as const
                ).map((t) => (
                  <Pressable
                    key={t.id}
                    onPress={() => setSettingsTab(t.id)}
                    style={{
                      backgroundColor: settingsTab === t.id ? '#F59E0B' : palette.bgHover,
                      flex: 1,
                    }}
                    className="py-1.5 rounded-xl items-center"
                  >
                    <Text
                      style={{ color: settingsTab === t.id ? '#1C1917' : palette.textSecondary }}
                      className="text-[11px] font-bold"
                    >
                      {t.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <View className="p-3 gap-2.5">
                {settingsTab === 'accounts' ? (() => {
                  const selectedGroup = allAccountGroups.find((g) => g.id === accGroupId) || allAccountGroups[0];
                  const groupHints: Record<string, string> = {
                    bank: 'Tracks bank accounts & debit cards (e.g. SBI, HDFC, ICICI).',
                    card: 'Tracks credit card spending & bill balances (e.g. Slice RuPay CC).',
                    cash: 'Tracks cash in hand & UPI wallets (e.g. Cash, PhonePe, Paytm).',
                    investment: 'Tracks mutual funds, SIPs, stocks & FDs.',
                    emi: 'Tracks loans & monthly EMIs with remaining due progress.',
                    other: 'Any other wallet, gift card, or custom account.',
                  };
                  const groupPlaceholders: Record<string, string> = {
                    bank: 'e.g. SBI, HDFC Bank, Axis Debit',
                    card: 'e.g. Slice RuPay CC, Amazon ICICI',
                    cash: 'e.g. Cash, PhonePe Wallet',
                    investment: 'e.g. Zerodha, Mutual Funds, FD',
                    emi: 'e.g. iPhone 16 EMI, Bike Loan',
                    other: 'e.g. Gift Card, Reimbursement',
                  };
                  const isEmiGroup = accType === 'emi' || accGroupId === 'emi';
                  const isCardGroup = accType === 'card' || accGroupId === 'card';
                  return (
                    <>
                    <View style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }} className="rounded-2xl p-3 gap-3">
                      <View className="flex-row items-center justify-between">
                        <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">
                          {editingAccountId ? 'Edit Account' : 'Add New Account'}
                        </Text>
                        {editingAccountId ? (
                          <Pressable onPress={resetAccountForm}>
                            <Text style={{ color: palette.fgRose }} className="text-[10.5px] font-semibold">Cancel</Text>
                          </Pressable>
                        ) : null}
                      </View>

                      <View className="gap-1.5">
                        <View className="flex-row items-center justify-between">
                          <Text style={{ color: palette.textSecondary }} className="text-[10.5px] font-bold uppercase tracking-wide">
                            1. Account Group
                          </Text>
                          <Pressable onPress={() => setSettingsTab('groups')}>
                            <Text style={{ color: palette.fgSky }} className="text-[10.5px] font-semibold">
                              + Custom Group
                            </Text>
                          </Pressable>
                        </View>
                        <View className="flex-row flex-wrap gap-1.5">
                          {allAccountGroups.map((g) => {
                            const active = accGroupId === g.id;
                            return (
                              <Pressable
                                key={g.id}
                                onPress={() => {
                                  setAccGroupId(g.id);
                                  setAccType(accountTypeForGroupId(g.id));
                                }}
                                style={{
                                  backgroundColor: active ? `${g.color}22` : palette.bgHover,
                                  borderColor: active ? g.color : palette.borderSubtle,
                                  borderWidth: 1,
                                }}
                                className="flex-row items-center gap-1.5 px-2.5 py-2 rounded-xl"
                              >
                                <Text className="text-xs">{g.icon}</Text>
                                <Text
                                  style={{ color: active ? palette.textPrimary : palette.textSecondary }}
                                  className="text-[11px] font-semibold"
                                >
                                  {g.name}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                        <Text style={{ color: palette.textMuted }} className="text-[10.5px]">
                          {groupHints[selectedGroup?.id || ''] || `Saved under "${selectedGroup?.name}" group.`}
                        </Text>
                      </View>

                      <View className="gap-1">
                        <Text style={{ color: palette.textSecondary }} className="text-[10.5px] font-bold uppercase tracking-wide">
                          2. Account Name
                        </Text>
                        <TextInput
                          value={accName}
                          onChangeText={setAccName}
                          placeholder={groupPlaceholders[selectedGroup?.id || ''] || 'Enter account name'}
                          placeholderTextColor={palette.textMuted}
                          style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary, borderColor: palette.borderSubtle, borderWidth: 1 }}
                          className="rounded-xl px-3 py-2 text-xs"
                        />
                      </View>

                      {isEmiGroup ? (
                        <View className="gap-2">
                          <Text style={{ color: palette.fgRose }} className="text-[10.5px] font-bold uppercase tracking-wide">
                            3. Loan / EMI Details
                          </Text>
                          <View className="flex-row gap-2">
                            <TextInput value={emiTotal} onChangeText={setEmiTotal} keyboardType="decimal-pad" placeholder="Total due" placeholderTextColor={palette.textMuted} style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary, borderColor: palette.borderSubtle, borderWidth: 1, flex: 1 }} className="rounded-xl px-2.5 py-2 text-xs" />
                            <TextInput value={emiMonthly} onChangeText={setEmiMonthly} keyboardType="decimal-pad" placeholder="Monthly EMI" placeholderTextColor={palette.textMuted} style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary, borderColor: palette.borderSubtle, borderWidth: 1, flex: 1 }} className="rounded-xl px-2.5 py-2 text-xs" />
                          </View>
                          <View className="flex-row gap-2">
                            <TextInput value={emiTenure} onChangeText={setEmiTenure} keyboardType="number-pad" placeholder="Tenure mo" placeholderTextColor={palette.textMuted} style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary, borderColor: palette.borderSubtle, borderWidth: 1, flex: 1 }} className="rounded-xl px-2.5 py-2 text-xs" />
                            <TextInput value={emiPaidBefore} onChangeText={setEmiPaidBefore} keyboardType="number-pad" placeholder="Paid mo" placeholderTextColor={palette.textMuted} style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary, borderColor: palette.borderSubtle, borderWidth: 1, flex: 1 }} className="rounded-xl px-2.5 py-2 text-xs" />
                            <TextInput value={emiDueDay} onChangeText={setEmiDueDay} keyboardType="number-pad" placeholder="Due day" placeholderTextColor={palette.textMuted} style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary, borderColor: palette.borderSubtle, borderWidth: 1, flex: 1 }} className="rounded-xl px-2.5 py-2 text-xs" />
                          </View>
                          <View className="gap-1.5">
                            <Text style={{ color: palette.textMuted }} className="text-[10px] font-semibold">
                              Start Month (Optional, YYYY-MM)
                            </Text>
                            <TextInput
                              value={emiStartMonth}
                              onChangeText={setEmiStartMonth}
                              placeholder="e.g. 2027-02"
                              placeholderTextColor={palette.textMuted}
                              style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary, borderColor: palette.borderSubtle, borderWidth: 1 }}
                              className="rounded-xl px-2.5 py-2 text-xs"
                            />
                          </View>
                          <View className="gap-1.5">
                            <Text style={{ color: palette.textMuted }} className="text-[10px] font-semibold">
                              On Credit Card (Optional)
                            </Text>
                            <View className="flex-row flex-wrap gap-1.5">
                              <Pressable
                                onPress={() => setEmiLinkedAccId('')}
                                style={{
                                  backgroundColor: !emiLinkedAccId ? 'rgba(16,185,129,0.18)' : palette.bgHover,
                                  borderColor: !emiLinkedAccId ? palette.fgEmerald : palette.borderSubtle,
                                  borderWidth: 1,
                                }}
                                className="px-2.5 py-1.5 rounded-xl"
                              >
                                <Text style={{ color: !emiLinkedAccId ? palette.fgEmerald : palette.textSecondary }} className="text-[10.5px] font-semibold">
                                  Direct / Bank EMI
                                </Text>
                              </Pressable>
                              {creditCardAccounts.map((cc) => {
                                const active = emiLinkedAccId === cc.id;
                                return (
                                  <Pressable
                                    key={cc.id}
                                    onPress={() => setEmiLinkedAccId(cc.id)}
                                    style={{
                                      backgroundColor: active ? 'rgba(245,158,11,0.2)' : palette.bgHover,
                                      borderColor: active ? '#F59E0B' : palette.borderSubtle,
                                      borderWidth: 1,
                                    }}
                                    className="px-2.5 py-1.5 rounded-xl"
                                  >
                                    <Text style={{ color: active ? palette.fgAmber : palette.textPrimary }} className="text-[10.5px] font-semibold">
                                      {cc.icon} {cc.name}
                                    </Text>
                                  </Pressable>
                                );
                              })}
                            </View>
                          </View>
                          <Text style={{ color: palette.textMuted }} className="text-[10px]">
                            Short months auto-adjust due day (e.g. 31 → Feb 28/29, Apr 30).
                          </Text>
                          <Pressable onPress={() => handleSaveAccount()} style={{ backgroundColor: '#e11d48' }} className="py-2.5 rounded-xl items-center">
                            <Text className="text-white text-xs font-bold">{editingAccountId ? 'Update Loan / EMI' : 'Add Loan / EMI'}</Text>
                          </Pressable>
                        </View>
                      ) : (
                        <View className="gap-2.5">
                          <View className="gap-1">
                            <Text style={{ color: palette.textSecondary }} className="text-[10.5px] font-bold uppercase tracking-wide">
                              3. Opening Balance
                            </Text>
                            <View className="flex-row gap-2">
                              <TextInput value={accOpening} onChangeText={setAccOpening} keyboardType="decimal-pad" placeholder={`Current balance (${defaultCurrency}0)`} placeholderTextColor={palette.textMuted} style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary, borderColor: palette.borderSubtle, borderWidth: 1, flex: 1 }} className="rounded-xl px-3 py-2 text-xs" />
                              {!isCardGroup ? (
                                <Pressable onPress={() => handleSaveAccount()} style={{ backgroundColor: '#10b981' }} className="px-4 py-2 rounded-xl justify-center">
                                  <Text className="text-slate-950 text-xs font-bold">{editingAccountId ? 'Update' : 'Add Account'}</Text>
                                </Pressable>
                              ) : null}
                            </View>
                          </View>
                          {isCardGroup ? (
                            <View style={{ borderTopColor: palette.borderSubtle, borderTopWidth: 1 }} className="pt-2 gap-2">
                              <Text style={{ color: palette.fgAmber }} className="text-[10.5px] font-bold uppercase tracking-wide">
                                Billing &amp; Limit (Optional)
                              </Text>
                              <View className="flex-row gap-2">
                                <TextInput value={cardStmtDay} onChangeText={setCardStmtDay} keyboardType="number-pad" placeholder="Bill day" placeholderTextColor={palette.textMuted} style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary, borderColor: palette.borderSubtle, borderWidth: 1, flex: 1 }} className="rounded-xl px-2.5 py-2 text-xs" />
                                <TextInput value={cardDueDay} onChangeText={setCardDueDay} keyboardType="number-pad" placeholder="Due day" placeholderTextColor={palette.textMuted} style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary, borderColor: palette.borderSubtle, borderWidth: 1, flex: 1 }} className="rounded-xl px-2.5 py-2 text-xs" />
                                <TextInput value={cardLimit} onChangeText={setCardLimit} keyboardType="decimal-pad" placeholder={`Limit (${defaultCurrency})`} placeholderTextColor={palette.textMuted} style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary, borderColor: palette.borderSubtle, borderWidth: 1, flex: 1 }} className="rounded-xl px-2.5 py-2 text-xs" />
                              </View>
                              <Text style={{ color: palette.textMuted }} className="text-[10px]">
                                Short months auto-adjust (e.g. 31 → Feb 28/29, Apr 30).
                              </Text>
                              <Pressable onPress={() => handleSaveAccount()} style={{ backgroundColor: '#10b981' }} className="py-2.5 rounded-xl items-center">
                                <Text className="text-slate-950 text-xs font-bold">{editingAccountId ? 'Update Credit Card' : 'Add Credit Card'}</Text>
                              </Pressable>
                            </View>
                          ) : null}
                        </View>
                      )}
                    </View>
                    {nonEmptyAccountGroups.length > 0 ? (
                      <View className="gap-2 pt-1">
                        {nonEmptyAccountGroups.map(({ group, accounts, totalBalance: grpTotal }) => (
                          <View key={group.id} className="gap-1.5">
                            <View className="flex-row items-center justify-between px-0.5">
                              <Text style={{ color: palette.textMuted }} className="text-[10px] font-bold uppercase tracking-wide">
                                {group.icon} {group.name} ({accounts.length})
                              </Text>
                              <Text style={{ color: palette.textSecondary, fontVariant: ['tabular-nums'] }} className="text-[10px] font-bold">
                                {formatMoney(grpTotal, defaultCurrency)}
                              </Text>
                            </View>
                            {accounts.map((acc) => {
                              const txCount = countTxForAccount(acc.id);
                              return (
                                <View
                                  key={acc.id}
                                  style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
                                  className="flex-row items-center justify-between px-3 py-2 rounded-xl gap-2"
                                >
                                  <View className="flex-row items-center gap-2 flex-1 min-w-0">
                                    <Text>{acc.icon}</Text>
                                    <View className="flex-1 min-w-0">
                                      <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold" numberOfLines={1}>
                                        {acc.name}
                                      </Text>
                                      <Text style={{ color: palette.textMuted, fontVariant: ['tabular-nums'] }} className="text-[10px]">
                                        {formatMoney(balances[acc.id] ?? 0, defaultCurrency)}{txCount > 0 ? ` · ${txCount} tx` : ''}
                                      </Text>
                                    </View>
                                  </View>
                                  <View className="flex-row items-center gap-2">
                                    <Pressable onPress={() => startEditAccount(acc)} hitSlop={6} className="p-1">
                                      <Edit3 size={13} color={palette.textSecondary} />
                                    </Pressable>
                                    <Pressable onPress={() => requestDeleteAccount(acc)} hitSlop={6} className="p-1">
                                      <Trash2 size={13} color={palette.fgRose} />
                                    </Pressable>
                                  </View>
                                </View>
                              );
                            })}
                          </View>
                        ))}
                      </View>
                    ) : null}
                    </>
                  );
                })() : settingsTab === 'groups' ? (
                  <View className="gap-2">
                    <View style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }} className="rounded-2xl p-2.5 gap-2">
                      <View className="flex-row items-center justify-between">
                        <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">
                          {editingGroupId ? 'Edit Custom Group' : 'Add Custom Group'}
                        </Text>
                        {editingGroupId ? (
                          <Pressable onPress={resetGroupForm}>
                            <Text style={{ color: palette.fgRose }} className="text-[10.5px] font-semibold">Cancel</Text>
                          </Pressable>
                        ) : null}
                      </View>
                      <View className="flex-row flex-wrap gap-1.5">
                        {GROUP_EMOJIS.map((em) => (
                          <Pressable
                            key={em}
                            onPress={() => setGroupEmoji(em)}
                            style={{
                              backgroundColor: groupEmoji === em ? 'rgba(16,185,129,0.2)' : palette.bgHover,
                              borderColor: groupEmoji === em ? '#10b981' : 'transparent',
                              borderWidth: 1,
                            }}
                            className="w-8 h-8 rounded-lg items-center justify-center"
                          >
                            <Text className="text-sm">{em}</Text>
                          </Pressable>
                        ))}
                      </View>
                      <View className="flex-row gap-2">
                        <TextInput value={groupName} onChangeText={setGroupName} placeholder="Group name (Family, Business)" placeholderTextColor={palette.textMuted} style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary, borderColor: palette.borderSubtle, borderWidth: 1, flex: 1 }} className="rounded-xl px-3 py-2 text-xs" />
                        <Pressable onPress={handleAddGroup} style={{ backgroundColor: '#10b981' }} className="px-4 py-2 rounded-xl justify-center">
                          <Text className="text-slate-950 text-xs font-bold">{editingGroupId ? 'Update' : 'Add'}</Text>
                        </Pressable>
                      </View>
                    </View>
                    {groupedAccounts.map(({ group, accounts, totalBalance: grpTotal }) => (
                      <View key={group.id} style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }} className="flex-row items-center justify-between px-3 py-2 rounded-xl">
                        <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold flex-1" numberOfLines={1}>
                          {group.icon} {group.name} <Text style={{ color: palette.textMuted, fontSize: 10 }}>({accounts.length} · {formatMoney(grpTotal, defaultCurrency)})</Text>
                        </Text>
                        {!group.isDefault ? (
                          <View className="flex-row items-center gap-2">
                            <Pressable onPress={() => startEditGroup(group)} hitSlop={6} className="p-1">
                              <Edit3 size={13} color={palette.textSecondary} />
                            </Pressable>
                            <Pressable onPress={() => requestDeleteGroup(group)} hitSlop={6} className="p-1">
                              <Trash2 size={13} color={palette.fgRose} />
                            </Pressable>
                          </View>
                        ) : null}
                      </View>
                    ))}
                  </View>
                ) : settingsTab === 'categories' ? (
                  <View className="gap-2.5">
                    <View className="flex-row gap-1.5">
                      {(['expense', 'income'] as const).map((k) => (
                        <Pressable
                          key={k}
                          onPress={() => setCatKind(k)}
                          style={{ backgroundColor: catKind === k ? (k === 'income' ? '#10b981' : '#e11d48') : palette.bgHover, flex: 1 }}
                          className="py-1.5 rounded-xl items-center"
                        >
                          <Text style={{ color: catKind === k ? '#fff' : palette.textSecondary }} className="text-xs font-bold capitalize">
                            {k} Category
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                    <View className="flex-row gap-2">
                      <TextInput value={catLabel} onChangeText={setCatLabel} placeholder={`New ${catKind} category`} placeholderTextColor={palette.textMuted} style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary, borderColor: palette.borderSubtle, borderWidth: 1, flex: 1 }} className="rounded-xl px-3 py-2 text-xs" />
                      <Pressable onPress={handleAddCategory} style={{ backgroundColor: '#10b981' }} className="px-4 py-2 rounded-xl justify-center">
                        <Text className="text-slate-950 text-xs font-bold">Add</Text>
                      </Pressable>
                    </View>
                    <View style={{ borderTopColor: palette.borderSubtle, borderTopWidth: 1 }} className="pt-2.5 gap-2">
                      <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">Individual Tags</Text>
                      <View className="flex-row gap-2">
                        <TextInput value={newTagInput} onChangeText={setNewTagInput} placeholder="Add tag (GoaTrip, Office)" placeholderTextColor={palette.textMuted} style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary, borderColor: palette.borderSubtle, borderWidth: 1, flex: 1 }} className="rounded-xl px-3 py-2 text-xs" />
                        <Pressable onPress={handleAddTagSetting} style={{ backgroundColor: '#0284c7' }} className="px-4 py-2 rounded-xl justify-center">
                          <Text className="text-white text-xs font-bold">Add</Text>
                        </Pressable>
                      </View>
                      <View className="flex-row flex-wrap gap-1.5">
                        {allAvailableTags.map((tg) => (
                          <View
                            key={tg}
                            style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
                            className="flex-row items-center gap-1 px-2.5 py-1 rounded-full"
                          >
                            <Text style={{ color: palette.textPrimary }} className="text-[11px] font-medium">#{tg}</Text>
                            {moneyTags.some((x) => x.toLowerCase() === tg.toLowerCase()) ? (
                              <Pressable onPress={() => onSaveMoneyTags(moneyTags.filter((x) => x.toLowerCase() !== tg.toLowerCase()))} hitSlop={6}>
                                <X size={11} color={palette.fgRose} />
                              </Pressable>
                            ) : null}
                          </View>
                        ))}
                      </View>
                    </View>
                  </View>
                ) : null}
              </View>
            </View>
          </View>
        ) : null}
      </ScrollView>

      {/* Single Floating + Button (Transactions, Stats & Accounts tabs) */}
      {spendTab !== 'more' ? (
        <Pressable
          onPress={() => openAddModal('expense')}
          accessibilityLabel="Add transaction"
          style={({ pressed }) => ({
            position: 'absolute',
            right: 18,
            bottom: Math.max(bottomInset, 8) + 66,
            width: 54,
            height: 54,
            borderRadius: 16,
            backgroundColor: '#F59E0B',
            alignItems: 'center',
            justifyContent: 'center',
            transform: [{ scale: pressed ? 0.94 : 1 }],
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.3,
            shadowRadius: 8,
            elevation: 7,
            zIndex: 30,
          })}
        >
          <Plus size={25} color="#1C1917" strokeWidth={2.5} />
        </Pressable>
      ) : null}

      {/* 4-Tab Bottom Navigation Bar (Transactions | Stats | Accounts | More) */}
      <View
        style={{
          backgroundColor: palette.bgHeader,
          borderTopColor: palette.borderSubtle,
          borderTopWidth: 1,
          paddingBottom: Math.max(bottomInset, 6),
          paddingTop: 6,
          paddingHorizontal: 8,
        }}
        className="flex-row gap-1"
      >
        {(
          [
            { id: 'transactions', label: 'Transactions', Icon: ReceiptText },
            { id: 'stats', label: 'Stats', Icon: PieChart },
            { id: 'accounts', label: 'Accounts', Icon: Landmark },
            { id: 'more', label: 'More', Icon: SlidersHorizontal },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = spendTab === id;
          const color = active ? (isLight ? '#B45309' : '#FBBF24') : palette.textMuted;
          return (
            <Pressable
              key={id}
              onPress={() => setSpendTab(id)}
              style={{
                backgroundColor: active ? 'rgba(245,158,11,0.14)' : 'transparent',
                flex: 1,
              }}
              className="items-center justify-center py-1.5 rounded-xl gap-0.5"
            >
              <Icon size={17} color={color} />
              <Text style={{ color }} className="text-[10px] font-bold" numberOfLines={1}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Excel / CSV Import Preview Modal */}
      <Modal visible={importPreview !== null} transparent animationType="slide" onRequestClose={() => setImportPreview(null)}>
        <View className="flex-1 justify-end bg-black/60">
          <View
            style={{
              backgroundColor: palette.bgModal,
              borderColor: palette.borderSubtle,
              borderTopWidth: 1,
              paddingBottom: Math.max(insets.bottom, 16),
            }}
            className="rounded-t-3xl p-4 gap-3"
          >
            <View className="flex-row items-center justify-between">
              <View className="flex-1 min-w-0">
                <Text style={{ color: palette.textPrimary }} className="text-sm font-bold">Import Preview</Text>
                <Text style={{ color: palette.textMuted }} className="text-[11px]" numberOfLines={1}>
                  {importPreview?.fileName} · {importPreview?.sheetName}
                </Text>
              </View>
              <Pressable onPress={() => setImportPreview(null)} hitSlop={8}>
                <X size={18} color={palette.textSecondary} />
              </Pressable>
            </View>
            {importPreview ? (
              <>
                <View className="flex-row gap-2">
                  <View style={{ backgroundColor: 'rgba(244,63,94,0.12)', flex: 1 }} className="rounded-xl p-2 items-center">
                    <Text style={{ color: palette.textMuted }} className="text-[10px] font-semibold">Expenses</Text>
                    <Text style={{ color: palette.fgRose }} className="text-sm font-extrabold">{importPreview.plan.counts.expense}</Text>
                  </View>
                  <View style={{ backgroundColor: 'rgba(16,185,129,0.12)', flex: 1 }} className="rounded-xl p-2 items-center">
                    <Text style={{ color: palette.textMuted }} className="text-[10px] font-semibold">Income</Text>
                    <Text style={{ color: palette.fgEmerald }} className="text-sm font-extrabold">{importPreview.plan.counts.income}</Text>
                  </View>
                  <View style={{ backgroundColor: 'rgba(14,165,233,0.12)', flex: 1 }} className="rounded-xl p-2 items-center">
                    <Text style={{ color: palette.textMuted }} className="text-[10px] font-semibold">Transfers</Text>
                    <Text style={{ color: palette.fgSky }} className="text-sm font-extrabold">{importPreview.plan.counts.transfer}</Text>
                  </View>
                </View>
                <View style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }} className="rounded-xl p-3 gap-1.5">
                  <Text style={{ color: palette.textSecondary }} className="text-xs">
                    New accounts: <Text style={{ color: palette.textPrimary, fontWeight: '700' }}>{importPreview.plan.newAccounts.length}</Text> · Categories: <Text style={{ color: palette.textPrimary, fontWeight: '700' }}>{importPreview.plan.newCategories.length}</Text> · #Tags: <Text style={{ color: palette.fgEmerald, fontWeight: '700' }}>{importPreview.plan.newTags.length}</Text>
                  </Text>
                  {importPreview.plan.skippedDuplicates > 0 ? (
                    <Text style={{ color: palette.fgAmber }} className="text-[11px] font-semibold">
                      {importPreview.plan.skippedDuplicates} duplicate row(s) skipped
                    </Text>
                  ) : null}
                  {importPreview.plan.ignoredSubcategoryCount > 0 ? (
                    <Text style={{ color: palette.textMuted }} className="text-[10.5px]">
                      ℹ️ {importPreview.plan.ignoredSubcategoryCount} subcategory cell(s) ignored (Tags used instead).
                    </Text>
                  ) : null}
                </View>
                <View className="flex-row gap-2">
                  <Pressable onPress={() => setImportPreview(null)} style={{ backgroundColor: palette.bgHover, flex: 1 }} className="py-3 rounded-xl items-center">
                    <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">Cancel</Text>
                  </Pressable>
                  <Pressable
                    disabled={importPreview.plan.entries.length === 0}
                    onPress={handleConfirmImport}
                    style={{ backgroundColor: '#10b981', opacity: importPreview.plan.entries.length > 0 ? 1 : 0.45, flex: 1 }}
                    className="py-3 rounded-xl items-center"
                  >
                    <Text className="text-slate-950 text-xs font-bold">Import {importPreview.plan.entries.length} Rows</Text>
                  </Pressable>
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Add / Edit Transaction Modal */}
      <Modal
        visible={txModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setEditingTxId(null);
          setKeypadOpen(false);
          setTxModalOpen(false);
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          className="flex-1 justify-end bg-black/60"
        >
          <View
            style={{
              backgroundColor: palette.bgModal,
              borderColor: palette.borderSubtle,
              borderTopWidth: 1,
              paddingBottom: Math.max(insets.bottom, 12),
            }}
            className="rounded-t-3xl max-h-[92%] overflow-hidden"
          >
            <View className="items-center pt-2 pb-1">
              <View style={{ backgroundColor: palette.borderSubtle }} className="w-10 h-1 rounded-full opacity-80" />
            </View>
            <View
              style={{ borderBottomColor: palette.borderSubtle, borderBottomWidth: 1 }}
              className="flex-row items-center justify-between px-4 pb-3 pt-1"
            >
              <Text style={{ color: palette.textPrimary }} className="text-base font-bold capitalize">
                {editingTxId ? `Edit ${txType}` : `Add ${txType}`}
              </Text>
              <Pressable
                onPress={() => {
                  setEditingTxId(null);
                  setKeypadOpen(false);
                  setTxModalOpen(false);
                }}
                hitSlop={8}
              >
                <X size={20} color={palette.textSecondary} />
              </Pressable>
            </View>
            <ScrollView
              className="p-4"
              keyboardShouldPersistTaps="handled"
              onScrollBeginDrag={() => {
                if (keypadOpen) setKeypadOpen(false);
              }}
              style={{ flexShrink: 1 }}
            >
              <Pressable
                accessible={false}
                onPress={() => {
                  if (keypadOpen) setKeypadOpen(false);
                }}
              >
              <View className="flex-row gap-1.5 mb-3">
                {(['expense', 'income', 'transfer'] as MoneyTxType[]).map((t) => (
                  <Pressable
                    key={t}
                    onPress={() => {
                      if (keypadOpen) setKeypadOpen(false);
                      setTxType(t);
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

              <Pressable
                onPress={() => {
                  Keyboard.dismiss();
                  setKeypadOpen(true);
                }}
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
                <Text style={{ color: palette.textPrimary, fontVariant: ['tabular-nums'] }} className="text-xl font-bold">
                  {defaultCurrency}
                  {txAmount || '0'}
                </Text>
              </Pressable>

              {/* Date & Time */}
              <View className="flex-row gap-2 mb-3">
                <View style={{ flex: 1 }} className="gap-1.5">
                  <Text style={{ color: palette.textSecondary }} className="text-[11px] font-semibold">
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
                    }}
                    className="rounded-xl px-3 py-2 text-xs font-semibold"
                  />
                  <View className="flex-row items-center gap-1.5">
                    <Pressable
                      onPress={() => setTxDate(todayDateKey())}
                      style={{
                        backgroundColor: txDate === todayDateKey() ? 'rgba(16,185,129,0.18)' : palette.bgHover,
                        borderColor: txDate === todayDateKey() ? palette.fgEmerald : palette.borderSubtle,
                        borderWidth: 1,
                      }}
                      className="px-2 py-0.5 rounded-full"
                    >
                      <Text style={{ color: txDate === todayDateKey() ? palette.fgEmerald : palette.textSecondary }} className="text-[10px] font-semibold">
                        Today
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        const d = new Date();
                        d.setDate(d.getDate() - 1);
                        setTxDate(todayDateKey(d));
                      }}
                      style={{ backgroundColor: palette.bgHover, borderColor: palette.borderSubtle, borderWidth: 1 }}
                      className="px-2 py-0.5 rounded-full"
                    >
                      <Text style={{ color: palette.textSecondary }} className="text-[10px] font-semibold">
                        Yesterday
                      </Text>
                    </Pressable>
                  </View>
                </View>
                <View style={{ width: 108 }} className="gap-1.5">
                  <Text style={{ color: palette.textSecondary }} className="text-[11px] font-semibold">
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
                    }}
                    className="rounded-xl px-3 py-2 text-xs font-semibold"
                  />
                  <View className="flex-row items-center gap-1.5">
                    <Pressable
                      onPress={() => setTxTime(nowTimeKey())}
                      style={{ backgroundColor: palette.bgHover, borderColor: palette.borderSubtle, borderWidth: 1 }}
                      className="px-2 py-0.5 rounded-full"
                    >
                      <Text style={{ color: palette.textSecondary }} className="text-[10px] font-semibold">
                        Now
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>

              {/* Account Pickers */}
              <View className="gap-2 mb-3">
                <View>
                  <View className="flex-row items-center justify-between mb-1">
                    <Text style={{ color: palette.textSecondary }} className="text-[11px] font-semibold">
                      {txType === 'income' ? 'Account (Deposit To)' : txType === 'transfer' ? 'From Account' : 'Account (Paid From)'}
                    </Text>
                    <Pressable
                      onPress={() => {
                        setKeypadOpen(false);
                        setTxModalOpen(false);
                        resetAccountForm();
                        setSettingsTab('accounts');
                        setSpendTab('more');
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
                      setPickerMode('account');
                    }}
                    style={{ backgroundColor: palette.bgInputField, borderColor: palette.borderSubtle, borderWidth: 1 }}
                    className="rounded-xl px-3.5 py-2.5 flex-row items-center justify-between"
                  >
                    <Text style={{ color: txAccountId && accountMap.get(txAccountId) ? palette.textPrimary : palette.textMuted }} className="text-sm font-medium flex-1" numberOfLines={1}>
                      {txAccountId && accountMap.get(txAccountId)
                        ? `${accountMap.get(txAccountId)!.icon} ${accountMap.get(txAccountId)!.name}`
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
                        setPickerMode('toAccount');
                      }}
                      style={{ backgroundColor: palette.bgInputField, borderColor: palette.borderSubtle, borderWidth: 1 }}
                      className="rounded-xl px-3.5 py-2.5 flex-row items-center justify-between"
                    >
                      <Text style={{ color: txToAccountId && accountMap.get(txToAccountId) ? palette.textPrimary : palette.textMuted }} className="text-sm font-medium flex-1" numberOfLines={1}>
                        {txToAccountId && accountMap.get(txToAccountId)
                          ? `${accountMap.get(txToAccountId)!.icon} ${accountMap.get(txToAccountId)!.name}`
                          : 'Select destination account'}
                      </Text>
                      <ChevronDown size={16} color={palette.textMuted} />
                    </Pressable>
                  </View>
                ) : null}
              </View>

              {/* Category + Individual Tags */}
              {txType !== 'transfer' ? (
                <View className="gap-2.5 mb-3">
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
                          setSpendTab('more');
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
                      style={{ backgroundColor: palette.bgInputField, borderColor: palette.borderSubtle, borderWidth: 1 }}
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

                  <View className="gap-1.5">
                    <Text style={{ color: palette.textSecondary }} className="text-[11px] font-semibold">
                      Tags (optional)
                    </Text>
                    <View className="flex-row flex-wrap gap-1.5">
                      {normalizeMoneyTags([...allAvailableTags, ...txTags]).map((tag) => {
                        const active = txTags.some((t) => t.toLowerCase() === tag.toLowerCase());
                        return (
                          <Pressable
                            key={tag}
                            onPress={() =>
                              setTxTags((prev) =>
                                prev.some((t) => t.toLowerCase() === tag.toLowerCase())
                                  ? prev.filter((t) => t.toLowerCase() !== tag.toLowerCase())
                                  : [...prev, tag].slice(0, 8)
                              )
                            }
                            style={{
                              backgroundColor: active ? 'rgba(16,185,129,0.2)' : palette.bgHover,
                              borderColor: active ? '#10b981' : palette.borderSubtle,
                              borderWidth: 1,
                            }}
                            className="flex-row items-center gap-1 px-2.5 py-1 rounded-full"
                          >
                            <Text style={{ color: active ? palette.fgEmerald : palette.textSecondary }} className="text-[11px] font-semibold">
                              #{tag}
                            </Text>
                            {active ? <Check size={10} color={palette.fgEmerald} strokeWidth={3} /> : null}
                          </Pressable>
                        );
                      })}
                      {txAddingTag ? (
                        <TextInput
                          value={txNewTagDraft}
                          onChangeText={setTxNewTagDraft}
                          onSubmitEditing={commitTxNewTag}
                          onBlur={commitTxNewTag}
                          placeholder="Tag name"
                          placeholderTextColor={palette.textMuted}
                          autoFocus
                          style={{
                            backgroundColor: palette.bgInputField,
                            color: palette.textPrimary,
                            borderColor: palette.accent,
                            borderWidth: 1,
                            minWidth: 92,
                          }}
                          className="px-2.5 py-1 rounded-full text-[11px]"
                        />
                      ) : (
                        <Pressable
                          onPress={() => setTxAddingTag(true)}
                          style={{
                            backgroundColor: palette.bgHover,
                            borderColor: palette.borderSubtle,
                            borderWidth: 1,
                            borderStyle: 'dashed',
                          }}
                          className="flex-row items-center gap-0.5 px-2.5 py-1 rounded-full"
                        >
                          <Plus size={11} color={palette.textPrimary} />
                          <Text style={{ color: palette.textPrimary }} className="text-[11px] font-semibold">
                            New tag
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  </View>
                </View>
              ) : null}

              <TextInput
                value={txTitle}
                onFocus={() => setKeypadOpen(false)}
                onChangeText={setTxTitle}
                placeholder={txType === 'transfer' ? 'Title (e.g. ATM withdrawal)' : 'Title / Paid to (optional)'}
                placeholderTextColor={palette.textMuted}
                style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary, borderColor: palette.borderSubtle, borderWidth: 1 }}
                className="rounded-xl px-3.5 py-2 text-sm mb-2.5"
              />
              <TextInput
                value={txNote}
                onFocus={() => setKeypadOpen(false)}
                onChangeText={setTxNote}
                placeholder="Note / remark (optional)"
                placeholderTextColor={palette.textMuted}
                style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary, borderColor: palette.borderSubtle, borderWidth: 1 }}
                className="rounded-xl px-3.5 py-2 text-sm mb-3"
              />

              <Pressable
                onPress={handleSaveTx}
                style={{
                  backgroundColor: txType === 'income' ? '#10b981' : txType === 'transfer' ? '#0284c7' : '#e11d48',
                }}
                className="py-3.5 rounded-2xl items-center mb-2"
              >
                <Text className="text-white text-sm font-bold capitalize">
                  {editingTxId ? `Update ${txType}` : `Save ${txType}`}
                </Text>
              </Pressable>
              </Pressable>
            </ScrollView>

            {keypadOpen ? (
              <View
                style={{
                  borderTopColor: palette.borderSubtle,
                  borderTopWidth: 1,
                  backgroundColor: palette.bgHeader,
                  paddingHorizontal: 10,
                  paddingTop: 8,
                  paddingBottom: 6,
                }}
              >
                <AmountKeypad
                  value={txAmount}
                  currency={defaultCurrency}
                  palette={palette}
                  isLight={isLight}
                  onChange={setTxAmount}
                  onDone={() => setKeypadOpen(false)}
                />
              </View>
            ) : null}
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Quick Pay EMI Modal */}
      <Modal visible={Boolean(payingEmiAcc)} transparent animationType="slide" onRequestClose={() => setPayingEmiAcc(null)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} className="flex-1 justify-end bg-black/60">
          <View
            style={{
              backgroundColor: palette.bgModal,
              borderColor: palette.borderSubtle,
              borderTopWidth: 1,
              paddingBottom: Math.max(insets.bottom, 16),
            }}
            className="rounded-t-3xl p-4 gap-3"
          >
            <View className="flex-row items-center justify-between">
              <Text style={{ color: palette.textPrimary }} className="text-base font-bold">
                {payingEmiAcc ? `Pay ${payingEmiAcc.name}` : 'Pay EMI'}
              </Text>
              <Pressable onPress={() => setPayingEmiAcc(null)} hitSlop={8}>
                <X size={20} color={palette.textSecondary} />
              </Pressable>
            </View>
            <View>
              <Text style={{ color: palette.textMuted }} className="text-[11px] font-semibold mb-1">
                EMI Amount ({defaultCurrency})
              </Text>
              <TextInput
                value={payEmiAmount}
                onChangeText={setPayEmiAmount}
                keyboardType="decimal-pad"
                style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary, borderColor: palette.borderSubtle, borderWidth: 1 }}
                className="rounded-xl px-3.5 py-2.5 text-lg font-bold"
              />
            </View>
            <View>
              <Text style={{ color: palette.textMuted }} className="text-[11px] font-semibold mb-1">
                Pay From Account
              </Text>
              <Pressable
                onPress={() => setPickerMode('emiFrom')}
                style={{ backgroundColor: palette.bgInputField, borderColor: palette.borderSubtle, borderWidth: 1 }}
                className="rounded-xl px-3.5 py-2.5 flex-row items-center justify-between"
              >
                <Text style={{ color: payEmiFromId && accountMap.get(payEmiFromId) ? palette.textPrimary : palette.textMuted }} className="text-sm font-medium">
                  {payEmiFromId && accountMap.get(payEmiFromId)
                    ? `${accountMap.get(payEmiFromId)!.icon} ${accountMap.get(payEmiFromId)!.name}`
                    : 'Select account'}
                </Text>
                <ChevronDown size={16} color={palette.textMuted} />
              </Pressable>
            </View>
            <View
              style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
              className="flex-row items-center justify-between p-3 rounded-xl"
            >
              <View className="flex-1 pr-2">
                <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                  Count in monthly expenses
                </Text>
                <Text style={{ color: palette.textMuted }} className="text-[10px]">
                  {payEmiCountExpense ? 'Logs as EMI expense & reduces loan due' : 'Logs as transfer (excluded from expense total)'}
                </Text>
              </View>
              <Switch
                value={payEmiCountExpense}
                onValueChange={setPayEmiCountExpense}
                trackColor={{ false: '#475569', true: '#e11d48' }}
                thumbColor="#fff"
              />
            </View>
            <TextInput
              value={payEmiNote}
              onChangeText={setPayEmiNote}
              placeholder="Note (optional)"
              placeholderTextColor={palette.textMuted}
              style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary, borderColor: palette.borderSubtle, borderWidth: 1 }}
              className="rounded-xl px-3.5 py-2 text-sm"
            />
            <Pressable onPress={handleConfirmPayEmi} style={{ backgroundColor: '#e11d48' }} className="py-3.5 rounded-2xl items-center">
              <Text className="text-white text-sm font-bold">Confirm EMI Payment</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* In-App Scan / Paste Payment Receipt Modal */}
      <Modal visible={scanOpen} transparent animationType="slide" onRequestClose={() => setScanOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} className="flex-1 justify-end bg-black/60">
          <View
            style={{
              backgroundColor: palette.bgModal,
              borderColor: palette.borderSubtle,
              borderTopWidth: 1,
              paddingBottom: Math.max(insets.bottom, 16),
            }}
            className="rounded-t-3xl p-4 gap-3"
          >
            <View className="flex-row items-center justify-between">
              <Text style={{ color: palette.textPrimary }} className="text-base font-bold">
                Scan or Paste Receipt
              </Text>
              <Pressable onPress={() => setScanOpen(false)} hitSlop={8}>
                <X size={20} color={palette.textSecondary} />
              </Pressable>
            </View>
            <Pressable
              onPress={handlePickReceiptImage}
              disabled={scanningOcr}
              style={{
                backgroundColor: 'rgba(245,158,11,0.16)',
                borderColor: 'rgba(245,158,11,0.45)',
                borderWidth: 1,
              }}
              className="flex-row items-center justify-center gap-2 py-3.5 rounded-2xl"
            >
              {scanningOcr ? <ActivityIndicator size="small" color="#F59E0B" /> : <ReceiptText size={17} color="#F59E0B" />}
              <Text style={{ color: palette.fgAmber }} className="text-xs font-bold">
                {scanningOcr ? 'Scanning screenshot…' : 'Pick Payment Screenshot'}
              </Text>
            </Pressable>
            <Text style={{ color: palette.textMuted }} className="text-[11px] font-semibold">
              Or paste UPI / Bank SMS text
            </Text>
            <TextInput
              value={scanPasteText}
              onChangeText={setScanPasteText}
              multiline
              placeholder="e.g. Paid ₹14 to Raghunathan from slice UPI Ref 123456…"
              placeholderTextColor={palette.textMuted}
              style={{
                backgroundColor: palette.bgInputField,
                color: palette.textPrimary,
                borderColor: palette.borderSubtle,
                borderWidth: 1,
                minHeight: 84,
                textAlignVertical: 'top',
              }}
              className="rounded-xl p-3 text-xs"
            />
            <Pressable
              onPress={handleParsePastedReceipt}
              disabled={!scanPasteText.trim()}
              style={{ backgroundColor: '#F59E0B', opacity: scanPasteText.trim() ? 1 : 0.45 }}
              className="py-3.5 rounded-2xl items-center"
            >
              <Text style={{ color: '#1C1917' }} className="text-xs font-bold">
                Extract Transaction
              </Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <ReceiptConfirmSheet
        visible={receiptSheetOpen}
        title="Add to SelfSpace Spend"
        palette={palette}
        isLight={isLight}
        thumbnailUri={scanThumbUri}
        isAutoAdded={false}
        draft={receiptDraft}
        currency={defaultCurrency}
        moneyAccounts={moneyAccounts}
        customMoneyCategories={customMoneyCategories}
        moneySubcategories={moneySubcategories}
        moneyTags={moneyTags}
        expenses={expenses}
        onChange={(patch) => setReceiptDraft((prev) => ({ ...prev, ...patch }))}
        onAddNewTag={(tag) => {
          Promise.resolve(onSaveMoneyTags(normalizeMoneyTags([...moneyTags, tag]))).catch(() => {});
        }}
        onUndoOrCancel={() => {
          setScanThumbUri(null);
          setReceiptSheetOpen(false);
        }}
        onDoneOrSave={handleSaveReceiptSheet}
        undoLabel="Cancel"
        doneLabel="Save"
        onClose={() => setReceiptSheetOpen(false)}
      />

      <ThemedActionSheet
        visible={pickerMode !== null}
        palette={palette}
        title={
          pickerMode === 'account'
            ? txType === 'income' ? 'Deposit To Account' : 'From Account'
            : pickerMode === 'toAccount'
              ? 'To Account'
              : pickerMode === 'emiFrom' || pickerMode === 'emiLinked'
                ? 'Select Payment Account'
                : 'Select Category'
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
                  },
                }))
              )
            : pickerMode === 'emiFrom' || pickerMode === 'emiLinked'
              ? nonEmiAccounts.map((acc) => ({
                  label: `${acc.icon} ${acc.name}`,
                  subtitle: formatMoney(balances[acc.id] ?? 0, defaultCurrency),
                  accent: (pickerMode === 'emiFrom' ? payEmiFromId : emiLinkedAccId) === acc.id,
                  onPress: () => {
                    if (pickerMode === 'emiFrom') setPayEmiFromId(acc.id);
                    else setEmiLinkedAccId(acc.id);
                  },
                }))
              : activeCategories.map((c) => ({
                  label: `${c.emoji} ${c.label}`,
                  accent: txCategory === c.id,
                  onPress: () => setTxCategory(c.id),
                }))
        }
      />

      <ThemedActionSheet
        visible={movingAccount !== null}
        palette={palette}
        title={movingAccount ? `Move "${movingAccount.name}"` : 'Move Account'}
        onClose={() => setMovingAccount(null)}
        actions={
          movingAccount
            ? allAccountGroups.map((g) => ({
                label: `${g.icon} ${g.name}`,
                accent: resolveAccountGroupId(movingAccount, moneyAccountGroups) === g.id,
                onPress: async () => {
                  const target = movingAccount;
                  setMovingAccount(null);
                  await onSaveAccounts(moneyAccounts.map((a) => (a.id === target.id ? { ...a, groupId: g.id } : a)));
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

      {/* Safe Delete Account Modal (checks linked transactions!) */}
      <Modal visible={deleteAccountTarget !== null} transparent animationType="fade" onRequestClose={() => setDeleteAccountTarget(null)}>
        <View className="flex-1 justify-center bg-black/60 px-5">
          <View style={{ backgroundColor: palette.bgModal, borderColor: palette.borderSubtle, borderWidth: 1 }} className="rounded-3xl p-4 gap-3">
            <Text style={{ color: palette.textPrimary }} className="text-sm font-bold">
              Delete "{deleteAccountTarget?.account.name}"?
            </Text>
            {deleteAccountTarget && deleteAccountTarget.txCount > 0 ? (
              <View className="gap-2">
                <Text style={{ color: palette.textSecondary }} className="text-xs">
                  This account has <Text style={{ color: palette.fgAmber, fontWeight: '700' }}>{deleteAccountTarget.txCount} transaction{deleteAccountTarget.txCount === 1 ? '' : 's'}</Text>. Choose where to move them so no data is lost:
                </Text>
                <View className="flex-row flex-wrap gap-1.5">
                  {moneyAccounts
                    .filter((a) => a.id !== deleteAccountTarget.account.id && a.type !== 'emi')
                    .map((a) => {
                      const active = deleteMoveToId === a.id;
                      return (
                        <Pressable
                          key={a.id}
                          onPress={() => setDeleteMoveToId(a.id)}
                          style={{
                            backgroundColor: active ? 'rgba(16,185,129,0.2)' : palette.bgHover,
                            borderColor: active ? palette.fgEmerald : palette.borderSubtle,
                            borderWidth: 1,
                          }}
                          className="px-2.5 py-1.5 rounded-xl"
                        >
                          <Text style={{ color: active ? palette.fgEmerald : palette.textPrimary }} className="text-[11px] font-semibold">
                            {a.icon} {a.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  <Pressable
                    onPress={() => setDeleteMoveToId('__unlink__')}
                    style={{
                      backgroundColor: deleteMoveToId === '__unlink__' ? 'rgba(245,158,11,0.2)' : palette.bgHover,
                      borderColor: deleteMoveToId === '__unlink__' ? '#F59E0B' : palette.borderSubtle,
                      borderWidth: 1,
                    }}
                    className="px-2.5 py-1.5 rounded-xl"
                  >
                    <Text style={{ color: deleteMoveToId === '__unlink__' ? palette.fgAmber : palette.textSecondary }} className="text-[11px] font-semibold">
                      Keep (No Account)
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <Text style={{ color: palette.textSecondary }} className="text-xs">
                No transactions are linked to this account. It can be safely deleted.
              </Text>
            )}
            <View className="flex-row gap-2 pt-1">
              <Pressable onPress={() => setDeleteAccountTarget(null)} style={{ backgroundColor: palette.bgHover, flex: 1 }} className="py-2.5 rounded-xl items-center">
                <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">Cancel</Text>
              </Pressable>
              <Pressable onPress={confirmDeleteAccount} style={{ backgroundColor: '#e11d48', flex: 1 }} className="py-2.5 rounded-xl items-center">
                <Text className="text-white text-xs font-bold">
                  {deleteAccountTarget && deleteAccountTarget.txCount > 0 ? 'Move & Delete' : 'Delete'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Safe Delete Group Modal (checks linked accounts & transactions!) */}
      <ThemedConfirmModal
        visible={deleteGroupTarget !== null}
        palette={palette}
        title={`Delete group "${deleteGroupTarget?.group.name || ''}"?`}
        message={
          deleteGroupTarget && deleteGroupTarget.accCount > 0
            ? `This group contains ${deleteGroupTarget.accCount} account${deleteGroupTarget.accCount === 1 ? '' : 's'} (${deleteGroupTarget.txCount} transaction${deleteGroupTarget.txCount === 1 ? '' : 's'}). Deleting it will safely move those accounts to their default groups — no data will be lost.`
            : 'This group has no accounts. Delete it?'
        }
        confirmLabel={deleteGroupTarget && deleteGroupTarget.accCount > 0 ? 'Move & Delete' : 'Delete'}
        danger
        onCancel={() => setDeleteGroupTarget(null)}
        onConfirm={confirmDeleteGroup}
      />
    </View>
  );
}
