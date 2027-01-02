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
  TouchableOpacity,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import * as XLSX from 'xlsx';
import {
  ArrowLeft,
  Calendar,
  CalendarClock,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  FileSpreadsheet,
  Landmark,
  NotebookPen,
  PieChart,
  Pin,
  Plus,
  ReceiptText,
  ScanLine,
  Search,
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
  SPEND_NOTE_COLOR_IDS,
  SPEND_NOTE_COLOR_MAP,
  accountTypeForGroupId,
  buildMonthCalendarWeeks,
  computeAccountBalances,
  computeCardStatementStats,
  computeEmiStats,
  computeLiquidBalance,
  defaultGroupIdForAccountType,
  formatCompactCalendarAmount,
  formatDateGroupLabel,
  formatDayHeaderParts,
  formatDisplayTime12h,
  formatMoney,
  formatMonthLabel,
  getAllAccountGroups,
  getAllAvailableMoneyTags,
  getAllMoneyCategories,
  getEffectiveEntryTags,
  getHubTabAccent,
  getMoneyCategoryMeta,
  groupMoneyAccounts,
  normalizeMoneyTags,
  normalizeSpendDailyNotes,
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
  type HubAccentResolved,
  type MoneyAccount,
  type MoneyAccountGroup,
  type MoneyCategory,
  type MoneyTxType,
  type SpendDailyNote,
  type SpendNoteColorId,
} from '../lib/superFeatures';
import type { Message, Project } from '../lib/types';
import { AmountKeypad } from './AmountKeypad';
import {
  CalendarDatePickerModal,
  TimePickerModal,
  formatReadableDateChip,
  formatReadableTimeChip,
} from './DateTimePickerModal';
import { FloatingActionButton } from './FloatingActionButton';
import { ReceiptConfirmSheet, type AboutMoneyDraft } from './ReceiptConfirmSheet';
import { ThemedActionSheet, ThemedConfirmModal } from './ThemedSheet';

interface ExpensesPanelProps {
  expenses: ExpenseEntry[];
  moneyAccounts: MoneyAccount[];
  moneyAccountGroups: MoneyAccountGroup[];
  customMoneyCategories: MoneyCategory[];
  moneySubcategories: Record<string, string[]>;
  moneyTags: string[];
  spendDailyNotes?: SpendDailyNote[];
  defaultCurrency: CurrencySymbol;
  messages: Message[];
  projects: Project[];
  palette: ThemePalette;
  isLight: boolean;
  accent?: HubAccentResolved;
  searchOpen?: boolean;
  onCloseSearch?: () => void;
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
  onSaveSpendDailyNotes?: (next: SpendDailyNote[]) => Promise<void> | void;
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
  spendDailyNotes = [],
  defaultCurrency,
  messages,
  projects,
  palette,
  isLight,
  accent: accentProp,
  searchOpen = false,
  onCloseSearch,
  bottomInset,
  settingsOpen,
  onCloseSettings,
  onOpenSettings,
  onSaveExpenses,
  onSaveAccounts,
  onSaveAccountGroups,
  onSaveCustomCategories,
  onSaveMoneyTags,
  onSaveSpendDailyNotes,
  onSaveDefaultCurrency,
  onScroll,
  onToast,
}: ExpensesPanelProps) {
  const insets = useSafeAreaInsets();
  const spendAccent = accentProp || getHubTabAccent('spend', undefined, isLight);
  const currentMonthKey = todayDateKey().slice(0, 7);
  const [spendTab, setSpendTab] = useState<'transactions' | 'stats' | 'accounts' | 'more'>('transactions');
  const [txViewMode, setTxViewMode] = useState<'daily' | 'calendar' | 'note'>('daily');
  const [statsKind, setStatsKind] = useState<'expense' | 'income'>('expense');
  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey);
  const [selectedCalDate, setSelectedCalDate] = useState(todayDateKey());
  const [typeFilter, setTypeFilter] = useState<'all' | MoneyTxType>('all');
  const [spendQuery, setSpendQuery] = useState('');
  // Daily Note Editor state
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDate, setNoteDate] = useState(todayDateKey());
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [noteColor, setNoteColor] = useState<SpendNoteColorId>('default');
  const [notePinned, setNotePinned] = useState(false);
  const [noteDatePickerOpen, setNoteDatePickerOpen] = useState(false);
  const [confirmDeleteNote, setConfirmDeleteNote] = useState<SpendDailyNote | null>(null);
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
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [timePickerOpen, setTimePickerOpen] = useState(false);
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

  const normalizedSpendQuery = spendQuery.trim().toLowerCase();

  const filtered = useMemo(() => {
    return tagScopedEntries.filter((e) => {
      const t = e.type || 'expense';
      if (typeFilter !== 'all' && t !== typeFilter) return false;
      if (normalizedSpendQuery) {
        const accName = e.accountId ? accountMap.get(e.accountId)?.name || '' : '';
        const toName = e.toAccountId ? accountMap.get(e.toAccountId)?.name || '' : '';
        const catLabel = getMoneyCategoryMeta(e.category, customMoneyCategories)?.label || '';
        const tagsStr = getEffectiveEntryTags(e).join(' ');
        const hay = `${e.title || ''} ${e.note || ''} ${catLabel} ${accName} ${toName} ${tagsStr} ${e.amount ?? ''}`.toLowerCase();
        if (!hay.includes(normalizedSpendQuery)) return false;
      }
      return true;
    });
  }, [tagScopedEntries, typeFilter, normalizedSpendQuery, accountMap, customMoneyCategories]);

  const normalizedNotes = useMemo(
    () => normalizeSpendDailyNotes(spendDailyNotes),
    [spendDailyNotes]
  );

  const monthNotes = useMemo(
    () =>
      normalizedNotes.filter((n) => {
        if (!n.date.startsWith(selectedMonth)) return false;
        if (normalizedSpendQuery) {
          const hay = `${n.title || ''} ${n.body || ''}`.toLowerCase();
          if (!hay.includes(normalizedSpendQuery)) return false;
        }
        return true;
      }),
    [normalizedNotes, selectedMonth, normalizedSpendQuery]
  );

  const notesByDate = useMemo(() => {
    const map = new Map<string, SpendDailyNote[]>();
    for (const n of normalizedNotes) {
      const arr = map.get(n.date) || [];
      arr.push(n);
      map.set(n.date, arr);
    }
    return map;
  }, [normalizedNotes]);

  const dayTotalsByDate = useMemo(() => {
    const map = new Map<string, { income: number; expense: number; net: number; count: number }>();
    for (const item of filtered) {
      const key = item.date || today;
      const cur = map.get(key) || { income: 0, expense: 0, net: 0, count: 0 };
      const k = item.type || 'expense';
      if (k === 'income') {
        cur.income += item.amount;
        cur.net += item.amount;
      } else if (k === 'expense') {
        cur.expense += item.amount;
        cur.net -= item.amount;
      }
      cur.count += 1;
      map.set(key, cur);
    }
    return map;
  }, [filtered, today]);

  const calendarWeeks = useMemo(
    () => buildMonthCalendarWeeks(selectedMonth, today),
    [selectedMonth, today]
  );

  const activeCalDate = selectedCalDate.startsWith(selectedMonth)
    ? selectedCalDate
    : selectedMonth === currentMonthKey
      ? today
      : `${selectedMonth}-01`;

  const selectedDayItems = useMemo(
    () =>
      filtered
        .filter((e) => (e.date || today) === activeCalDate)
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))),
    [filtered, activeCalDate, today]
  );

  const selectedDayNotes = useMemo(
    () => notesByDate.get(activeCalDate) || [],
    [notesByDate, activeCalDate]
  );

  const groupedByDate = useMemo(() => {
    const map = new Map<string, ExpenseEntry[]>();
    for (const item of filtered) {
      const key = item.date || today;
      const arr = map.get(key) || [];
      arr.push(item);
      map.set(key, arr);
    }
    // Also surface dates that have a Daily Note when viewing "All" so notes appear inline right under their date
    if (typeFilter === 'all' && accountFilter === 'all' && tagFilter === 'all') {
      for (const n of monthNotes) {
        if (!map.has(n.date)) map.set(n.date, []);
      }
    }
    return Array.from(map.entries())
      .sort((a, b) => String(b[0]).localeCompare(String(a[0])))
      .map(([dateKey, items]) => {
        const sortedItems = [...items].sort((a, b) =>
          String(b.createdAt).localeCompare(String(a.createdAt))
        );
        let dayIncome = 0;
        let dayExpense = 0;
        for (const it of sortedItems) {
          const k = it.type || 'expense';
          if (k === 'income') dayIncome += it.amount;
          else if (k === 'expense') dayExpense += it.amount;
        }
        return {
          dateKey,
          items: sortedItems,
          dayNotes: notesByDate.get(dateKey) || [],
          dayIncome,
          dayExpense,
          dayNet: dayIncome - dayExpense,
        };
      });
  }, [filtered, today, typeFilter, accountFilter, tagFilter, monthNotes, notesByDate]);

  const monthNoteGroups = useMemo(() => {
    const map = new Map<string, SpendDailyNote[]>();
    for (const n of monthNotes) {
      const arr = map.get(n.date) || [];
      arr.push(n);
      map.set(n.date, arr);
    }
    return Array.from(map.entries()).sort((a, b) => String(b[0]).localeCompare(String(a[0])));
  }, [monthNotes]);

  const activeCategories = useMemo(
    () => getAllMoneyCategories(customMoneyCategories, txType === 'income' ? 'income' : 'expense'),
    [customMoneyCategories, txType]
  );

  function openAddNoteModal(dateOverride?: string) {
    setEditingNoteId(null);
    setNoteDate(dateOverride || activeCalDate || today);
    setNoteTitle('');
    setNoteBody('');
    setNoteColor('default');
    setNotePinned(false);
    setNoteDatePickerOpen(false);
    setNoteModalOpen(true);
  }

  function openEditNoteModal(note: SpendDailyNote) {
    setEditingNoteId(note.id);
    setNoteDate(note.date);
    setNoteTitle(note.title || '');
    setNoteBody(note.body || '');
    setNoteColor(note.color || 'default');
    setNotePinned(Boolean(note.pinned));
    setNoteDatePickerOpen(false);
    setNoteModalOpen(true);
  }

  async function handleSaveDailyNote() {
    const t = noteTitle.trim();
    const b = noteBody.trim();
    if (!t && !b) {
      onToast('Write a title or note first');
      return;
    }
    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(noteDate) ? noteDate : today;
    const entry: SpendDailyNote = {
      id: editingNoteId || uuid(),
      date: cleanDate,
      title: t,
      body: b,
      color: noteColor,
      pinned: notePinned,
      updatedAt: new Date().toISOString(),
    };
    const next = editingNoteId
      ? normalizedNotes.map((n) => (n.id === editingNoteId ? entry : n))
      : [entry, ...normalizedNotes];
    await onSaveSpendDailyNotes?.(normalizeSpendDailyNotes(next));
    setNoteModalOpen(false);
    setSelectedCalDate(cleanDate);
    setSelectedMonth(cleanDate.slice(0, 7));
    onToast(editingNoteId ? 'Note updated' : 'Note added');
  }

  async function handleConfirmDeleteNote() {
    if (!confirmDeleteNote) return;
    const next = normalizedNotes.filter((n) => n.id !== confirmDeleteNote.id);
    await onSaveSpendDailyNotes?.(next);
    setConfirmDeleteNote(null);
    setNoteModalOpen(false);
    onToast('Note deleted');
  }

  function openAddModal(nextType: MoneyTxType = 'expense', dateOverride?: string) {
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
    setTxDate(
      dateOverride && /^\d{4}-\d{2}-\d{2}$/.test(dateOverride)
        ? dateOverride
        : selectedMonth === currentMonthKey
          ? todayDateKey()
          : `${selectedMonth}-01`
    );
    setTxTime(nowTimeKey());
    setKeypadOpen(false);
    setPickerMode(null);
    setTxModalOpen(true);
  }

  function openEditTxModal(item: ExpenseEntry) {
    if (!item || item.fromMessageId) return;
    const kind: MoneyTxType = item.type || 'expense';
    const catLabel = kind === 'transfer' ? 'Transfer' : getMoneyCategoryMeta(item.category, customMoneyCategories).label;
    setEditingTxId(item.id);
    setTxType(kind);
    setTxAmount(item.amount != null ? String(item.amount) : '');
    if (kind === 'transfer') {
      setTxTitle(item.title || '');
      setTxNote(item.note || '');
    } else {
      const legacyTitle =
        item.title && item.title !== catLabel && !String(item.note || '').startsWith(item.title)
          ? item.title
          : '';
      setTxTitle('');
      setTxNote([legacyTitle, item.note || ''].filter(Boolean).join('\n'));
    }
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

  async function handleSaveTx(keepOpen = false) {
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
    const cleanNote = txNote.trim().slice(0, 2000);
    const firstDescLine = cleanNote.split(/\r?\n/).find((l) => l.trim())?.trim().slice(0, 60) || '';
    const existingTx = editingTxId ? expenses.find((x) => x.id === editingTxId) : null;
    const entry: ExpenseEntry = {
      id: existingTx ? existingTx.id : uuid(),
      type: txType,
      title:
        txType === 'transfer'
          ? txTitle.trim() ||
            `${accountMap.get(txAccountId)?.name || 'From'} → ${accountMap.get(txToAccountId)?.name || 'To'}`
          : firstDescLine || getMoneyCategoryMeta(txCategory, customMoneyCategories).label,
      amount: Math.round(amt * 100) / 100,
      currency: existingTx?.currency || defaultCurrency,
      category: txType === 'transfer' ? 'transfer' : txCategory,
      ...(cleanTags.length > 0 ? { tags: cleanTags } : {}),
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
    if (keepOpen && !existingTx) {
      setTxAmount('');
      setTxTitle('');
      setTxNote('');
      setTxTags([]);
      setTxAddingTag(false);
      setTxNewTagDraft('');
      setKeypadOpen(false);
      onToast(`Saved ${formatMoney(amt, entry.currency)} — add next`);
      return;
    }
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

  async function runReceiptOcrFromUri(uri: string) {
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
        note: parsed.breakdown || '',
        accountId: parsed.matchedAccountId || nonEmiAccounts[0]?.id || '',
        date: parsed.date || todayDateKey(),
        time: parsed.time || nowTimeKey(),
      });
      setScanOpen(false);
      setReceiptSheetOpen(true);
    } finally {
      setScanningOcr(false);
    }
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
      await runReceiptOcrFromUri(res.assets[0].uri);
    } catch {
      onToast('Could not read receipt screenshot');
    }
  }

  async function handleCaptureBillPhoto() {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        onToast('Camera permission required to scan bills');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.85,
      });
      if (res.canceled || !res.assets?.length) return;
      await runReceiptOcrFromUri(res.assets[0].uri);
    } catch {
      onToast('Could not open camera for bill scan');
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
      note: parsed.breakdown || '',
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
    const cleanNote = String(receiptDraft.note || '').trim().slice(0, 2000);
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
    <View style={{ flex: 1, backgroundColor: 'transparent' }}>
      <ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{
          paddingHorizontal: 12,
          paddingTop: 8,
          paddingBottom: Math.max(bottomInset, 8) + 148,
          gap: 8,
        }}
      >
        {/* Scoped Spend-only Search (transactions, categories, accounts, tags & dated notes!) */}
        {searchOpen || spendQuery ? (
          <View
            style={{
              backgroundColor: palette.bgInputField,
              borderColor: spendAccent.border,
              borderWidth: 1,
              borderRadius: 12,
              paddingHorizontal: 10,
              paddingVertical: 6,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <Search size={14} color={spendAccent.fg} />
            <TextInput
              value={spendQuery}
              onChangeText={setSpendQuery}
              placeholder="Search Spend transactions, tags & notes…"
              placeholderTextColor={palette.textMuted}
              autoFocus={searchOpen}
              style={{ color: palette.textPrimary, flex: 1, fontSize: 12.5, paddingVertical: 2 }}
            />
            <Pressable
              onPress={() => {
                setSpendQuery('');
                onCloseSearch?.();
              }}
              hitSlop={8}
            >
              <X size={14} color={palette.textMuted} />
            </Pressable>
          </View>
        ) : null}

        {/* Compact Unified Month + View + Summary Header (reclaims ~100px so Transactions lead!) */}
        {spendTab === 'transactions' || spendTab === 'stats' ? (
          <View
            style={{
              backgroundColor: palette.glassBg,
              borderColor: palette.glassBorder,
              borderWidth: 1,
            }}
            className="rounded-2xl overflow-hidden"
          >
            {/* Row 1: Month selector + smaller subtle Scan button */}
            <View className="flex-row items-center justify-between gap-2 px-2 py-1">
              <View className="flex-row items-center gap-0.5">
                <Pressable
                  onPress={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
                  hitSlop={8}
                  className="w-7 h-7 rounded-full items-center justify-center"
                >
                  <ChevronLeft size={18} color={palette.textSecondary} />
                </Pressable>
                <Pressable onPress={() => setSelectedMonth(currentMonthKey)} hitSlop={6}>
                  <Text style={{ color: palette.textPrimary }} className="text-sm font-bold px-1">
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
              <Pressable
                onPress={() => setScanOpen(true)}
                hitSlop={8}
                style={{ backgroundColor: palette.bgHover }}
                className="w-7 h-7 rounded-lg items-center justify-center"
                accessibilityLabel="Scan or paste payment receipt"
              >
                <ScanLine size={14} color={spendAccent.fg} />
              </Pressable>
            </View>

            {spendTab === 'transactions' ? (
              <>
                {/* Row 2: Slim Daily / Calendar / Note underline sub-tabs */}
                <View
                  style={{
                    borderTopColor: palette.glassBorder,
                    borderTopWidth: 1,
                  }}
                  className="flex-row"
                >
                  {(
                    [
                      { id: 'daily', label: 'Daily' },
                      { id: 'calendar', label: 'Calendar' },
                      { id: 'note', label: monthNotes.length > 0 ? `Note (${monthNotes.length})` : 'Note' },
                    ] as const
                  ).map((sub) => {
                    const active = txViewMode === sub.id;
                    return (
                      <TouchableOpacity
                        key={sub.id}
                        activeOpacity={0.75}
                        onPress={() => setTxViewMode(sub.id)}
                        style={{
                          flex: 1,
                          alignItems: 'center',
                          paddingVertical: 6,
                          borderBottomWidth: 2,
                          borderBottomColor: active ? spendAccent.solidBg : 'transparent',
                        }}
                      >
                        <Text
                          style={{
                            color: active ? palette.textPrimary : palette.textMuted,
                            fontSize: 12,
                            fontWeight: active ? '700' : '600',
                          }}
                        >
                          {sub.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Row 3: Ultra-compact inline Income | Expenses | Total row (no nested card chrome!) */}
                {txViewMode !== 'note' ? (
                  <View
                    style={{
                      borderTopColor: palette.glassBorder,
                      borderTopWidth: 1,
                      backgroundColor: isLight ? 'rgba(0,0,0,0.03)' : 'rgba(0,0,0,0.16)',
                    }}
                    className="flex-row py-1.5 px-1"
                  >
                    <View className="flex-1 items-center px-1">
                      <Text style={{ color: palette.textMuted }} className="text-xs font-medium">
                        Income
                      </Text>
                      <Text
                        style={{ color: palette.fgEmerald, fontVariant: ['tabular-nums'] }}
                        className="text-sm font-extrabold mt-0.5"
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.75}
                      >
                        {formatMoney(monthStats.income, defaultCurrency)}
                      </Text>
                    </View>
                    <View
                      style={{
                        borderLeftColor: palette.glassBorder,
                        borderLeftWidth: 1,
                        borderRightColor: palette.glassBorder,
                        borderRightWidth: 1,
                      }}
                      className="flex-1 items-center px-1"
                    >
                      <Text style={{ color: palette.textMuted }} className="text-xs font-medium">
                        Expenses
                      </Text>
                      <Text
                        style={{ color: palette.fgRose, fontVariant: ['tabular-nums'] }}
                        className="text-sm font-extrabold mt-0.5"
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.75}
                      >
                        {formatMoney(monthStats.expense, defaultCurrency)}
                      </Text>
                    </View>
                    <View className="flex-1 items-center px-1">
                      <Text style={{ color: palette.textMuted }} className="text-xs font-medium">
                        Total
                      </Text>
                      <Text
                        style={{
                          color: monthStats.net < 0 ? palette.fgRose : palette.textPrimary,
                          fontVariant: ['tabular-nums'],
                        }}
                        className="text-sm font-extrabold mt-0.5"
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.75}
                      >
                        {formatMoney(monthStats.net, defaultCurrency)}
                      </Text>
                    </View>
                  </View>
                ) : null}
              </>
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
            <Text style={{ color: palette.fgEmerald }} className="text-xs font-semibold flex-1" numberOfLines={2}>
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
            {/* Filters kept visible for Daily & Calendar views */}
            {txViewMode !== 'note' ? (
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
                        <TouchableOpacity
                          key={f.id}
                          activeOpacity={0.75}
                          onPress={() => setTypeFilter(f.id)}
                          style={{
                            backgroundColor: active ? spendAccent.soft : palette.bgHover,
                            borderColor: active ? spendAccent.border : palette.borderSubtle,
                            borderWidth: 1,
                            paddingHorizontal: 12,
                            paddingVertical: 5,
                            borderRadius: 999,
                          }}
                        >
                          <Text
                            style={{ color: active ? spendAccent.fg : palette.textSecondary }}
                            className="text-xs font-semibold"
                          >
                            {f.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                    {activeFilterAccount ? (
                      <TouchableOpacity
                        activeOpacity={0.75}
                        onPress={() => setAccountFilter('all')}
                        style={{
                          backgroundColor: 'rgba(14,165,233,0.18)',
                          borderColor: 'rgba(14,165,233,0.5)',
                          borderWidth: 1,
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: 999,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <Text style={{ color: palette.fgSky }} className="text-xs font-semibold">
                          {activeFilterAccount.icon} {activeFilterAccount.name}
                        </Text>
                        <X size={11} color={palette.fgSky} />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </ScrollView>

                {monthTags.length > 0 ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View className="flex-row gap-1.5">
                      <TouchableOpacity
                        activeOpacity={0.75}
                        onPress={() => setTagFilter('all')}
                        style={{
                          backgroundColor: tagFilter === 'all' ? 'rgba(16,185,129,0.2)' : 'transparent',
                          borderColor: tagFilter === 'all' ? '#10b981' : palette.borderSubtle,
                          borderWidth: 1,
                          paddingHorizontal: 10,
                          paddingVertical: 4,
                          borderRadius: 999,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <Tag size={10} color={tagFilter === 'all' ? palette.fgEmerald : palette.textMuted} />
                        <Text
                          style={{ color: tagFilter === 'all' ? palette.fgEmerald : palette.textMuted }}
                          className="text-xs font-semibold"
                        >
                          All tags
                        </Text>
                      </TouchableOpacity>
                      {monthTags.map((t) => {
                        const active = tagFilter === t;
                        return (
                          <TouchableOpacity
                            key={t}
                            activeOpacity={0.75}
                            onPress={() => setTagFilter(active ? 'all' : t)}
                            style={{
                              backgroundColor: active ? 'rgba(16,185,129,0.2)' : 'transparent',
                              borderColor: active ? '#10b981' : palette.borderSubtle,
                              borderWidth: 1,
                              paddingHorizontal: 10,
                              paddingVertical: 4,
                              borderRadius: 999,
                            }}
                          >
                            <Text
                              style={{ color: active ? palette.fgEmerald : palette.textSecondary }}
                              className="text-xs font-semibold"
                            >
                              #{t}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </ScrollView>
                ) : null}
              </>
            ) : null}

            {/* --- SUB-VIEW A: OPTIMIZED DAY-WISE LIST --- */}
            {txViewMode === 'daily' ? (
              groupedByDate.length === 0 ? (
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
                <View className="gap-2.5">
                  {groupedByDate.map(({ dateKey, items, dayNotes, dayIncome, dayExpense }) => {
                    const hdr = formatDayHeaderParts(dateKey);
                    const badgeBg = hdr.isSunday
                      ? 'rgba(244,63,94,0.18)'
                      : hdr.isSaturday
                        ? 'rgba(56,189,248,0.2)'
                        : palette.bgHover;
                    const badgeColor = hdr.isSunday
                      ? isLight
                        ? '#E11D48'
                        : '#FB7185'
                      : hdr.isSaturday
                        ? isLight
                          ? '#0284C7'
                          : '#38BDF8'
                        : palette.textSecondary;
                    return (
                      <View
                        key={dateKey}
                        style={{
                          backgroundColor: palette.glassBg,
                          borderColor: palette.glassBorder,
                          borderWidth: 1,
                        }}
                        className="rounded-2xl overflow-hidden"
                      >
                        {/* Optimized Day Header: Date + Weekday + Month.Year | Income | Expense */}
                        <View
                          style={{
                            borderBottomColor: palette.glassBorder,
                            borderBottomWidth: items.length > 0 || dayNotes.length > 0 ? 1 : 0,
                            backgroundColor: palette.glassElevated,
                          }}
                          className="flex-row items-center justify-between px-4 py-2"
                        >
                          <View className="flex-row items-center gap-2 flex-1 min-w-0">
                            <Text
                              style={{ color: palette.textPrimary, fontVariant: ['tabular-nums'] }}
                              className="text-base font-extrabold leading-5"
                            >
                              {hdr.dayStr}
                            </Text>
                            <View
                              style={{ backgroundColor: badgeBg }}
                              className="px-1.5 py-0.5 rounded"
                            >
                              <Text style={{ color: badgeColor }} className="text-xs font-bold">
                                {hdr.weekday}
                              </Text>
                            </View>
                            <Text
                              style={{ color: palette.textMuted, fontVariant: ['tabular-nums'] }}
                              className="text-xs font-semibold"
                            >
                              {hdr.monthYear}
                            </Text>
                            <TouchableOpacity
                              activeOpacity={0.7}
                              onPress={() => openAddNoteModal(dateKey)}
                              hitSlop={6}
                              style={{
                                marginLeft: 4,
                                paddingHorizontal: 6,
                                paddingVertical: 2,
                                borderRadius: 6,
                                backgroundColor: palette.bgHover,
                              }}
                              accessibilityLabel={`Add note for ${dateKey}`}
                            >
                              <Text style={{ color: palette.textMuted }} className="text-xs font-bold">
                                + Note
                              </Text>
                            </TouchableOpacity>
                          </View>
                          <View className="flex-row items-center gap-3 shrink-0">
                            <Text
                              style={{
                                color: dayIncome > 0 ? '#10b981' : palette.textMuted,
                                fontVariant: ['tabular-nums'],
                              }}
                              className="text-xs font-bold"
                            >
                              {formatMoney(dayIncome, defaultCurrency)}
                            </Text>
                            <Text
                              style={{
                                color: dayExpense > 0 ? (isLight ? '#DC2626' : '#FB7185') : palette.textMuted,
                                fontVariant: ['tabular-nums'],
                              }}
                              className="text-xs font-bold"
                            >
                              {formatMoney(dayExpense, defaultCurrency)}
                            </Text>
                          </View>
                        </View>

                        {/* Inline Dated Note strip(s) right under date header */}
                        {dayNotes.map((n) => {
                          const c = SPEND_NOTE_COLOR_MAP[n.color || 'default'] || SPEND_NOTE_COLOR_MAP.default;
                          return (
                            <TouchableOpacity
                              key={n.id}
                              activeOpacity={0.75}
                              onPress={() => openEditNoteModal(n)}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 8,
                                paddingHorizontal: 12,
                                paddingVertical: 7,
                                borderBottomWidth: 1,
                                borderBottomColor: palette.borderSubtle,
                                backgroundColor: c.tint,
                              }}
                            >
                              <View
                                style={{
                                  width: 8,
                                  height: 8,
                                  borderRadius: 4,
                                  borderWidth: 2,
                                  borderColor: c.dot,
                                  backgroundColor: n.pinned ? c.dot : 'transparent',
                                }}
                              />
                              <Text
                                style={{ color: palette.textPrimary, flex: 1 }}
                                className="text-xs font-semibold"
                                numberOfLines={1}
                              >
                                {n.title ? `${n.title}${n.body ? ` — ${n.body}` : ''}` : n.body}
                              </Text>
                              {n.pinned ? <Pin size={10} color={c.dot} /> : null}
                            </TouchableOpacity>
                          );
                        })}

                        {/* Compact 3-Column Transaction Rows */}
                        {items.map((item, idx) => {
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
                          const accountLine = acc
                            ? txKind === 'transfer' && toAcc
                              ? `${acc.name} → ${toAcc.name}`
                              : acc.name
                            : '';
                          const titleText =
                            txKind === 'transfer' && accountLine
                              ? accountLine
                              : item.title || item.note || accountLine || cat.label;
                          const subLine =
                            txKind === 'transfer'
                              ? item.note || (item.title && item.title !== accountLine ? item.title : '')
                              : [accountLine, item.note && item.note !== titleText ? item.note : '']
                                  .filter(Boolean)
                                  .join(' · ');
                          return (
                            <TouchableOpacity
                              key={item.id}
                              activeOpacity={0.7}
                              disabled={Boolean(item.fromMessageId)}
                              onPress={() => openEditTxModal(item)}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                paddingHorizontal: 12,
                                paddingVertical: 9,
                                gap: 8,
                                borderBottomWidth: idx < items.length - 1 ? 1 : 0,
                                borderBottomColor: palette.borderSubtle,
                              }}
                            >
                              {/* Left: Category */}
                              <View style={{ width: 90, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                {txKind !== 'transfer' ? (
                                  <Text className="text-xs">{cat.emoji}</Text>
                                ) : null}
                                <Text
                                  style={{ color: palette.textMuted }}
                                  className="text-xs font-medium flex-1"
                                  numberOfLines={1}
                                >
                                  {cat.label}
                                </Text>
                              </View>
                              {/* Middle: Title + Account + tags */}
                              <View className="flex-1 min-w-0">
                                <Text
                                  style={{ color: palette.textPrimary }}
                                  className="text-sm font-semibold"
                                  numberOfLines={1}
                                >
                                  {titleText}
                                </Text>
                                {subLine || itemTags.length > 0 ? (
                                  <Text
                                    style={{ color: palette.textMuted }}
                                    className="text-xs"
                                    numberOfLines={1}
                                  >
                                    {subLine}
                                    {itemTags.length > 0
                                      ? `${subLine ? ' · ' : ''}${itemTags.map((t) => `#${t}`).join(' ')}`
                                      : ''}
                                  </Text>
                                ) : null}
                              </View>
                              {/* Right: Amount */}
                              <Text
                                style={{ color: amtColor, fontVariant: ['tabular-nums'] }}
                                className="text-base font-bold shrink-0"
                              >
                                {formatMoney(item.amount, item.currency)}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    );
                  })}
                </View>
              )
            ) : null}

            {/* --- SUB-VIEW B: CALENDAR GRID --- */}
            {txViewMode === 'calendar' ? (
              <View className="gap-4">
                <View
                  style={{
                    backgroundColor: palette.glassBg,
                    borderColor: palette.glassBorder,
                    borderWidth: 1,
                  }}
                  className="rounded-2xl overflow-hidden"
                >
                  {/* Weekday header row */}
                  <View
                    style={{
                      backgroundColor: palette.glassElevated,
                      borderBottomColor: palette.glassBorder,
                      borderBottomWidth: 1,
                    }}
                    className="flex-row py-2"
                  >
                    {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, idx) => (
                      <View key={d} style={{ flex: 1, alignItems: 'center' }}>
                        <Text
                          style={{
                            color:
                              idx === 0
                                ? isLight
                                  ? '#E11D48'
                                  : '#FB7185'
                                : idx === 6
                                  ? isLight
                                    ? '#0284C7'
                                    : '#38BDF8'
                                  : palette.textMuted,
                            fontSize: 12,
                            fontWeight: '700',
                          }}
                        >
                          {d}
                        </Text>
                      </View>
                    ))}
                  </View>

                  {/* 5-6 Week rows */}
                  {calendarWeeks.map((week, wIdx) => (
                    <View
                      key={wIdx}
                      style={{
                        flexDirection: 'row',
                        borderBottomWidth: wIdx < calendarWeeks.length - 1 ? 1 : 0,
                        borderBottomColor: palette.borderSubtle,
                      }}
                    >
                      {week.map((cell, dIdx) => {
                        const totals = dayTotalsByDate.get(cell.dateKey);
                        const hasNotes = (notesByDate.get(cell.dateKey) || []).length > 0;
                        const isSelected = cell.dateKey === activeCalDate;
                        const dayTextColor = cell.isSunday
                          ? isLight
                            ? '#E11D48'
                            : '#FB7185'
                          : cell.isSaturday
                            ? isLight
                              ? '#0284C7'
                              : '#38BDF8'
                            : palette.textPrimary;
                        return (
                          <TouchableOpacity
                            key={cell.dateKey}
                            activeOpacity={0.7}
                            onPress={() => {
                              setSelectedCalDate(cell.dateKey);
                              if (!cell.inMonth) setSelectedMonth(cell.dateKey.slice(0, 7));
                            }}
                            style={{
                              flex: 1,
                              minHeight: 68,
                              paddingHorizontal: 2,
                              paddingVertical: 4,
                              borderRightWidth: dIdx < 6 ? 1 : 0,
                              borderRightColor: palette.borderSubtle,
                              backgroundColor: isSelected
                                ? spendAccent.soft
                                : cell.inMonth
                                  ? 'transparent'
                                  : isLight
                                    ? 'rgba(15,23,42,0.03)'
                                    : 'rgba(0,0,0,0.2)',
                              opacity: cell.inMonth ? 1 : 0.45,
                              justifyContent: 'space-between',
                            }}
                          >
                            <View className="flex-row items-center justify-between px-0.5">
                              <View
                                style={{
                                  backgroundColor: cell.isToday ? spendAccent.solidBg : 'transparent',
                                  borderRadius: 4,
                                  paddingHorizontal: cell.isToday ? 4 : 0,
                                  paddingVertical: cell.isToday ? 0.5 : 0,
                                }}
                              >
                                <Text
                                  style={{
                                    color: cell.isToday ? spendAccent.onSolid : dayTextColor,
                                    fontSize: 12,
                                    fontWeight: cell.isToday || isSelected ? '800' : '600',
                                    fontVariant: ['tabular-nums'],
                                  }}
                                >
                                  {cell.isFirstOfMonth && !cell.isToday
                                    ? `${cell.day}.${cell.monthShort}`
                                    : String(cell.day)}
                                </Text>
                              </View>
                              {hasNotes ? (
                                <View
                                  style={{
                                    width: 6,
                                    height: 6,
                                    borderRadius: 3,
                                    backgroundColor: '#10b981',
                                  }}
                                />
                              ) : null}
                            </View>
                            <View className="items-end gap-0.5 px-0.5">
                              {totals && totals.income > 0 ? (
                                <Text
                                  style={{ color: '#10b981', fontSize: 8.5, fontWeight: '700', fontVariant: ['tabular-nums'] }}
                                  numberOfLines={1}
                                >
                                  {formatCompactCalendarAmount(totals.income)}
                                </Text>
                              ) : null}
                              {totals && totals.expense > 0 ? (
                                <Text
                                  style={{
                                    color: isLight ? '#DC2626' : '#FB7185',
                                    fontSize: 8.5,
                                    fontWeight: '700',
                                    fontVariant: ['tabular-nums'],
                                  }}
                                  numberOfLines={1}
                                >
                                  {formatCompactCalendarAmount(totals.expense)}
                                </Text>
                              ) : null}
                              {totals && (totals.income > 0 || totals.expense > 0) ? (
                                <Text
                                  style={{ color: palette.textSecondary, fontSize: 8, fontWeight: '600', fontVariant: ['tabular-nums'] }}
                                  numberOfLines={1}
                                >
                                  {totals.net < 0 ? '-' : ''}
                                  {formatCompactCalendarAmount(totals.net)}
                                </Text>
                              ) : null}
                            </View>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  ))}
                </View>

                {/* Selected Date Detail Card */}
                {(() => {
                  const hdr = formatDayHeaderParts(activeCalDate);
                  const dTotals = dayTotalsByDate.get(activeCalDate) || { income: 0, expense: 0, net: 0, count: 0 };
                  return (
                    <View
                      style={{
                        backgroundColor: palette.glassBg,
                        borderColor: palette.borderSubtle,
                        borderWidth: 1,
                      }}
                      className="rounded-2xl overflow-hidden"
                    >
                      <View
                        style={{
                          backgroundColor: isLight ? '#F7FAF7' : '#1A211D',
                          borderBottomColor: palette.borderSubtle,
                          borderBottomWidth: 1,
                        }}
                        className="flex-row items-center justify-between px-3 py-2.5 gap-2"
                      >
                        <View className="flex-row items-center gap-1.5 flex-1 min-w-0">
                          <Text style={{ color: palette.textPrimary }} className="text-sm font-extrabold">
                            {hdr.dayStr} {hdr.weekday}
                          </Text>
                          <Text style={{ color: palette.textMuted }} className="text-xs font-semibold">
                            {hdr.monthYear}
                          </Text>
                        </View>
                        <View className="flex-row items-center gap-1.5">
                          <TouchableOpacity
                            activeOpacity={0.75}
                            onPress={() => openAddNoteModal(activeCalDate)}
                            style={{
                              paddingHorizontal: 10,
                              paddingVertical: 5,
                              borderRadius: 10,
                              backgroundColor: 'rgba(16,185,129,0.16)',
                              borderWidth: 1,
                              borderColor: 'rgba(16,185,129,0.4)',
                            }}
                          >
                            <Text style={{ color: palette.fgEmerald }} className="text-xs font-bold">
                              + Note
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            activeOpacity={0.75}
                            onPress={() => openAddModal('expense', activeCalDate)}
                            style={{
                              paddingHorizontal: 10,
                              paddingVertical: 5,
                              borderRadius: 10,
                              backgroundColor: spendAccent.soft,
                              borderWidth: 1,
                              borderColor: spendAccent.border,
                            }}
                          >
                            <Text style={{ color: spendAccent.fg }} className="text-xs font-bold">
                              + Add Tx
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>

                      {dTotals.income > 0 || dTotals.expense > 0 ? (
                        <View
                          style={{ borderBottomColor: palette.borderSubtle, borderBottomWidth: 1 }}
                          className="flex-row px-3 py-1.5 justify-between"
                        >
                          <Text style={{ color: '#10b981', fontVariant: ['tabular-nums'] }} className="text-xs font-bold">
                            In: {formatMoney(dTotals.income, defaultCurrency)}
                          </Text>
                          <Text
                            style={{ color: isLight ? '#DC2626' : '#FB7185', fontVariant: ['tabular-nums'] }}
                            className="text-xs font-bold"
                          >
                            Out: {formatMoney(dTotals.expense, defaultCurrency)}
                          </Text>
                          <Text style={{ color: palette.textSecondary, fontVariant: ['tabular-nums'] }} className="text-xs font-bold">
                            Net: {formatMoney(dTotals.net, defaultCurrency)}
                          </Text>
                        </View>
                      ) : null}

                      {selectedDayNotes.map((n) => {
                        const c = SPEND_NOTE_COLOR_MAP[n.color || 'default'] || SPEND_NOTE_COLOR_MAP.default;
                        return (
                          <TouchableOpacity
                            key={n.id}
                            activeOpacity={0.75}
                            onPress={() => openEditNoteModal(n)}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 8,
                              paddingHorizontal: 12,
                              paddingVertical: 8,
                              borderBottomWidth: 1,
                              borderBottomColor: palette.borderSubtle,
                              backgroundColor: c.tint,
                            }}
                          >
                            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.dot }} />
                            <View className="flex-1 min-w-0">
                              {n.title ? (
                                <Text style={{ color: palette.textPrimary }} className="text-xs font-bold" numberOfLines={1}>
                                  {n.title}
                                </Text>
                              ) : null}
                              {n.body ? (
                                <Text style={{ color: palette.textSecondary }} className="text-xs" numberOfLines={2}>
                                  {n.body}
                                </Text>
                              ) : null}
                            </View>
                            {n.pinned ? <Pin size={11} color={c.dot} /> : null}
                          </TouchableOpacity>
                        );
                      })}

                      {selectedDayItems.length === 0 && selectedDayNotes.length === 0 ? (
                        <View className="py-5 items-center">
                          <Text style={{ color: palette.textMuted }} className="text-xs">
                            Nothing recorded on {hdr.shortLabel}. Tap + Note or + Add Tx.
                          </Text>
                        </View>
                      ) : (
                        selectedDayItems.map((item, idx) => {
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
                          return (
                            <TouchableOpacity
                              key={item.id}
                              activeOpacity={0.7}
                              disabled={Boolean(item.fromMessageId)}
                              onPress={() => openEditTxModal(item)}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                paddingHorizontal: 12,
                                paddingVertical: 9,
                                gap: 8,
                                borderBottomWidth: idx < selectedDayItems.length - 1 ? 1 : 0,
                                borderBottomColor: palette.borderSubtle,
                              }}
                            >
                              <Text style={{ color: palette.textMuted, width: 84 }} className="text-xs" numberOfLines={1}>
                                {txKind !== 'transfer' ? `${cat.emoji} ` : ''}{cat.label}
                              </Text>
                              <Text style={{ color: palette.textPrimary, flex: 1 }} className="text-xs font-semibold" numberOfLines={1}>
                                {txKind === 'transfer' && acc && toAcc
                                  ? `${acc.name} → ${toAcc.name}`
                                  : item.title || acc?.name || cat.label}
                              </Text>
                              <Text style={{ color: amtColor, fontVariant: ['tabular-nums'] }} className="text-xs font-bold">
                                {formatMoney(item.amount, item.currency)}
                              </Text>
                            </TouchableOpacity>
                          );
                        })
                      )}
                    </View>
                  );
                })()}
              </View>
            ) : null}

            {/* --- SUB-VIEW C: DATED NOTES --- */}
            {txViewMode === 'note' ? (
              <View className="gap-2.5">
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => openAddNoteModal(activeCalDate)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    paddingVertical: 10,
                    borderRadius: 14,
                    backgroundColor: spendAccent.soft,
                    borderWidth: 1,
                    borderColor: spendAccent.border,
                  }}
                >
                  <NotebookPen size={15} color={spendAccent.fg} />
                  <Text style={{ color: spendAccent.fg }} className="text-xs font-bold">
                    Add Note for {formatDayHeaderParts(activeCalDate).shortLabel}
                  </Text>
                </TouchableOpacity>

                {monthNoteGroups.length === 0 ? (
                  <View className="items-center justify-center py-12 px-6">
                    <Text className="text-4xl mb-2">📝</Text>
                    <Text style={{ color: palette.textPrimary }} className="text-sm font-bold">
                      No notes in {formatMonthLabel(selectedMonth)}
                    </Text>
                    <Text style={{ color: palette.textSecondary }} className="text-xs text-center mt-1">
                      Save salary reminders, bill notes, or daily expense memos on any date.
                    </Text>
                  </View>
                ) : (
                  monthNoteGroups.map(([dKey, list]) => {
                    const hdr = formatDayHeaderParts(dKey);
                    return (
                      <View key={dKey} className="gap-1.5">
                        <Text
                          style={{ color: palette.textMuted, fontVariant: ['tabular-nums'] }}
                          className="text-xs font-bold px-1"
                        >
                          {hdr.shortLabel}
                        </Text>
                        {list.map((n) => {
                          const c = SPEND_NOTE_COLOR_MAP[n.color || 'default'] || SPEND_NOTE_COLOR_MAP.default;
                          return (
                            <TouchableOpacity
                              key={n.id}
                              activeOpacity={0.75}
                              onPress={() => openEditNoteModal(n)}
                              style={{
                                backgroundColor: isLight ? '#FFFFFF' : '#1A211D',
                                borderColor: n.color && n.color !== 'default' ? c.border : palette.borderSubtle,
                                borderWidth: 1,
                                borderLeftWidth: 3.5,
                                borderLeftColor: c.dot,
                                borderRadius: 14,
                                paddingHorizontal: 14,
                                paddingVertical: 11,
                                gap: 3,
                              }}
                            >
                              <View className="flex-row items-center justify-between gap-2">
                                <Text style={{ color: palette.textPrimary, flex: 1 }} className="text-sm font-bold" numberOfLines={1}>
                                  {n.title || n.body}
                                </Text>
                                {n.pinned ? <Pin size={12} color={c.dot} /> : null}
                              </View>
                              {n.title && n.body ? (
                                <Text style={{ color: palette.textSecondary }} className="text-xs" numberOfLines={4}>
                                  {n.body}
                                </Text>
                              ) : null}
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    );
                  })
                )}
              </View>
            ) : null}
          </>
        ) : null}

        {/* ==================== TAB 2: STATISTICS ==================== */}
        {spendTab === 'stats' ? (
          <View className="gap-3">
            <View
              style={{
                backgroundColor: palette.glassBg,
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
                      className="text-xs font-bold"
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
                  backgroundColor: palette.glassBg,
                  borderColor: palette.borderSubtle,
                  borderWidth: 1,
                }}
                className="rounded-2xl py-10 px-4 items-center gap-1.5"
              >
                <PieChart size={30} color={palette.textMuted} />
                <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">
                  No {statsKind} data in {formatMonthLabel(selectedMonth)}
                </Text>
                <Text style={{ color: palette.textMuted }} className="text-xs text-center">
                  Add transactions or import Excel from More to view charts.
                </Text>
              </View>
            ) : (
              <>
                <View
                  style={{
                    backgroundColor: palette.glassBg,
                    borderColor: palette.glassBorder,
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
                    <View style={{ position: 'absolute', alignItems: 'center', paddingHorizontal: 12 }}>
                      <Text style={{ color: palette.textMuted }} className="text-xs font-bold uppercase">
                        {statsKind}
                      </Text>
                      <Text
                        style={{ color: palette.textPrimary, fontVariant: ['tabular-nums'] }}
                        className="text-2xl font-extrabold"
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.55}
                      >
                        {formatMoney(activeStats.total, defaultCurrency)}
                      </Text>
                      <Text style={{ color: palette.textMuted }} className="text-xs">
                        {activeStats.count} tx
                      </Text>
                    </View>
                  </View>

                  <View className="w-full gap-2.5">
                    <Text style={{ color: palette.textMuted }} className="text-xs font-bold uppercase tracking-wide">
                      Category Breakdown
                    </Text>
                    {activeStats.byCategory.map((cat) => (
                      <View key={cat.id} className="gap-1">
                        <View className="flex-row items-center justify-between gap-2">
                          <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold flex-1" numberOfLines={1}>
                            {cat.emoji} {cat.label}{' '}
                            <Text style={{ color: palette.textMuted, fontSize: 12 }}>({cat.count})</Text>
                          </Text>
                          <Text style={{ color: palette.textPrimary, fontVariant: ['tabular-nums'] }} className="text-xs font-bold">
                            {formatMoney(cat.amount, defaultCurrency)}{' '}
                            <Text style={{ color: palette.textMuted, fontSize: 12 }}>{cat.pct}%</Text>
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
                      backgroundColor: palette.glassBg,
                      borderColor: palette.borderSubtle,
                      borderWidth: 1,
                    }}
                    className="rounded-2xl p-3.5 gap-2.5"
                  >
                    <View className="flex-row items-center gap-1.5">
                      <Tag size={13} color={palette.fgEmerald} />
                      <Text style={{ color: palette.fgEmerald }} className="text-xs font-bold uppercase tracking-wide">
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
                            #{t.tag} <Text style={{ color: palette.textMuted, fontSize: 12 }}>({t.count})</Text>
                          </Text>
                          <Text style={{ color: palette.fgEmerald, fontVariant: ['tabular-nums'] }} className="text-xs font-bold">
                            {formatMoney(t.amount, defaultCurrency)}{' '}
                            <Text style={{ color: palette.textMuted, fontSize: 12 }}>{t.pct}%</Text>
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
                backgroundColor: palette.glassBg,
                borderColor: palette.glassBorder,
                borderWidth: 1,
              }}
              className="rounded-2xl p-4 flex-row gap-2"
            >
              <View
                style={{
                  backgroundColor: isLight ? 'rgba(16,185,129,0.12)' : 'rgba(16,185,129,0.12)',
                  borderColor: 'rgba(16,185,129,0.25)',
                  borderWidth: 1,
                }}
                className="flex-1 rounded-2xl p-2 items-center"
              >
                <Text style={{ color: palette.fgEmerald }} className="text-xs font-semibold uppercase">Assets</Text>
                <Text
                  style={{ color: palette.fgEmerald, fontVariant: ['tabular-nums'] }}
                  className="text-base font-extrabold mt-0.5"
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                >
                  {formatMoney(accountSummary.assets, defaultCurrency)}
                </Text>
              </View>
              <View
                style={{
                  backgroundColor: isLight ? 'rgba(244,63,94,0.1)' : 'rgba(244,63,94,0.12)',
                  borderColor: 'rgba(244,63,94,0.25)',
                  borderWidth: 1,
                }}
                className="flex-1 rounded-2xl p-2 items-center"
              >
                <Text style={{ color: palette.fgRose }} className="text-xs font-semibold uppercase">Liab.</Text>
                <Text
                  style={{ color: palette.fgRose, fontVariant: ['tabular-nums'] }}
                  className="text-base font-extrabold mt-0.5"
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                >
                  {formatMoney(accountSummary.liabilities, defaultCurrency)}
                </Text>
              </View>
              <View
                style={{
                  backgroundColor: palette.glassElevated,
                  borderColor: palette.glassBorder,
                  borderWidth: 1,
                }}
                className="flex-1 rounded-2xl p-2 items-center"
              >
                <Text style={{ color: palette.textMuted }} className="text-xs font-semibold uppercase">Net Worth</Text>
                <Text
                  style={{
                    color: accountSummary.netWorth < 0 ? palette.fgRose : palette.textPrimary,
                    fontVariant: ['tabular-nums'],
                  }}
                  className="text-base font-extrabold mt-0.5"
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                >
                  {formatMoney(accountSummary.netWorth, defaultCurrency)}
                </Text>
              </View>
            </View>

            <View className="flex-row items-center justify-between px-0.5">
              <Text style={{ color: palette.textMuted }} className="text-xs font-bold uppercase tracking-wide">
                Your Accounts ({moneyAccounts.length})
              </Text>
              <View className="flex-row items-center gap-2">
                <Pressable onPress={() => { resetAccountForm(); setSettingsTab('groups'); setSpendTab('more'); }}>
                  <Text style={{ color: palette.fgSky }} className="text-xs font-semibold">Groups</Text>
                </Pressable>
                <Pressable
                  onPress={() => { resetAccountForm(); setSettingsTab('accounts'); setSpendTab('more'); }}
                  style={{ backgroundColor: 'rgba(245,158,11,0.18)', borderColor: 'rgba(245,158,11,0.45)', borderWidth: 1 }}
                  className="flex-row items-center gap-1 px-2.5 py-1 rounded-full"
                >
                  <Plus size={12} color="#F59E0B" />
                  <Text style={{ color: isLight ? '#B45309' : '#FBBF24' }} className="text-xs font-bold">Add Account</Text>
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
                  <Text style={{ color: dueThisMonthSummary > 0 ? palette.fgAmber : palette.fgEmerald }} className="text-xs font-bold">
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
                    <Text style={{ color: palette.fgRose }} className="text-xs font-bold uppercase tracking-wide">
                      EMIs &amp; Loans ({standaloneEmiAccounts.length})
                    </Text>
                  </View>
                  <Pressable onPress={() => { resetAccountForm(); setAccType('emi'); setAccGroupId('emi'); setSettingsTab('accounts'); setSpendTab('more'); }}>
                    <Text style={{ color: palette.fgSky }} className="text-xs font-semibold">+ Add EMI</Text>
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
                      style={{ backgroundColor: palette.glassBg, borderColor: palette.borderSubtle, borderWidth: 1 }}
                      className="rounded-2xl p-3 gap-2"
                    >
                      <View className="flex-row items-start justify-between gap-2">
                        <View className="flex-1 min-w-0">
                          <Text style={{ color: palette.textPrimary }} className="text-sm font-bold" numberOfLines={1}>
                            {acc.icon} {acc.name}
                          </Text>
                          <Text style={{ color: palette.textMuted, fontVariant: ['tabular-nums'] }} className="text-xs mt-0.5">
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
                            className="text-xs font-bold"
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
                        <Text style={{ color: palette.textSecondary, fontVariant: ['tabular-nums'] }} className="text-xs">
                          Total Remaining: <Text style={{ color: palette.textPrimary, fontWeight: '700' }}>{formatMoney(stats.remainingDue, defaultCurrency)}</Text>
                        </Text>
                        <Text style={{ color: palette.textMuted, fontVariant: ['tabular-nums'] }} className="text-xs">
                          of {formatMoney(stats.totalAmount, defaultCurrency)}
                        </Text>
                      </View>
                      <View className="flex-row items-center gap-2 pt-0.5">
                        {!isDone && !isPaid && !notStarted ? (
                          <Pressable onPress={() => openPayEmi(acc)} style={{ backgroundColor: '#e11d48', flex: 1 }} className="py-2 rounded-xl items-center">
                            <Text className="text-white text-xs font-bold">Pay EMI</Text>
                          </Pressable>
                        ) : null}
                        <Pressable
                          onPress={() => startEditAccount(acc)}
                          style={{ backgroundColor: palette.bgHover, borderColor: palette.borderSubtle, borderWidth: 1 }}
                          className="flex-row items-center justify-center gap-1 px-3 py-2 rounded-xl"
                        >
                          <Edit3 size={12} color={palette.textPrimary} />
                          <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">Manage</Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </View>
            ) : null}

            {nonEmptyAccountGroups.length === 0 ? (
              <View style={{ backgroundColor: palette.glassBg, borderColor: palette.borderSubtle, borderWidth: 1 }} className="rounded-2xl py-10 px-4 items-center gap-1.5">
                <Landmark size={30} color={palette.textMuted} />
                <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">No accounts yet</Text>
                <Text style={{ color: palette.textMuted }} className="text-xs text-center">
                  Add banks, cards, cash, or import Excel in the More tab.
                </Text>
              </View>
            ) : (
              nonEmptyAccountGroups.map(({ group, accounts, totalBalance: grpTotal }) => (
                <View
                  key={group.id}
                  style={{ backgroundColor: palette.glassBg, borderColor: palette.borderSubtle, borderWidth: 1 }}
                  className="rounded-2xl p-3 gap-2"
                >
                  <View className="flex-row items-center justify-between px-0.5">
                    <Text style={{ color: palette.textMuted }} className="text-xs font-bold uppercase tracking-wide">
                      {group.icon} {group.name}
                    </Text>
                    <Text style={{ color: palette.textSecondary, fontVariant: ['tabular-nums'] }} className="text-xs font-bold">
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
                              <Text style={{ color: palette.textMuted }} className="text-xs">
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
                                    className="text-xs font-bold"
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
                                  <Text style={{ color: palette.textMuted, fontVariant: ['tabular-nums'] }} className="text-xs">
                                    Unbilled: {formatMoney(cardSt.unbilledAmount, defaultCurrency)}
                                  </Text>
                                ) : null}
                              </View>
                            ) : null}

                            {cardSt.creditLimit && cardSt.utilizationPct !== null ? (
                              <View className="gap-0.5">
                                <View className="flex-row justify-between">
                                  <Text style={{ color: palette.textMuted, fontVariant: ['tabular-nums'] }} className="text-xs">
                                    Limit used: {cardSt.utilizationPct}%
                                  </Text>
                                  <Text style={{ color: palette.textMuted, fontVariant: ['tabular-nums'] }} className="text-xs">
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
                                <Text style={{ color: palette.fgRose }} className="text-xs font-bold uppercase tracking-wide">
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
                                        <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold flex-1" numberOfLines={1}>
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
                                          className="text-xs font-bold"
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
                                        <Text style={{ color: palette.textMuted, fontVariant: ['tabular-nums'] }} className="text-xs">
                                          {es.paidInstallments}/{es.tenureMonths}
                                        </Text>
                                        <Pressable onPress={() => startEditAccount(emiAcc)} hitSlop={6}>
                                          <Text style={{ color: palette.fgSky }} className="text-xs font-semibold">Edit</Text>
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
                  <Text style={{ color: palette.textMuted }} className="text-xs">
                    Backup/restore Spend (.json) or import/export Excel &amp; CSV. Subcategory skipped.
                  </Text>
                </View>
              </View>
              {importError ? (
                <Text style={{ color: palette.fgRose }} className="text-xs font-semibold">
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
                  <Text style={{ color: palette.fgAmber }} className="text-xs font-bold">Backup Spend (.json)</Text>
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
                  <Text style={{ color: palette.fgSky }} className="text-xs font-bold">Restore Spend (.json)</Text>
                </Pressable>
              </View>
            </View>

            <View
              style={{ backgroundColor: palette.glassBg, borderColor: palette.borderSubtle, borderWidth: 1 }}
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
                      className="text-xs font-bold"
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
                            <Text style={{ color: palette.fgRose }} className="text-xs font-semibold">Cancel</Text>
                          </Pressable>
                        ) : null}
                      </View>

                      <View className="gap-1.5">
                        <View className="flex-row items-center justify-between">
                          <Text style={{ color: palette.textSecondary }} className="text-xs font-bold uppercase tracking-wide">
                            1. Account Group
                          </Text>
                          <Pressable onPress={() => setSettingsTab('groups')}>
                            <Text style={{ color: palette.fgSky }} className="text-xs font-semibold">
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
                                  className="text-xs font-semibold"
                                >
                                  {g.name}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                        <Text style={{ color: palette.textMuted }} className="text-xs">
                          {groupHints[selectedGroup?.id || ''] || `Saved under "${selectedGroup?.name}" group.`}
                        </Text>
                      </View>

                      <View className="gap-1">
                        <Text style={{ color: palette.textSecondary }} className="text-xs font-bold uppercase tracking-wide">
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
                          <Text style={{ color: palette.fgRose }} className="text-xs font-bold uppercase tracking-wide">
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
                            <Text style={{ color: palette.textMuted }} className="text-xs font-semibold">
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
                            <Text style={{ color: palette.textMuted }} className="text-xs font-semibold">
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
                                <Text style={{ color: !emiLinkedAccId ? palette.fgEmerald : palette.textSecondary }} className="text-xs font-semibold">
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
                                    <Text style={{ color: active ? palette.fgAmber : palette.textPrimary }} className="text-xs font-semibold">
                                      {cc.icon} {cc.name}
                                    </Text>
                                  </Pressable>
                                );
                              })}
                            </View>
                          </View>
                          <Text style={{ color: palette.textMuted }} className="text-xs">
                            Short months auto-adjust due day (e.g. 31 → Feb 28/29, Apr 30).
                          </Text>
                          <Pressable onPress={() => handleSaveAccount()} style={{ backgroundColor: '#e11d48' }} className="py-2.5 rounded-xl items-center">
                            <Text className="text-white text-xs font-bold">{editingAccountId ? 'Update Loan / EMI' : 'Add Loan / EMI'}</Text>
                          </Pressable>
                        </View>
                      ) : (
                        <View className="gap-2.5">
                          <View className="gap-1">
                            <Text style={{ color: palette.textSecondary }} className="text-xs font-bold uppercase tracking-wide">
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
                              <Text style={{ color: palette.fgAmber }} className="text-xs font-bold uppercase tracking-wide">
                                Billing &amp; Limit (Optional)
                              </Text>
                              <View className="flex-row gap-2">
                                <TextInput value={cardStmtDay} onChangeText={setCardStmtDay} keyboardType="number-pad" placeholder="Bill day" placeholderTextColor={palette.textMuted} style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary, borderColor: palette.borderSubtle, borderWidth: 1, flex: 1 }} className="rounded-xl px-2.5 py-2 text-xs" />
                                <TextInput value={cardDueDay} onChangeText={setCardDueDay} keyboardType="number-pad" placeholder="Due day" placeholderTextColor={palette.textMuted} style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary, borderColor: palette.borderSubtle, borderWidth: 1, flex: 1 }} className="rounded-xl px-2.5 py-2 text-xs" />
                                <TextInput value={cardLimit} onChangeText={setCardLimit} keyboardType="decimal-pad" placeholder={`Limit (${defaultCurrency})`} placeholderTextColor={palette.textMuted} style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary, borderColor: palette.borderSubtle, borderWidth: 1, flex: 1 }} className="rounded-xl px-2.5 py-2 text-xs" />
                              </View>
                              <Text style={{ color: palette.textMuted }} className="text-xs">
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
                              <Text style={{ color: palette.textMuted }} className="text-xs font-bold uppercase tracking-wide">
                                {group.icon} {group.name} ({accounts.length})
                              </Text>
                              <Text style={{ color: palette.textSecondary, fontVariant: ['tabular-nums'] }} className="text-xs font-bold">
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
                                      <Text style={{ color: palette.textMuted, fontVariant: ['tabular-nums'] }} className="text-xs">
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
                            <Text style={{ color: palette.fgRose }} className="text-xs font-semibold">Cancel</Text>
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
                          {group.icon} {group.name} <Text style={{ color: palette.textMuted, fontSize: 12 }}>({accounts.length} · {formatMoney(grpTotal, defaultCurrency)})</Text>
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
                            <Text style={{ color: palette.textPrimary }} className="text-xs font-medium">#{tg}</Text>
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

      {/* 4-Tab Bottom Navigation Bar (Transactions | Stats | Accounts | More) */}
      <View
        style={{
          backgroundColor: palette.glassHeader,
          borderTopColor: palette.glassBorder,
          borderTopWidth: 1,
          paddingBottom: Math.max(bottomInset, 8),
          paddingTop: 8,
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
          const color = active ? spendAccent.fg : palette.textMuted;
          return (
            <Pressable
              key={id}
              onPress={() => setSpendTab(id)}
              style={{
                backgroundColor: active ? spendAccent.soft : 'transparent',
                flex: 1,
              }}
              className="items-center justify-center py-1.5 rounded-xl gap-0.5"
            >
              <Icon size={17} color={color} />
              <Text style={{ color }} className="text-xs font-bold" numberOfLines={1}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Single Floating + Button rendered LAST for guaranteed Android draw order */}
      {spendTab !== 'more' ? (
        <FloatingActionButton
          onPress={() => {
            if (spendTab === 'transactions' && txViewMode === 'note') {
              openAddNoteModal(activeCalDate);
            } else if (spendTab === 'transactions' && txViewMode === 'calendar') {
              openAddModal('expense', activeCalDate);
            } else {
              openAddModal('expense');
            }
          }}
          accessibilityLabel={
            spendTab === 'transactions' && txViewMode === 'note' ? 'Add daily note' : 'Add transaction'
          }
          backgroundColor={spendAccent.solidBg}
          iconColor={spendAccent.onSolid}
          bottom={Math.max(bottomInset, 8) + 68}
          size={54}
        />
      ) : null}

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
                <Text style={{ color: palette.textMuted }} className="text-xs" numberOfLines={1}>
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
                    <Text style={{ color: palette.textMuted }} className="text-xs font-semibold">Expenses</Text>
                    <Text style={{ color: palette.fgRose }} className="text-sm font-extrabold">{importPreview.plan.counts.expense}</Text>
                  </View>
                  <View style={{ backgroundColor: 'rgba(16,185,129,0.12)', flex: 1 }} className="rounded-xl p-2 items-center">
                    <Text style={{ color: palette.textMuted }} className="text-xs font-semibold">Income</Text>
                    <Text style={{ color: palette.fgEmerald }} className="text-sm font-extrabold">{importPreview.plan.counts.income}</Text>
                  </View>
                  <View style={{ backgroundColor: 'rgba(14,165,233,0.12)', flex: 1 }} className="rounded-xl p-2 items-center">
                    <Text style={{ color: palette.textMuted }} className="text-xs font-semibold">Transfers</Text>
                    <Text style={{ color: palette.fgSky }} className="text-sm font-extrabold">{importPreview.plan.counts.transfer}</Text>
                  </View>
                </View>
                <View style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }} className="rounded-xl p-3 gap-1.5">
                  <Text style={{ color: palette.textSecondary }} className="text-xs">
                    New accounts: <Text style={{ color: palette.textPrimary, fontWeight: '700' }}>{importPreview.plan.newAccounts.length}</Text> · Categories: <Text style={{ color: palette.textPrimary, fontWeight: '700' }}>{importPreview.plan.newCategories.length}</Text> · #Tags: <Text style={{ color: palette.fgEmerald, fontWeight: '700' }}>{importPreview.plan.newTags.length}</Text>
                  </Text>
                  {importPreview.plan.skippedDuplicates > 0 ? (
                    <Text style={{ color: palette.fgAmber }} className="text-xs font-semibold">
                      {importPreview.plan.skippedDuplicates} duplicate row(s) skipped
                    </Text>
                  ) : null}
                  {importPreview.plan.ignoredSubcategoryCount > 0 ? (
                    <Text style={{ color: palette.textMuted }} className="text-xs">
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

      {/* Full-Screen Add / Edit Transaction Screen (zero Android transparent-Modal keyboard gap!) */}
      <Modal
        visible={txModalOpen}
        transparent={false}
        animationType="slide"
        onRequestClose={() => {
          setEditingTxId(null);
          setKeypadOpen(false);
          setTxModalOpen(false);
        }}
      >
        <SafeAreaView
          edges={['top', 'bottom', 'left', 'right']}
          style={{ flex: 1, backgroundColor: palette.bgApp }}
        >
          {(() => {
            const accentColor =
              txType === 'income' ? '#10B981' : txType === 'transfer' ? '#38BDF8' : '#FB7185';
            const saveBtnBg =
              txType === 'income' ? '#10B981' : txType === 'transfer' ? '#0284C7' : '#F43F5E';
            const catMeta = getMoneyCategoryMeta(txCategory, customMoneyCategories);
            const fromAcc = txAccountId ? accountMap.get(txAccountId) : null;
            const toAcc = txToAccountId ? accountMap.get(txToAccountId) : null;
            const rowStyle = {
              flexDirection: 'row' as const,
              alignItems: 'center' as const,
              minHeight: 48,
              borderBottomWidth: 1,
              borderBottomColor: palette.borderSubtle,
              gap: 10,
            };
            const labelStyle = {
              width: 78,
              fontSize: 12.5,
              fontWeight: '600' as const,
              color: palette.textMuted,
            };
            return (
              <View style={{ flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center' }}>
                {/* Top Header */}
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    borderBottomWidth: 1,
                    borderBottomColor: palette.borderSubtle,
                    backgroundColor: palette.bgHeader,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => {
                        setEditingTxId(null);
                        setKeypadOpen(false);
                        setTxModalOpen(false);
                      }}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      style={{ padding: 4 }}
                      accessibilityLabel="Back"
                    >
                      <ArrowLeft size={22} color={palette.textPrimary} />
                    </TouchableOpacity>
                    <Text style={{ color: palette.textPrimary, fontSize: 17, fontWeight: '700', textTransform: 'capitalize' }}>
                      {editingTxId ? `Edit ${txType}` : txType}
                    </Text>
                  </View>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => {
                      setEditingTxId(null);
                      setKeypadOpen(false);
                      setTxModalOpen(false);
                    }}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    style={{ padding: 4 }}
                  >
                    <X size={20} color={palette.textSecondary} />
                  </TouchableOpacity>
                </View>

                <KeyboardAvoidingView
                  style={{ flex: 1 }}
                  behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                >
                  <ScrollView
                    style={{ flex: 1 }}
                    contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 24, gap: 4 }}
                    keyboardShouldPersistTaps="handled"
                    onScrollBeginDrag={() => {
                      if (keypadOpen) setKeypadOpen(false);
                    }}
                  >
                    {/* Segmented Tabs: Income | Expense | Transfer */}
                    <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
                      {(['income', 'expense', 'transfer'] as MoneyTxType[]).map((t) => {
                        const active = txType === t;
                        const col = t === 'income' ? '#10B981' : t === 'transfer' ? '#38BDF8' : '#FB7185';
                        return (
                          <TouchableOpacity
                            key={t}
                            activeOpacity={0.75}
                            onPress={() => {
                              if (keypadOpen) setKeypadOpen(false);
                              setTxType(t);
                              if (t === 'income') setTxCategory('salary');
                              if (t === 'expense') setTxCategory('food');
                            }}
                            style={{
                              flex: 1,
                              paddingVertical: 9,
                              borderRadius: 10,
                              alignItems: 'center',
                              borderWidth: 1,
                              borderColor: active ? col : palette.borderSubtle,
                              backgroundColor: active ? `${col}18` : palette.bgHeader,
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 13,
                                fontWeight: '700',
                                textTransform: 'capitalize',
                                color: active ? col : palette.textSecondary,
                              }}
                            >
                              {t}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    {/* Date & Time Row (tappable Calendar & Clock pickers!) */}
                    <View style={rowStyle}>
                      <Text style={labelStyle}>Date</Text>
                      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <TouchableOpacity
                          activeOpacity={0.7}
                          onPress={() => {
                            Keyboard.dismiss();
                            setKeypadOpen(false);
                            setDatePickerOpen(true);
                          }}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 5,
                            paddingVertical: 6,
                            paddingHorizontal: 8,
                            borderRadius: 8,
                            backgroundColor: palette.bgHeader,
                            borderWidth: 1,
                            borderColor: palette.borderSubtle,
                          }}
                        >
                          <Calendar size={13} color={accentColor} />
                          <Text style={{ color: palette.textPrimary, fontSize: 12.5, fontWeight: '600', fontVariant: ['tabular-nums'] }}>
                            {formatReadableDateChip(txDate)}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          activeOpacity={0.7}
                          onPress={() => {
                            Keyboard.dismiss();
                            setKeypadOpen(false);
                            setTimePickerOpen(true);
                          }}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            paddingVertical: 6,
                            paddingHorizontal: 8,
                            borderRadius: 8,
                            backgroundColor: palette.bgHeader,
                            borderWidth: 1,
                            borderColor: palette.borderSubtle,
                          }}
                        >
                          <Clock size={13} color={accentColor} />
                          <Text style={{ color: palette.textPrimary, fontSize: 12.5, fontWeight: '600', fontVariant: ['tabular-nums'] }}>
                            {formatReadableTimeChip(txTime)}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    {/* Amount Row (opens custom AmountKeypad docked at bottom!) */}
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => {
                        Keyboard.dismiss();
                        setKeypadOpen(true);
                      }}
                      style={[
                        rowStyle,
                        keypadOpen ? { borderBottomColor: accentColor, borderBottomWidth: 1.5 } : null,
                      ]}
                    >
                      <Text style={labelStyle}>Amount</Text>
                      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Text
                          style={{
                            fontSize: 18,
                            fontWeight: '700',
                            fontVariant: ['tabular-nums'],
                            color: txAmount ? palette.textPrimary : palette.textMuted,
                          }}
                        >
                          {defaultCurrency}{txAmount || '0'}
                        </Text>
                        <Text style={{ color: keypadOpen ? accentColor : palette.textMuted, fontSize: 11, fontWeight: '600' }}>
                          {keypadOpen ? 'Keypad open' : 'Tap to enter'}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    {/* Category Row (hidden for Transfer) */}
                    {txType !== 'transfer' ? (
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => {
                          Keyboard.dismiss();
                          setKeypadOpen(false);
                          setPickerMode('category');
                        }}
                        style={rowStyle}
                      >
                        <Text style={labelStyle}>Category</Text>
                        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                          <Text style={{ color: palette.textPrimary, fontSize: 14, fontWeight: '600' }} numberOfLines={1}>
                            {catMeta.emoji} {catMeta.label}
                          </Text>
                          <TouchableOpacity
                            activeOpacity={0.7}
                            onPress={() => {
                              setKeypadOpen(false);
                              setTxModalOpen(false);
                              setSettingsTab('categories');
                              setSpendTab('more');
                            }}
                            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                          >
                            <Text style={{ color: palette.fgSky, fontSize: 11, fontWeight: '600' }}>Manage</Text>
                          </TouchableOpacity>
                        </View>
                      </TouchableOpacity>
                    ) : null}

                    {/* Account Row */}
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => {
                        Keyboard.dismiss();
                        setKeypadOpen(false);
                        setPickerMode('account');
                      }}
                      style={rowStyle}
                    >
                      <Text style={labelStyle}>
                        {txType === 'transfer' ? 'From' : 'Account'}
                      </Text>
                      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Text
                          style={{
                            color: fromAcc ? palette.textPrimary : palette.textMuted,
                            fontSize: 14,
                            fontWeight: fromAcc ? '600' : '400',
                            flex: 1,
                          }}
                          numberOfLines={1}
                        >
                          {fromAcc ? `${fromAcc.icon} ${fromAcc.name}` : 'Select account'}
                        </Text>
                        <TouchableOpacity
                          activeOpacity={0.7}
                          onPress={() => {
                            setKeypadOpen(false);
                            setTxModalOpen(false);
                            resetAccountForm();
                            setSettingsTab('accounts');
                            setSpendTab('more');
                          }}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        >
                          <Text style={{ color: palette.fgSky, fontSize: 11, fontWeight: '600' }}>+ Add</Text>
                        </TouchableOpacity>
                      </View>
                    </TouchableOpacity>

                    {/* To Account Row (Transfer only) */}
                    {txType === 'transfer' ? (
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => {
                          Keyboard.dismiss();
                          setKeypadOpen(false);
                          setPickerMode('toAccount');
                        }}
                        style={rowStyle}
                      >
                        <Text style={labelStyle}>To</Text>
                        <Text
                          style={{
                            flex: 1,
                            color: toAcc ? palette.textPrimary : palette.textMuted,
                            fontSize: 14,
                            fontWeight: toAcc ? '600' : '400',
                          }}
                          numberOfLines={1}
                        >
                          {toAcc ? `${toAcc.icon} ${toAcc.name}` : 'Select destination account'}
                        </Text>
                        <ChevronDown size={16} color={palette.textMuted} />
                      </TouchableOpacity>
                    ) : null}

                    {/* Short Note row (Transfer only — Income & Expense go straight to + Tag & Description!) */}
                    {txType === 'transfer' ? (
                      <View style={rowStyle}>
                        <Text style={labelStyle}>Note</Text>
                        <TextInput
                          value={txTitle}
                          onFocus={() => setKeypadOpen(false)}
                          onChangeText={setTxTitle}
                          placeholder="Short note (e.g. ATM withdrawal)"
                          placeholderTextColor={palette.textMuted}
                          style={{
                            flex: 1,
                            color: palette.textPrimary,
                            fontSize: 14,
                            paddingVertical: 8,
                          }}
                        />
                      </View>
                    ) : null}

                    {/* Tags Chips (+ Tag) */}
                    <View style={{ paddingTop: 12, paddingBottom: 8, gap: 8 }}>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                        {normalizeMoneyTags([...allAvailableTags, ...txTags]).map((tag) => {
                          const active = txTags.some((t) => t.toLowerCase() === tag.toLowerCase());
                          return (
                            <TouchableOpacity
                              key={tag}
                              activeOpacity={0.72}
                              onPress={() => {
                                if (keypadOpen) setKeypadOpen(false);
                                setTxTags((prev) =>
                                  prev.some((t) => t.toLowerCase() === tag.toLowerCase())
                                    ? prev.filter((t) => t.toLowerCase() !== tag.toLowerCase())
                                    : [...prev, tag].slice(0, 8)
                                );
                              }}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 4,
                                paddingHorizontal: 10,
                                paddingVertical: 5,
                                borderRadius: 999,
                                borderWidth: 1,
                                backgroundColor: active ? 'rgba(16,185,129,0.2)' : palette.bgHeader,
                                borderColor: active ? '#10B981' : palette.borderSubtle,
                              }}
                            >
                              <Text style={{ color: active ? palette.fgEmerald : palette.textSecondary, fontSize: 11.5, fontWeight: '600' }}>
                                #{tag}
                              </Text>
                              {active ? <Check size={10} color={palette.fgEmerald} strokeWidth={3} /> : null}
                            </TouchableOpacity>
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
                              minWidth: 96,
                              paddingHorizontal: 10,
                              paddingVertical: 4,
                              borderRadius: 999,
                              fontSize: 11.5,
                            }}
                          />
                        ) : (
                          <TouchableOpacity
                            activeOpacity={0.72}
                            onPress={() => {
                              if (keypadOpen) setKeypadOpen(false);
                              setTxAddingTag(true);
                            }}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 3,
                              paddingHorizontal: 10,
                              paddingVertical: 5,
                              borderRadius: 999,
                              borderWidth: 1,
                              borderStyle: 'dashed',
                              backgroundColor: palette.bgHeader,
                              borderColor: palette.borderSubtle,
                            }}
                          >
                            <Plus size={12} color={palette.textPrimary} />
                            <Text style={{ color: palette.textPrimary, fontSize: 11.5, fontWeight: '600' }}>
                              Tag
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>

                    {/* Multi-line Description Textarea (all 3 types: Income, Expense, Transfer) */}
                    <View
                      style={{
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: palette.borderSubtle,
                        backgroundColor: palette.bgInputField,
                        paddingHorizontal: 12,
                        paddingVertical: 10,
                        marginTop: 4,
                      }}
                    >
                      <Text
                        style={{
                          color: palette.textMuted,
                          fontSize: 12,
                          fontWeight: '700',
                          marginBottom: 4,
                          textTransform: 'uppercase',
                          letterSpacing: 0.4,
                        }}
                      >
                        Description
                      </Text>
                      <TextInput
                        value={txNote}
                        onFocus={() => setKeypadOpen(false)}
                        onChangeText={setTxNote}
                        placeholder="Add description, details, or multiple lines..."
                        placeholderTextColor={palette.textMuted}
                        multiline
                        textAlignVertical="top"
                        style={{
                          color: palette.textPrimary,
                          fontSize: 14,
                          lineHeight: 20,
                          minHeight: 88,
                          paddingTop: 0,
                          paddingBottom: 0,
                        }}
                      />
                    </View>

                    {/* Action Row: Wide Save (left) + Compact Continue (right) — matches user reference! */}
                    <View style={{ paddingTop: 14 }}>
                      {editingTxId ? (
                        <TouchableOpacity
                          activeOpacity={0.82}
                          onPress={() => handleSaveTx(false)}
                          style={{
                            backgroundColor: saveBtnBg,
                            paddingVertical: 14,
                            borderRadius: 12,
                            alignItems: 'center',
                          }}
                        >
                          <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '700', textTransform: 'capitalize' }}>
                            Update {txType}
                          </Text>
                        </TouchableOpacity>
                      ) : (
                        <View style={{ flexDirection: 'row', gap: 10 }}>
                          <TouchableOpacity
                            activeOpacity={0.82}
                            onPress={() => handleSaveTx(false)}
                            style={{
                              flex: 1,
                              backgroundColor: saveBtnBg,
                              paddingVertical: 14,
                              borderRadius: 12,
                              alignItems: 'center',
                            }}
                          >
                            <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '700' }}>
                              Save
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            activeOpacity={0.75}
                            onPress={() => handleSaveTx(true)}
                            style={{
                              paddingHorizontal: 20,
                              backgroundColor: palette.bgHeader,
                              borderWidth: 1,
                              borderColor: palette.borderSubtle,
                              paddingVertical: 14,
                              borderRadius: 12,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Text style={{ color: palette.textPrimary, fontSize: 14, fontWeight: '600' }}>
                              Continue
                            </Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  </ScrollView>

                  {keypadOpen ? (
                    <View
                      style={{
                        borderTopColor: palette.borderSubtle,
                        borderTopWidth: 1,
                        backgroundColor: palette.bgHeader,
                        paddingHorizontal: 10,
                        paddingTop: 8,
                        paddingBottom: 8,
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
                </KeyboardAvoidingView>

                <CalendarDatePickerModal
                  visible={datePickerOpen}
                  value={txDate}
                  palette={palette}
                  isLight={isLight}
                  accentColor={accentColor}
                  onCancel={() => setDatePickerOpen(false)}
                  onConfirm={(dk) => {
                    setTxDate(dk);
                    setDatePickerOpen(false);
                  }}
                />
                <TimePickerModal
                  visible={timePickerOpen}
                  value={txTime}
                  palette={palette}
                  isLight={isLight}
                  accentColor={accentColor}
                  onCancel={() => setTimePickerOpen(false)}
                  onConfirm={(tk) => {
                    setTxTime(tk);
                    setTimePickerOpen(false);
                  }}
                />
              </View>
            );
          })()}
        </SafeAreaView>
      </Modal>

      {/* Quick Pay EMI Modal */}
      <Modal visible={Boolean(payingEmiAcc)} transparent animationType="slide" onRequestClose={() => setPayingEmiAcc(null)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1 justify-end bg-black/60">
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
              <Text style={{ color: palette.textMuted }} className="text-xs font-semibold mb-1">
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
              <Text style={{ color: palette.textMuted }} className="text-xs font-semibold mb-1">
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
                <Text style={{ color: palette.textMuted }} className="text-xs">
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
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1 justify-end bg-black/60">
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
            <View className="flex-row gap-2">
              <TouchableOpacity
                activeOpacity={0.78}
                onPress={handleCaptureBillPhoto}
                disabled={scanningOcr}
                style={{
                  flex: 1,
                  backgroundColor: spendAccent.soft,
                  borderColor: spendAccent.border,
                  borderWidth: 1,
                  paddingVertical: 14,
                  borderRadius: 16,
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                }}
              >
                {scanningOcr ? (
                  <ActivityIndicator size="small" color={spendAccent.fg} />
                ) : (
                  <Camera size={20} color={spendAccent.fg} />
                )}
                <Text style={{ color: spendAccent.fg }} className="text-xs font-bold">
                  {scanningOcr ? 'Scanning…' : 'Scan Bill / Camera'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.78}
                onPress={handlePickReceiptImage}
                disabled={scanningOcr}
                style={{
                  flex: 1,
                  backgroundColor: palette.bgHover,
                  borderColor: palette.borderSubtle,
                  borderWidth: 1,
                  paddingVertical: 14,
                  borderRadius: 16,
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                }}
              >
                <ReceiptText size={20} color={palette.textPrimary} />
                <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">
                  Upload Screenshot
                </Text>
              </TouchableOpacity>
            </View>
            <Text style={{ color: palette.textMuted }} className="text-xs font-semibold">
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
                          <Text style={{ color: active ? palette.fgEmerald : palette.textPrimary }} className="text-xs font-semibold">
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
                    <Text style={{ color: deleteMoveToId === '__unlink__' ? palette.fgAmber : palette.textSecondary }} className="text-xs font-semibold">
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

      {/* Full-Screen Daily Note Editor Modal (transparent={false} avoids Android blank keyboard gap) */}
      <Modal
        visible={noteModalOpen}
        transparent={false}
        animationType="slide"
        onRequestClose={() => setNoteModalOpen(false)}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: palette.bgApp }} edges={['top', 'bottom']}>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            {/* Header */}
            <View
              style={{
                borderBottomColor: palette.borderSubtle,
                borderBottomWidth: 1,
                backgroundColor: palette.bgHeader,
              }}
              className="flex-row items-center justify-between px-4 py-3"
            >
              <View className="flex-row items-center gap-3">
                <TouchableOpacity onPress={() => setNoteModalOpen(false)} hitSlop={8}>
                  <ArrowLeft size={21} color={palette.textPrimary} />
                </TouchableOpacity>
                <Text style={{ color: palette.textPrimary }} className="text-base font-bold">
                  {editingNoteId ? 'Edit Note' : 'New Note'}
                </Text>
              </View>
              <View className="flex-row items-center gap-2">
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => setNotePinned((v) => !v)}
                  style={{
                    padding: 7,
                    borderRadius: 10,
                    backgroundColor: notePinned ? spendAccent.soft : palette.bgHover,
                  }}
                  accessibilityLabel={notePinned ? 'Unpin note' : 'Pin note'}
                >
                  <Pin size={16} color={notePinned ? spendAccent.fg : palette.textSecondary} />
                </TouchableOpacity>
                {editingNoteId ? (
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => {
                      const found = normalizedNotes.find((n) => n.id === editingNoteId);
                      if (found) setConfirmDeleteNote(found);
                    }}
                    style={{
                      padding: 7,
                      borderRadius: 10,
                      backgroundColor: 'rgba(244,63,94,0.14)',
                    }}
                    accessibilityLabel="Delete note"
                  >
                    <Trash2 size={16} color={isLight ? '#DC2626' : '#FB7185'} />
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>

            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={{ padding: 16, gap: 14 }}
              keyboardShouldPersistTaps="handled"
            >
              {/* Date pill + color dots */}
              <View className="flex-row items-center justify-between flex-wrap gap-2">
                <TouchableOpacity
                  activeOpacity={0.75}
                  onPress={() => {
                    Keyboard.dismiss();
                    setNoteDatePickerOpen(true);
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: palette.borderSubtle,
                    backgroundColor: palette.bgInputField,
                  }}
                >
                  <Calendar size={14} color={palette.fgAmber} />
                  <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">
                    {formatDayHeaderParts(noteDate).shortLabel}
                  </Text>
                </TouchableOpacity>

                <View className="flex-row items-center gap-2">
                  {SPEND_NOTE_COLOR_IDS.map((cid) => {
                    const c = SPEND_NOTE_COLOR_MAP[cid];
                    const active = noteColor === cid;
                    return (
                      <TouchableOpacity
                        key={cid}
                        activeOpacity={0.75}
                        onPress={() => setNoteColor(cid)}
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: 12,
                          backgroundColor: c.dot,
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderWidth: active ? 2.5 : 1,
                          borderColor: active ? palette.textPrimary : 'rgba(255,255,255,0.2)',
                        }}
                      >
                        {active ? <Check size={12} color="#111827" strokeWidth={3} /> : null}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <TextInput
                value={noteTitle}
                onChangeText={setNoteTitle}
                placeholder="Title"
                placeholderTextColor={palette.textMuted}
                style={{
                  color: palette.textPrimary,
                  fontSize: 18,
                  fontWeight: '700',
                  paddingVertical: 6,
                  borderBottomWidth: 1,
                  borderBottomColor: palette.borderSubtle,
                }}
              />

              <TextInput
                value={noteBody}
                onChangeText={setNoteBody}
                placeholder="Write a note, reminder, bill breakdown, or daily memo..."
                placeholderTextColor={palette.textMuted}
                multiline
                textAlignVertical="top"
                style={{
                  color: palette.textPrimary,
                  fontSize: 14,
                  lineHeight: 21,
                  minHeight: 180,
                }}
              />
            </ScrollView>

            {/* Bottom explicit Save / Cancel */}
            <View
              style={{
                borderTopColor: palette.borderSubtle,
                borderTopWidth: 1,
                backgroundColor: palette.bgHeader,
              }}
              className="flex-row gap-2.5 px-4 py-3"
            >
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => setNoteModalOpen(false)}
                style={{
                  paddingHorizontal: 18,
                  paddingVertical: 12,
                  borderRadius: 14,
                  backgroundColor: palette.bgHover,
                  borderWidth: 1,
                  borderColor: palette.borderSubtle,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={handleSaveDailyNote}
                style={{
                  flex: 1,
                  paddingVertical: 12,
                  borderRadius: 14,
                  backgroundColor: spendAccent.solidBg,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ color: spendAccent.onSolid }} className="text-sm font-extrabold">
                  {editingNoteId ? 'Save Changes' : 'Save Note'}
                </Text>
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>

        <CalendarDatePickerModal
          visible={noteDatePickerOpen}
          value={noteDate}
          palette={palette}
          isLight={isLight}
          onCancel={() => setNoteDatePickerOpen(false)}
          onConfirm={(d) => {
            setNoteDate(d);
            setNoteDatePickerOpen(false);
          }}
        />
      </Modal>

      <ThemedConfirmModal
        visible={confirmDeleteNote !== null}
        palette={palette}
        title="Delete this note?"
        message="This dated note will be permanently removed from Spend."
        confirmLabel="Delete"
        danger
        onCancel={() => setConfirmDeleteNote(null)}
        onConfirm={handleConfirmDeleteNote}
      />
    </View>
  );
}
