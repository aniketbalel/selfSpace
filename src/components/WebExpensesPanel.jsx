import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calculator,
  CalendarClock,
  Check,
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
} from 'lucide-react';
import {
  buildScopedBackup,
  getBackupFilename,
  parseBackupPayload,
  triggerJsonDownload,
} from '../lib/backup.js';
import {
  buildMoneyCsvExport,
  buildMoneyImportPlan,
  computeSpendStats,
  extractSheetRowsFromWorkbook,
} from '../lib/moneyImport.js';
import { recognizeWebReceiptText } from '../lib/receiptOcr.js';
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
} from '../lib/superFeatures.js';
import AmountKeypad from './AmountKeypad.jsx';
import { MobileActionSheet, ResponsiveModal, ThemedConfirmModal } from './MobileSheet.jsx';
import ReceiptConfirmSheet from './ReceiptConfirmSheet.jsx';

const ACCOUNT_PRESETS = [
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

function makeId(prefix = 'id') {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function ordinalDay(d) {
  const n = Number(d);
  if (!Number.isFinite(n) || n < 1 || n > 31) return '';
  if (n % 100 >= 11 && n % 100 <= 13) return `${n}th`;
  if (n % 10 === 1) return `${n}st`;
  if (n % 10 === 2) return `${n}nd`;
  if (n % 10 === 3) return `${n}rd`;
  return `${n}th`;
}

export function WebExpensesPanel({
  expenses = [],
  moneyAccounts = [],
  moneyAccountGroups = [],
  customMoneyCategories = [],
  moneySubcategories = {},
  moneyTags = [],
  defaultCurrency = '₹',
  messages = [],
  projects = [],
  settingsOpen = false,
  onCloseSettings,
  onOpenSettings,
  onSaveExpenses,
  onSaveAccounts,
  onSaveAccountGroups,
  onSaveCustomCategories,
  onSaveMoneyTags,
  onSaveDefaultCurrency,
  onScroll,
}) {
  const currentMonthKey = todayDateKey().slice(0, 7);
  const [spendTab, setSpendTab] = useState('transactions'); // 'transactions' | 'stats' | 'accounts' | 'more'
  const [statsKind, setStatsKind] = useState('expense');
  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey);
  const [typeFilter, setTypeFilter] = useState('all');
  const [accountFilter, setAccountFilter] = useState('all');
  const [tagFilter, setTagFilter] = useState('all');

  // Excel / CSV Import state
  const importFileInputRef = useRef(null);
  const spendRestoreInputRef = useRef(null);
  const [importingFile, setImportingFile] = useState(false);
  const [importError, setImportError] = useState('');
  const [importNotice, setImportNotice] = useState('');
  const [importPreview, setImportPreview] = useState(null); // { fileName, sheetName, plan }

  useEffect(() => {
    if (settingsOpen) {
      setSpendTab('more');
      onCloseSettings?.();
    }
  }, [settingsOpen, onCloseSettings]);

  // Add / Edit Transaction Modal
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTxId, setEditingTxId] = useState(null);
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [txType, setTxType] = useState('expense');
  const [txAmount, setTxAmount] = useState('');
  const [txTitle, setTxTitle] = useState('');
  const [txNote, setTxNote] = useState('');
  const [txCategory, setTxCategory] = useState('food');
  const [txTags, setTxTags] = useState([]);
  const [txAddingTag, setTxAddingTag] = useState(false);
  const [txNewTagDraft, setTxNewTagDraft] = useState('');
  const [txAccountId, setTxAccountId] = useState('');
  const [txToAccountId, setTxToAccountId] = useState('');
  const [txDate, setTxDate] = useState(() => todayDateKey());
  const [txTime, setTxTime] = useState(() => nowTimeKey());
  const [pickerMode, setPickerMode] = useState(null);
  const [confirmDeleteTx, setConfirmDeleteTx] = useState(null);

  // Spend Settings state
  const [settingsTab, setSettingsTab] = useState('accounts');
  const [editingAccountId, setEditingAccountId] = useState(null);
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState('bank');
  const [accGroupId, setAccGroupId] = useState('bank');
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
  const [editingGroupId, setEditingGroupId] = useState(null);
  const [deleteAccountTarget, setDeleteAccountTarget] = useState(null); // { account, txCount }
  const [deleteMoveToId, setDeleteMoveToId] = useState('__unlink__');
  const [deleteGroupTarget, setDeleteGroupTarget] = useState(null); // { group, accCount, txCount }
  const [catLabel, setCatLabel] = useState('');
  const [catKind, setCatKind] = useState('expense');
  const [catEmoji, setCatEmoji] = useState('🏷️');
  const [newTagInput, setNewTagInput] = useState('');

  // Pay EMI Sheet
  const [payingEmiAcc, setPayingEmiAcc] = useState(null);
  const [payEmiAmount, setPayEmiAmount] = useState('');
  const [payEmiFromId, setPayEmiFromId] = useState('');
  const [payEmiCountExpense, setPayEmiCountExpense] = useState(true);
  const [payEmiNote, setPayEmiNote] = useState('');
  const [payEmiDate, setPayEmiDate] = useState(() => todayDateKey());

  // In-app Scan / Paste Receipt Modal
  const [scanOpen, setScanOpen] = useState(false);
  const [scanPasteText, setScanPasteText] = useState('');
  const [scanThumbUrl, setScanThumbUrl] = useState('');
  const [scanningOcr, setScanningOcr] = useState(false);
  const [receiptSheetOpen, setReceiptSheetOpen] = useState(false);
  const [receiptDraft, setReceiptDraft] = useState({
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
  const scanFileInputRef = useRef(null);

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects]);
  const accountMap = useMemo(() => new Map(moneyAccounts.map((a) => [a.id, a])), [moneyAccounts]);
  const nonEmiAccounts = useMemo(() => moneyAccounts.filter((a) => a?.type !== 'emi'), [moneyAccounts]);
  const emiAccounts = useMemo(() => moneyAccounts.filter((a) => a?.type === 'emi'), [moneyAccounts]);

  const combined = useMemo(() => {
    const manual = expenses.map((e) => ({ ...e, type: e.type || 'expense' }));
    const fromChats = [];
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
    const raw = [];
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
    const map = new Map();
    for (const item of filtered) {
      const key = item.date || today;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(item);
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

  const openAddModal = (nextType = 'expense') => {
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
    setTxModalOpen(true);
  };

  const openEditTxModal = (item) => {
    if (!item || item.fromMessageId) return;
    const kind = item.type || 'expense';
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
    setTxModalOpen(true);
  };

  const resetAccountForm = () => {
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
  };

  const startEditAccount = (acc) => {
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
  };

  const handleSaveTx = (e) => {
    e.preventDefault();
    const amt = Number(String(txAmount).replace(/,/g, ''));
    if (!Number.isFinite(amt) || amt <= 0) {
      setKeypadOpen(true);
      return;
    }
    if (txType === 'transfer' && (!txAccountId || !txToAccountId || txAccountId === txToAccountId)) {
      return;
    }
    const cleanTags = normalizeMoneyTags(txTags).slice(0, 8);
    const cleanNote = txNote.trim().slice(0, 160);
    const existingTx = editingTxId ? expenses.find((x) => x.id === editingTxId) : null;
    const entry = {
      id: existingTx ? existingTx.id : makeId('tx'),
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
      onSaveExpenses?.(expenses.map((x) => (x.id === existingTx.id ? entry : x)));
    } else {
      onSaveExpenses?.([entry, ...expenses]);
    }
    if (cleanTags.length > 0 && onSaveMoneyTags) {
      const merged = normalizeMoneyTags([...moneyTags, ...cleanTags]);
      if (merged.length !== moneyTags.length) onSaveMoneyTags(merged);
    }
    setEditingTxId(null);
    setKeypadOpen(false);
    setTxModalOpen(false);
  };

  const commitTxNewTag = () => {
    const clean = txNewTagDraft.trim().replace(/^#+/, '').trim().slice(0, 28);
    setTxNewTagDraft('');
    setTxAddingTag(false);
    if (!clean) return;
    if (!txTags.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setTxTags((prev) => [...prev, clean].slice(0, 8));
    }
    if (onSaveMoneyTags) {
      const merged = normalizeMoneyTags([...moneyTags, clean]);
      if (merged.length !== moneyTags.length) onSaveMoneyTags(merged);
    }
  };

  const handleSaveAccount = (preset) => {
    const name = preset ? preset.name : accName.trim();
    if (!name) return;
    const typeVal = preset ? preset.type : accType;
    const groupVal = preset
      ? preset.groupId || defaultGroupIdForAccountType(typeVal)
      : accGroupId || defaultGroupIdForAccountType(typeVal);
    const meta = ACCOUNT_TYPES.find((t) => t.id === typeVal) || ACCOUNT_TYPES[0];

    let openingBalance = preset ? 0 : Number(String(accOpening).replace(/,/g, '')) || 0;
    let emiMeta = undefined;
    let cardBilling = undefined;
    let creditLimitVal = undefined;
    if (typeVal === 'card' && !preset) {
      const sd = Math.round(Number(cardStmtDay) || 0);
      const dd = Math.round(Number(cardDueDay) || 0);
      if ((sd >= 1 && sd <= 31) || (dd >= 1 && dd <= 31)) {
        cardBilling = {
          ...(sd >= 1 && sd <= 31 ? { statementDay: sd } : {}),
          ...(dd >= 1 && dd <= 31 ? { dueDay: dd } : {}),
        };
      }
      const lim = Number(String(cardLimit).replace(/,/g, '')) || 0;
      if (lim > 0) creditLimitVal = Math.round(lim * 100) / 100;
    }
    if (typeVal === 'emi' && !preset) {
      const total = Math.max(0, Number(String(emiTotal).replace(/,/g, '')) || 0);
      const monthly = Math.max(0, Number(String(emiMonthly).replace(/,/g, '')) || 0);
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
      onSaveAccounts?.(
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
    } else {
      onSaveAccounts?.([
        ...moneyAccounts,
        {
          id: makeId('acc'),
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
    }
    resetAccountForm();
  };

  const openPayEmi = (emiAcc) => {
    const stats = computeEmiStats(emiAcc, expenses, selectedMonth);
    const defaultAmt =
      stats.monthlyEmi > 0 ? Math.min(stats.monthlyEmi, stats.remainingDue || stats.monthlyEmi) : stats.remainingDue;
    setPayingEmiAcc(emiAcc);
    setPayEmiAmount(defaultAmt > 0 ? String(defaultAmt) : '');
    setPayEmiFromId(emiAcc.emi?.linkedAccountId || nonEmiAccounts[0]?.id || '');
    setPayEmiCountExpense(true);
    setPayEmiNote(`${emiAcc.name} — EMI #${Math.min(stats.tenureMonths, stats.paidInstallments + 1)}`);
    setPayEmiDate(todayDateKey());
  };

  const handleConfirmPayEmi = (e) => {
    e.preventDefault();
    if (!payingEmiAcc) return;
    const amt = Math.round((Number(String(payEmiAmount).replace(/,/g, '')) || 0) * 100) / 100;
    if (amt <= 0) return;
    const entry = payEmiCountExpense
      ? {
          id: makeId('emi'),
          type: 'expense',
          title: payEmiNote.trim() || `${payingEmiAcc.name} EMI`,
          amount: amt,
          currency: defaultCurrency,
          category: 'emi',
          emiAccountId: payingEmiAcc.id,
          ...(payEmiFromId ? { accountId: payEmiFromId } : {}),
          note: payEmiNote.trim() || undefined,
          date: payEmiDate || todayDateKey(),
          time: nowTimeKey(),
          createdAt: new Date().toISOString(),
        }
      : {
          id: makeId('emi'),
          type: 'transfer',
          title: payEmiNote.trim() || `${payingEmiAcc.name} EMI`,
          amount: amt,
          currency: defaultCurrency,
          category: 'transfer',
          ...(payEmiFromId ? { accountId: payEmiFromId } : {}),
          toAccountId: payingEmiAcc.id,
          note: payEmiNote.trim() || undefined,
          date: payEmiDate || todayDateKey(),
          time: nowTimeKey(),
          createdAt: new Date().toISOString(),
        };
    onSaveExpenses?.([entry, ...expenses]);
    setPayingEmiAcc(null);
  };

  const countTxForAccount = (accountId) =>
    expenses.filter(
      (e) => e.accountId === accountId || e.toAccountId === accountId || e.emiAccountId === accountId
    ).length;

  const requestDeleteAccount = (acc) => {
    const txCount = countTxForAccount(acc.id);
    const firstAlt = moneyAccounts.find((a) => a.id !== acc.id && a.type !== 'emi');
    setDeleteMoveToId(firstAlt ? firstAlt.id : '__unlink__');
    setDeleteAccountTarget({ account: acc, txCount });
  };

  const confirmDeleteAccount = () => {
    if (!deleteAccountTarget) return;
    const { account, txCount } = deleteAccountTarget;
    if (txCount > 0) {
      const targetId = deleteMoveToId === '__unlink__' ? null : deleteMoveToId;
      const nextExpenses = expenses.map((e) => {
        let changed = false;
        const copy = { ...e };
        if (copy.accountId === account.id) {
          if (targetId) copy.accountId = targetId;
          else delete copy.accountId;
          changed = true;
        }
        if (copy.toAccountId === account.id) {
          if (targetId) copy.toAccountId = targetId;
          else delete copy.toAccountId;
          changed = true;
        }
        if (copy.emiAccountId === account.id) {
          delete copy.emiAccountId;
          changed = true;
        }
        return changed ? copy : e;
      });
      onSaveExpenses?.(nextExpenses);
    }
    onSaveAccounts?.(moneyAccounts.filter((x) => x.id !== account.id));
    if (accountFilter === account.id) setAccountFilter('all');
    if (editingAccountId === account.id) resetAccountForm();
    setDeleteAccountTarget(null);
  };

  const resolveSuggestedCategory = (parsed) => {
    let resolvedCategory = parsed.category || (parsed.type === 'income' ? 'income_other' : 'other');
    if (parsed.suggestedCategory && onSaveCustomCategories) {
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
        onSaveCustomCategories([...customMoneyCategories, newCat]);
      }
    }
    return resolvedCategory;
  };

  const handlePickScanFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const preview = URL.createObjectURL(file);
    if (scanThumbUrl) URL.revokeObjectURL(scanThumbUrl);
    setScanThumbUrl(preview);
    setScanningOcr(true);
    try {
      const ocrText = await recognizeWebReceiptText(file);
      const parsed = parsePaymentReceipt(ocrText, {
        defaultCurrency,
        accounts: moneyAccounts,
        customCategories: customMoneyCategories,
      });
      setReceiptDraft({
        type: parsed.type === 'income' ? 'income' : 'expense',
        amount: parsed.amount > 0 ? String(parsed.amount) : '',
        title: parsed.title || '',
        category: resolveSuggestedCategory(parsed),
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
  };

  const handleParsePastedReceipt = () => {
    const parsed = parsePaymentReceipt(scanPasteText, {
      defaultCurrency,
      accounts: moneyAccounts,
      customCategories: customMoneyCategories,
    });
    setReceiptDraft({
      type: parsed.type === 'income' ? 'income' : 'expense',
      amount: parsed.amount > 0 ? String(parsed.amount) : '',
      title: parsed.title || '',
      category: resolveSuggestedCategory(parsed),
      tags: [],
      note: '',
      accountId: parsed.matchedAccountId || nonEmiAccounts[0]?.id || '',
      date: parsed.date || todayDateKey(),
      time: parsed.time || nowTimeKey(),
    });
    setScanOpen(false);
    setReceiptSheetOpen(true);
  };

  const handleSaveReceiptSheet = () => {
    const amt = Math.round((Number(String(receiptDraft.amount || '').replace(/,/g, '')) || 0) * 100) / 100;
    if (amt <= 0) return;
    const catMeta = getMoneyCategoryMeta(receiptDraft.category, customMoneyCategories);
    const cleanTags = normalizeMoneyTags(receiptDraft.tags).slice(0, 8);
    const cleanNote = String(receiptDraft.note || '').trim().slice(0, 160);
    const entry = {
      id: makeId('rcpt'),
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
    onSaveExpenses?.([entry, ...expenses]);
    if (cleanTags.length > 0 && onSaveMoneyTags) {
      const merged = normalizeMoneyTags([...moneyTags, ...cleanTags]);
      if (merged.length !== moneyTags.length) onSaveMoneyTags(merged);
    }
    if (scanThumbUrl) {
      URL.revokeObjectURL(scanThumbUrl);
      setScanThumbUrl('');
    }
    setScanPasteText('');
    setReceiptSheetOpen(false);
  };

  const handleMoveAccountGroup = (accountId, nextGroupId) => {
    onSaveAccounts?.(
      moneyAccounts.map((a) => (a.id === accountId ? { ...a, groupId: nextGroupId } : a))
    );
  };

  const resetGroupForm = () => {
    setEditingGroupId(null);
    setGroupName('');
    setGroupEmoji('📈');
    setGroupColor(ACCOUNT_GROUP_COLORS[0]);
  };

  const startEditGroup = (group) => {
    setEditingGroupId(group.id);
    setGroupName(group.name || '');
    setGroupEmoji(group.icon || '🗂️');
    setGroupColor(group.color || ACCOUNT_GROUP_COLORS[0]);
    setSettingsTab('groups');
  };

  const handleAddGroup = (e) => {
    e.preventDefault();
    const name = groupName.trim();
    if (!name) return;
    if (editingGroupId) {
      onSaveAccountGroups?.(
        moneyAccountGroups.map((g) =>
          g.id === editingGroupId ? { ...g, name, icon: groupEmoji, color: groupColor } : g
        )
      );
      resetGroupForm();
      return;
    }
    const id = `grp_${Date.now()}`;
    onSaveAccountGroups?.([
      ...moneyAccountGroups,
      { id, name, icon: groupEmoji, color: groupColor, isDefault: false },
    ]);
    setAccGroupId(id);
    resetGroupForm();
  };

  const requestDeleteGroup = (group) => {
    const groupAccs = moneyAccounts.filter(
      (a) => resolveAccountGroupId(a, moneyAccountGroups) === group.id
    );
    const txCount = groupAccs.reduce((sum, a) => sum + countTxForAccount(a.id), 0);
    setDeleteGroupTarget({ group, accCount: groupAccs.length, txCount });
  };

  const confirmDeleteGroup = () => {
    if (!deleteGroupTarget) return;
    const { group } = deleteGroupTarget;
    onSaveAccountGroups?.(moneyAccountGroups.filter((g) => g.id !== group.id));
    if (moneyAccounts.some((a) => a.groupId === group.id)) {
      onSaveAccounts?.(
        moneyAccounts.map((a) =>
          a.groupId === group.id ? { ...a, groupId: defaultGroupIdForAccountType(a.type) } : a
        )
      );
    }
    if (accGroupId === group.id) setAccGroupId('bank');
    if (editingGroupId === group.id) resetGroupForm();
    setDeleteGroupTarget(null);
  };

  const handleAddCategory = (e) => {
    e.preventDefault();
    if (!catLabel.trim()) return;
    onSaveCustomCategories?.([
      ...customMoneyCategories,
      {
        id: `custom_${Date.now()}`,
        label: catLabel.trim(),
        emoji: catEmoji,
        color: catKind === 'income' ? '#10b981' : '#f59e0b',
        kind: catKind,
      },
    ]);
    setCatLabel('');
  };

  const handleAddTagSetting = (e) => {
    e.preventDefault();
    const clean = newTagInput.trim().replace(/^#+/, '').trim().slice(0, 28);
    if (!clean) return;
    onSaveMoneyTags?.(normalizeMoneyTags([...moneyTags, clean]));
    setNewTagInput('');
  };

  const handleDeleteTagSetting = (tag) => {
    onSaveMoneyTags?.(moneyTags.filter((t) => t.toLowerCase() !== tag.toLowerCase()));
  };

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
    const map = {};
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

  // Stats computations (independent of account filter so monthly Stats reflect whole month)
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

  const handlePickImportFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError('');
    setImportNotice('');
    setImportingFile(true);
    try {
      const XLSX = await import('xlsx');
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array', cellDates: true });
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
      setImportPreview({ fileName: file.name, sheetName, plan });
    } catch (err) {
      setImportError(err?.message || 'Could not read Excel/CSV file.');
    } finally {
      setImportingFile(false);
    }
  };

  const handleConfirmImport = () => {
    if (!importPreview?.plan) return;
    const { plan } = importPreview;
    if (plan.newAccounts.length > 0) {
      onSaveAccounts?.([...moneyAccounts, ...plan.newAccounts]);
    }
    if (plan.newCategories.length > 0) {
      onSaveCustomCategories?.([...customMoneyCategories, ...plan.newCategories]);
    }
    if (plan.newTags.length > 0) {
      onSaveMoneyTags?.(normalizeMoneyTags([...moneyTags, ...plan.newTags]));
    }
    if (plan.entries.length > 0) {
      const next = [...plan.entries, ...expenses].sort((a, b) =>
        String(b.createdAt).localeCompare(String(a.createdAt))
      );
      onSaveExpenses?.(next);
      // Jump to newest imported transaction month so user sees results immediately
      const latestDate = plan.entries
        .map((x) => x.date)
        .filter(Boolean)
        .sort()
        .pop();
      if (latestDate) setSelectedMonth(latestDate.slice(0, 7));
    }
    setImportNotice(
      `Imported ${plan.entries.length} transactions` +
        (plan.newAccounts.length ? `, ${plan.newAccounts.length} accounts` : '') +
        (plan.newCategories.length ? `, ${plan.newCategories.length} categories` : '') +
        (plan.skippedDuplicates ? ` (${plan.skippedDuplicates} duplicates skipped)` : '') +
        '.'
    );
    setImportPreview(null);
    setSpendTab('transactions');
  };

  const handleBackupSpendJson = () => {
    const payload = buildScopedBackup('spend', {
      expenses,
      moneyAccounts,
      moneyAccountGroups,
      customMoneyCategories,
      moneySubcategories,
      moneyTags,
      defaultCurrency,
    });
    const fn = getBackupFilename('spend');
    triggerJsonDownload(fn, payload);
    setImportError('');
    setImportNotice(`Downloaded ${fn}`);
  };

  const handleRestoreSpendJson = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError('');
    setImportNotice('');
    try {
      const text = await file.text();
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
      if (Array.isArray(sp.expenses)) onSaveExpenses?.(sp.expenses);
      if (Array.isArray(sp.moneyAccounts)) onSaveAccounts?.(sp.moneyAccounts);
      if (Array.isArray(sp.moneyAccountGroups)) onSaveAccountGroups?.(sp.moneyAccountGroups);
      if (Array.isArray(sp.customMoneyCategories)) onSaveCustomCategories?.(sp.customMoneyCategories);
      if (Array.isArray(sp.moneyTags)) onSaveMoneyTags?.(sp.moneyTags);
      if (sp.defaultCurrency) onSaveDefaultCurrency?.(sp.defaultCurrency);
      setImportNotice(`Restored Spend backup (${(sp.expenses || []).length} transactions).`);
    } catch (err) {
      setImportError(err?.message || 'Invalid Spend backup file.');
    }
  };

  const handleExportCsv = () => {
    const csv = buildMoneyCsvExport(expenses, moneyAccounts, customMoneyCategories, defaultCurrency);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `selfspace-spend-${todayDateKey()}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const activeFilterAccount = accountFilter !== 'all' ? accountMap.get(accountFilter) : null;

  // SVG Donut ring segments for Stats view
  const donutSegments = useMemo(() => {
    const r = 56;
    const c = 2 * Math.PI * r;
    let offset = 0;
    return activeStats.byCategory.slice(0, 8).map((cat) => {
      const len = activeStats.total > 0 ? (cat.amount / activeStats.total) * c : 0;
      const seg = { ...cat, r, c, dasharray: `${Math.max(len, 0)} ${c}`, dashoffset: -offset };
      offset += len;
      return seg;
    });
  }, [activeStats]);

  return (
    <div className="relative flex-1 flex flex-col min-h-0 bg-[var(--bg-app)] md:bg-[var(--bg-sidebar)]">
      {/* Hidden Excel / CSV import file input */}
      <input
        ref={importFileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
        className="hidden"
        onChange={handlePickImportFile}
      />
      <input
        ref={spendRestoreInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={handleRestoreSpendJson}
      />

      <div onScroll={onScroll} className="flex-1 overflow-y-auto p-3 md:p-4 pb-20 space-y-2.5">
        {/* Compact Month Header (shown on Transactions & Stats) */}
        {(spendTab === 'transactions' || spendTab === 'stats') && (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-bubble)]/80 px-2.5 py-2 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-0.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
                  aria-label="Previous month"
                  className="w-7 h-7 rounded-full hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] flex items-center justify-center cursor-pointer shrink-0"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedMonth(currentMonthKey)}
                  title="Jump to current month"
                  className="px-2 py-0.5 rounded-full hover:bg-[var(--bg-hover)] text-xs font-bold text-[var(--text-primary)] whitespace-nowrap cursor-pointer"
                >
                  {formatMonthLabel(selectedMonth)}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}
                  aria-label="Next month"
                  className="w-7 h-7 rounded-full hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] flex items-center justify-center cursor-pointer shrink-0"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {nonEmiAccounts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSpendTab('accounts')}
                    title="View account balances"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[var(--bg-hover)] text-[10.5px] font-semibold text-[var(--text-secondary)] tabular-nums cursor-pointer hover:text-[var(--text-primary)]"
                  >
                    <Wallet className="w-3 h-3 text-[var(--fg-amber)]" />
                    {formatMoney(liquidBalance, defaultCurrency)}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setScanOpen(true)}
                  title="Scan or Paste Payment Receipt"
                  aria-label="Scan or paste payment receipt"
                  className="w-7 h-7 rounded-full bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-[var(--fg-amber)] hover:bg-amber-500/25 cursor-pointer"
                >
                  <ScanLine className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {spendTab === 'transactions' && (
              <div className="grid grid-cols-3 gap-1.5">
                <div className="rounded-xl bg-emerald-500/10 px-2 py-1.5 text-center">
                  <div className="text-[9.5px] text-[var(--text-muted)] font-semibold">Income</div>
                  <div className="text-[12px] font-bold text-[var(--fg-emerald)] tabular-nums truncate">
                    {`${monthStats.income > 0 ? '+' : ''}${formatMoney(monthStats.income, defaultCurrency)}`}
                  </div>
                </div>
                <div className="rounded-xl bg-rose-500/10 px-2 py-1.5 text-center">
                  <div className="text-[9.5px] text-[var(--text-muted)] font-semibold">Expense</div>
                  <div className="text-[12px] font-bold text-[var(--fg-rose)] tabular-nums truncate">
                    {`${monthStats.expense > 0 ? '-' : ''}${formatMoney(monthStats.expense, defaultCurrency)}`}
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--bg-header)]/80 border border-[var(--border-subtle)]/70 px-2 py-1.5 text-center">
                  <div className="text-[9.5px] text-[var(--text-muted)] font-semibold">Total</div>
                  <div
                    className={`text-[12px] font-bold tabular-nums truncate ${
                      monthStats.net < 0 ? 'text-[var(--fg-rose)]' : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {`${monthStats.net > 0 ? '+' : ''}${formatMoney(monthStats.net, defaultCurrency)}`}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {importNotice && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-500/12 border border-emerald-500/35 text-[11px] font-semibold text-[var(--fg-emerald)]">
            <span className="truncate">✓ {importNotice}</span>
            <button type="button" onClick={() => setImportNotice('')} className="cursor-pointer shrink-0">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* ==================== TAB 1: TRANSACTIONS ==================== */}
        {spendTab === 'transactions' && (
          <>
            {/* Type Filter Pills + optional active Account filter badge */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {[
                { id: 'all', label: `All (${tagScopedEntries.length})` },
                { id: 'expense', label: 'Expense' },
                { id: 'income', label: 'Income' },
                { id: 'transfer', label: 'Transfer' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTypeFilter(f.id)}
                  className={`shrink-0 px-2.5 py-1 rounded-full border text-[11px] font-semibold cursor-pointer ${
                    typeFilter === f.id
                      ? 'bg-amber-500/18 border-amber-500/45 text-[var(--fg-amber)]'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
              {activeFilterAccount && (
                <button
                  type="button"
                  onClick={() => setAccountFilter('all')}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-sky-500/50 bg-sky-500/15 text-[11px] font-semibold text-[var(--fg-sky)] cursor-pointer"
                >
                  <span>{activeFilterAccount.icon} {activeFilterAccount.name}</span>
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Dynamic Month #Tag Filter Row */}
            {monthTags.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                <button
                  type="button"
                  onClick={() => setTagFilter('all')}
                  className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10.5px] font-semibold cursor-pointer ${
                    tagFilter === 'all'
                      ? 'bg-emerald-500/18 border-emerald-500/45 text-[var(--fg-emerald)]'
                      : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                  }`}
                >
                  <Tag className="w-2.5 h-2.5" />
                  <span>All tags</span>
                </button>
                {monthTags.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTagFilter(tagFilter === t ? 'all' : t)}
                    className={`shrink-0 px-2.5 py-0.5 rounded-full border text-[10.5px] font-semibold cursor-pointer ${
                      tagFilter === t
                        ? 'bg-emerald-500/18 border-emerald-500/45 text-[var(--fg-emerald)]'
                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    #{t}
                  </button>
                ))}
              </div>
            )}

            {/* Date-Grouped Ledger List */}
            {groupedByDate.length === 0 ? (
              <div className="text-center py-10 px-4">
                <div className="text-3xl mb-2">💸</div>
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  No transactions in {formatMonthLabel(selectedMonth)}
                </p>
                <p className="text-[11px] text-[var(--text-muted)] mt-1">
                  Tap + to log manually, scan a receipt, or import Excel in the More tab.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {groupedByDate.map(({ dateKey, items, dayNet }) => (
                  <div key={dateKey} className="space-y-1.5">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[10.5px] font-bold text-[var(--text-muted)] uppercase tracking-wide">
                        {formatDateGroupLabel(dateKey, today)}
                      </span>
                      <span
                        className={`text-[10.5px] font-bold tabular-nums ${
                          dayNet > 0
                            ? 'text-[var(--fg-emerald)]'
                            : dayNet < 0
                              ? 'text-[var(--fg-rose)]'
                              : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {`${dayNet > 0 ? '+' : ''}${formatMoney(dayNet, defaultCurrency)}`}
                      </span>
                    </div>
                    {items.map((item) => {
                      const txKind = item.type || 'expense';
                      const cat =
                        txKind === 'transfer'
                          ? { emoji: '🔁', label: 'Transfer', color: '#38bdf8' }
                          : getMoneyCategoryMeta(item.category, customMoneyCategories);
                      const acc = item.accountId ? accountMap.get(item.accountId) : null;
                      const toAcc = item.toAccountId ? accountMap.get(item.toAccountId) : null;
                      const itemTags = getEffectiveEntryTags(item);
                      const amtClass =
                        txKind === 'income'
                          ? 'text-[var(--fg-emerald)]'
                          : txKind === 'transfer'
                            ? 'text-[var(--fg-sky)]'
                            : 'text-[var(--fg-rose)]';
                      const prefix = txKind === 'income' ? '+' : txKind === 'transfer' ? '' : '-';
                      return (
                        <div
                          key={item.id}
                          onClick={!item.fromMessageId ? () => openEditTxModal(item) : undefined}
                          className={`rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-bubble)]/70 px-3 py-2.5 flex items-center justify-between gap-2 ${
                            !item.fromMessageId ? 'hover:bg-[var(--bg-hover)]/70 cursor-pointer transition' : ''
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <div
                              style={{ backgroundColor: `${cat.color}22` }}
                              className="w-9 h-9 rounded-full flex items-center justify-center text-sm shrink-0"
                            >
                              {cat.emoji}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                                {item.title}
                              </div>
                              <div className="text-[10px] text-[var(--text-muted)] truncate">
                                {cat.label}
                                {acc
                                  ? txKind === 'transfer' && toAcc
                                    ? ` · ${acc.name} → ${toAcc.name}`
                                    : ` · ${acc.name}`
                                  : ''}
                                {formatDisplayTime12h(item.time, item.createdAt)
                                  ? ` · ${formatDisplayTime12h(item.time, item.createdAt)}`
                                  : ''}
                              </div>
                              {(itemTags.length > 0 || item.note) && (
                                <div className="flex items-center gap-1 flex-wrap mt-1">
                                  {itemTags.map((tg) => (
                                    <span
                                      key={tg}
                                      className="px-1.5 py-0.2 rounded-full bg-emerald-500/12 border border-emerald-500/30 text-[9.5px] font-semibold text-[var(--fg-emerald)]"
                                    >
                                      #{tg}
                                    </span>
                                  ))}
                                  {item.note && (
                                    <span className="text-[10px] italic text-[var(--text-secondary)] truncate max-w-[200px]">
                                      {item.note}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className={`text-xs font-bold tabular-nums ${amtClass}`}>
                              {`${prefix}${formatMoney(item.amount, item.currency)}`}
                            </span>
                            {!item.fromMessageId && (
                              <>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openEditTxModal(item);
                                  }}
                                  className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                                  aria-label="Edit transaction"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setConfirmDeleteTx(item);
                                  }}
                                  className="p-1 text-[var(--text-muted)] hover:text-[var(--fg-rose)] cursor-pointer"
                                  aria-label="Delete transaction"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* ==================== TAB 2: STATISTICS ==================== */}
        {spendTab === 'stats' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-bubble)]/80">
              {[
                { id: 'expense', label: `Expense (${formatMoney(monthStats.expense, defaultCurrency)})` },
                { id: 'income', label: `Income (${formatMoney(monthStats.income, defaultCurrency)})` },
              ].map((k) => (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => setStatsKind(k.id)}
                  className={`py-2 rounded-lg text-[11.5px] font-bold cursor-pointer transition truncate px-2 ${
                    statsKind === k.id
                      ? k.id === 'income'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-rose-500 text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {k.label}
                </button>
              ))}
            </div>

            {activeStats.total <= 0 ? (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-bubble)]/60 py-10 px-4 text-center">
                <PieChart className="w-8 h-8 mx-auto text-[var(--text-muted)] mb-2" />
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  No {statsKind} data in {formatMonthLabel(selectedMonth)}
                </p>
                <p className="text-[11px] text-[var(--text-muted)] mt-1">
                  Add transactions or import Excel from More to see charts &amp; insights.
                </p>
              </div>
            ) : (
              <>
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-bubble)]/80 p-4 flex flex-col sm:flex-row items-center gap-5">
                  <div className="relative w-36 h-36 shrink-0">
                    <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
                      <circle
                        cx="70"
                        cy="70"
                        r="56"
                        fill="none"
                        stroke="var(--bg-hover)"
                        strokeWidth="18"
                      />
                      {donutSegments.map((seg) => (
                        <circle
                          key={seg.id}
                          cx="70"
                          cy="70"
                          r={seg.r}
                          fill="none"
                          stroke={seg.color}
                          strokeWidth="18"
                          strokeDasharray={seg.dasharray}
                          strokeDashoffset={seg.dashoffset}
                        />
                      ))}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
                      <span className="text-[9.5px] font-bold uppercase text-[var(--text-muted)]">
                        {statsKind}
                      </span>
                      <span className="text-sm font-extrabold text-[var(--text-primary)] tabular-nums truncate max-w-full">
                        {formatMoney(activeStats.total, defaultCurrency)}
                      </span>
                      <span className="text-[9.5px] text-[var(--text-muted)] tabular-nums">
                        {activeStats.count} tx
                      </span>
                    </div>
                  </div>
                  <div className="flex-1 w-full space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                      Category Breakdown
                    </div>
                    {activeStats.byCategory.map((cat) => (
                      <div key={cat.id} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="flex items-center gap-1.5 min-w-0">
                            <span>{cat.emoji}</span>
                            <span className="font-semibold text-[var(--text-primary)] truncate">
                              {cat.label}
                            </span>
                            <span className="text-[10px] text-[var(--text-muted)]">({cat.count})</span>
                          </span>
                          <span className="font-bold tabular-nums shrink-0 text-[var(--text-primary)]">
                            {formatMoney(cat.amount, defaultCurrency)}{' '}
                            <span className="text-[10px] font-semibold text-[var(--text-muted)]">
                              {cat.pct}%
                            </span>
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[var(--bg-hover)] overflow-hidden">
                          <div
                            style={{ width: `${Math.min(100, Math.max(2, cat.pct))}%`, backgroundColor: cat.color }}
                            className="h-full rounded-full"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {activeStats.byTag.length > 0 && (
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-bubble)]/80 p-3.5 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[var(--fg-emerald)]">
                      <Tag className="w-3.5 h-3.5" />
                      <span>By Tag ({activeStats.byTag.length})</span>
                    </div>
                    <div className="space-y-2">
                      {activeStats.byTag.map((t) => (
                        <button
                          key={t.tag}
                          type="button"
                          onClick={() => {
                            setTagFilter(t.tag);
                            setTypeFilter(statsKind);
                            setSpendTab('transactions');
                          }}
                          className="w-full text-left space-y-1 cursor-pointer hover:opacity-90"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-[var(--text-primary)]">
                              #{t.tag} <span className="text-[10px] text-[var(--text-muted)]">({t.count})</span>
                            </span>
                            <span className="font-bold tabular-nums text-[var(--fg-emerald)]">
                              {formatMoney(t.amount, defaultCurrency)}{' '}
                              <span className="text-[10px] text-[var(--text-muted)]">{t.pct}%</span>
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[var(--bg-hover)] overflow-hidden">
                            <div
                              style={{ width: `${Math.min(100, Math.max(2, t.pct))}%` }}
                              className="h-full rounded-full bg-emerald-500"
                            />
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ==================== TAB 3: ACCOUNTS & EMIs ==================== */}
        {spendTab === 'accounts' && (
          <div className="space-y-3">
            {/* Net Worth / Assets / Liabilities Strip */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-bubble)]/80 p-3 grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-emerald-500/10 px-2 py-2 text-center">
                <div className="text-[9.5px] text-[var(--text-muted)] font-semibold">Assets</div>
                <div className="text-[12.5px] font-bold text-[var(--fg-emerald)] tabular-nums truncate">
                  {formatMoney(accountSummary.assets, defaultCurrency)}
                </div>
              </div>
              <div className="rounded-xl bg-rose-500/10 px-2 py-2 text-center">
                <div className="text-[9.5px] text-[var(--text-muted)] font-semibold">Liabilities</div>
                <div className="text-[12.5px] font-bold text-[var(--fg-rose)] tabular-nums truncate">
                  {formatMoney(accountSummary.liabilities, defaultCurrency)}
                </div>
              </div>
              <div className="rounded-xl bg-[var(--bg-header)]/85 border border-[var(--border-subtle)]/70 px-2 py-2 text-center">
                <div className="text-[9.5px] text-[var(--text-muted)] font-semibold">Net Worth</div>
                <div
                  className={`text-[12.5px] font-bold tabular-nums truncate ${
                    accountSummary.netWorth < 0 ? 'text-[var(--fg-rose)]' : 'text-[var(--text-primary)]'
                  }`}
                >
                  {formatMoney(accountSummary.netWorth, defaultCurrency)}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 px-0.5">
              <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                Your Accounts ({moneyAccounts.length})
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    resetAccountForm();
                    setSettingsTab('groups');
                    setSpendTab('more');
                  }}
                  className="text-[11px] font-semibold text-[var(--fg-sky)] hover:underline cursor-pointer"
                >
                  Groups
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetAccountForm();
                    setSettingsTab('accounts');
                    setSpendTab('more');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/18 border border-amber-500/40 text-[11px] font-bold text-[var(--fg-amber)] cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Add Account
                </button>
              </div>
            </div>

            {/* Monthly Due Summary Pill (Credit Cards + Standalone EMIs) */}
            {(creditCardAccounts.length > 0 || standaloneEmiAccounts.length > 0) && (
              <div
                className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                  dueThisMonthSummary > 0
                    ? 'border-amber-500/40 bg-amber-500/10 text-[var(--fg-amber)]'
                    : 'border-emerald-500/35 bg-emerald-500/10 text-[var(--fg-emerald)]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 font-bold">
                  <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {dueThisMonthSummary > 0 ? 'Due This Month (Cards & EMIs)' : 'This Month: All Clear'}
                  </span>
                </span>
                <span className="font-extrabold tabular-nums">
                  {dueThisMonthSummary > 0
                    ? formatMoney(dueThisMonthSummary, defaultCurrency)
                    : `${defaultCurrency}0 Due ✓`}
                </span>
              </div>
            )}

            {/* Standalone EMIs & Loans Cards (card-linked EMIs nest under their Credit Card below!) */}
            {standaloneEmiAccounts.length > 0 && (
              <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[var(--fg-rose)]">
                    <CalendarClock className="w-3.5 h-3.5" />
                    <span>EMIs &amp; Loans ({standaloneEmiAccounts.length})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      resetAccountForm();
                      setAccType('emi');
                      setAccGroupId('emi');
                      setSettingsTab('accounts');
                      setSpendTab('more');
                    }}
                    className="text-[10.5px] font-semibold text-[var(--fg-sky)] hover:underline cursor-pointer"
                  >
                    + Add EMI
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {standaloneEmiAccounts.map((acc) => {
                    const stats = computeEmiStats(acc, expenses, selectedMonth, moneyAccounts);
                    const isDone = stats.monthlyStatus === 'completed';
                    const isPaid = stats.monthlyStatus === 'paid';
                    const notStarted = stats.monthlyStatus === 'not_started';
                    return (
                      <div
                        key={acc.id}
                        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-header)]/90 p-3 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                              {acc.icon} {acc.name}
                            </div>
                            <div className="text-[10.5px] text-[var(--text-muted)] tabular-nums mt-0.5">
                              {formatMoney(stats.monthlyEmi, defaultCurrency)}/mo · {stats.paidInstallments}/{stats.tenureMonths} paid
                            </div>
                          </div>
                          <span
                            className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                              isDone || isPaid
                                ? 'bg-emerald-500/20 text-[var(--fg-emerald)]'
                                : notStarted
                                  ? 'bg-sky-500/18 text-[var(--fg-sky)]'
                                  : 'bg-amber-500/18 text-[var(--fg-amber)]'
                            }`}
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
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[var(--bg-hover)] overflow-hidden">
                          <div
                            style={{ width: `${stats.progressPct}%` }}
                            className={`h-full rounded-full ${isDone ? 'bg-emerald-500' : 'bg-rose-500'}`}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[10.5px] tabular-nums">
                          <span className="text-[var(--text-secondary)]">
                            Total Remaining:{' '}
                            <strong className="text-[var(--text-primary)]">
                              {formatMoney(stats.remainingDue, defaultCurrency)}
                            </strong>
                          </span>
                          <span className="text-[var(--text-muted)]">
                            of {formatMoney(stats.totalAmount, defaultCurrency)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 pt-0.5">
                          {!isDone && !isPaid && !notStarted && (
                            <button
                              type="button"
                              onClick={() => openPayEmi(acc)}
                              className="flex-1 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Pay EMI
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              startEditAccount(acc);
                              setSpendTab('more');
                            }}
                            className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-[11px] font-semibold cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Manage</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Grouped Accounts Balance Cards */}
            {nonEmptyAccountGroups.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-bubble)]/60 py-10 px-4 text-center">
                <Landmark className="w-8 h-8 mx-auto text-[var(--text-muted)] mb-2" />
                <p className="text-xs font-semibold text-[var(--text-primary)]">No accounts yet</p>
                <p className="text-[11px] text-[var(--text-muted)] mt-1">
                  Add banks, credit cards, wallets, cash, or import Excel in More.
                </p>
              </div>
            ) : (
              nonEmptyAccountGroups.map(({ group, accounts, totalBalance: grpTotal }) => (
                <div
                  key={group.id}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-bubble)]/70 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-[10.5px] font-bold text-[var(--text-muted)] uppercase tracking-wide">
                      {group.icon} {group.name}
                    </span>
                    <span className="text-[11px] font-bold text-[var(--text-secondary)] tabular-nums">
                      {formatMoney(grpTotal, defaultCurrency)}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {accounts.map((acc) => {
                      const bal = balances[acc.id] ?? 0;
                      const cardSt = acc.type === 'card' ? cardStatsMap[acc.id] : null;
                      return (
                        <div
                          key={acc.id}
                          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-header)]/80 hover:bg-[var(--bg-hover)] px-3 py-2.5 space-y-2 transition"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setAccountFilter(acc.id);
                                setSpendTab('transactions');
                              }}
                              className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <span
                                style={{ backgroundColor: `${acc.color}22` }}
                                className="w-8 h-8 rounded-full flex items-center justify-center text-sm shrink-0"
                              >
                                {acc.icon}
                              </span>
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                                  {acc.name}
                                </div>
                                <div className="text-[10px] text-[var(--text-muted)] capitalize">
                                  {acc.type.replace('_', ' ')} · Tap to filter
                                </div>
                              </div>
                            </button>
                            <div className="flex items-center gap-1 shrink-0">
                              <span
                                className={`text-xs font-bold tabular-nums mr-1 ${
                                  bal < 0 ? 'text-[var(--fg-rose)]' : 'text-[var(--text-primary)]'
                                }`}
                              >
                                {formatMoney(bal, defaultCurrency)}
                              </span>
                              <button
                                type="button"
                                onClick={() => startEditAccount(acc)}
                                aria-label={`Edit ${acc.name}`}
                                className="p-1 rounded-lg hover:bg-[var(--bg-active)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => requestDeleteAccount(acc)}
                                aria-label={`Delete ${acc.name}`}
                                className="p-1 rounded-lg hover:bg-rose-500/15 text-[var(--fg-rose)]/80 hover:text-[var(--fg-rose)] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Optional Credit Card Billing Status + Utilization + Nested Card-Linked EMIs */}
                          {cardSt && (cardSt.hasBillingCycle || cardSt.creditLimit || cardSt.linkedEmis.length > 0) && (
                            <div className="pt-1.5 border-t border-[var(--border-subtle)]/70 space-y-1.5">
                              {cardSt.hasBillingCycle && (
                                <div className="flex items-center justify-between gap-1.5 flex-wrap text-[10px]">
                                  <span
                                    className={`px-2 py-0.5 rounded-full font-bold tabular-nums ${
                                      cardSt.dueBucket === 'this_month'
                                        ? 'bg-amber-500/18 text-[var(--fg-amber)]'
                                        : cardSt.dueBucket === 'next_month'
                                          ? 'bg-sky-500/18 text-[var(--fg-sky)]'
                                          : 'bg-emerald-500/18 text-[var(--fg-emerald)]'
                                    }`}
                                  >
                                    {cardSt.dueBucket === 'this_month'
                                      ? `Due This Month: ${formatMoney(cardSt.remainingStatementDue, defaultCurrency)}${cardSt.effectiveDueDay ? ` · ${ordinalDay(cardSt.effectiveDueDay)}` : ''}`
                                      : cardSt.dueBucket === 'next_month'
                                        ? cardSt.remainingStatementDue > 0
                                          ? `Next Month: ${formatMoney(cardSt.remainingStatementDue, defaultCurrency)}${cardSt.effectiveDueDay ? ` · ${ordinalDay(cardSt.effectiveDueDay)}` : ''}`
                                          : `Clear ✓ · Unbilled: ${formatMoney(cardSt.unbilledAmount, defaultCurrency)}`
                                        : `Clear ✓ · ${defaultCurrency}0 Due`}
                                  </span>
                                  {cardSt.unbilledAmount > 0 && cardSt.remainingStatementDue > 0 && (
                                    <span className="text-[var(--text-muted)] tabular-nums">
                                      Unbilled: {formatMoney(cardSt.unbilledAmount, defaultCurrency)}
                                    </span>
                                  )}
                                </div>
                              )}
                              {cardSt.creditLimit && cardSt.utilizationPct !== null && (
                                <div className="space-y-0.5">
                                  <div className="flex justify-between text-[9.5px] text-[var(--text-muted)] tabular-nums">
                                    <span>Limit used: {cardSt.utilizationPct}%</span>
                                    <span>
                                      {formatMoney(cardSt.totalOutstanding, defaultCurrency)} / {formatMoney(cardSt.creditLimit, defaultCurrency)}
                                    </span>
                                  </div>
                                  <div className="h-1 w-full rounded-full bg-[var(--bg-hover)] overflow-hidden">
                                    <div
                                      style={{ width: `${cardSt.utilizationPct}%` }}
                                      className={`h-full rounded-full ${
                                        cardSt.utilizationPct >= 80
                                          ? 'bg-rose-500'
                                          : cardSt.utilizationPct >= 50
                                            ? 'bg-amber-500'
                                            : 'bg-emerald-500'
                                      }`}
                                    />
                                  </div>
                                </div>
                              )}
                              {cardSt.linkedEmis.length > 0 && (
                                <div className="space-y-1 pt-1">
                                  <div className="text-[9.5px] font-bold uppercase tracking-wide text-[var(--fg-rose)]">
                                    Card EMIs ({cardSt.linkedEmis.length})
                                  </div>
                                  {cardSt.linkedEmis.map((emiAcc) => {
                                    const es = computeEmiStats(emiAcc, expenses, selectedMonth, moneyAccounts);
                                    return (
                                      <div
                                        key={emiAcc.id}
                                        className="rounded-lg bg-[var(--bg-sidebar)]/85 border border-[var(--border-subtle)]/70 px-2.5 py-1.5 space-y-1"
                                      >
                                        <div className="flex items-center justify-between gap-2 text-[10.5px]">
                                          <span className="font-semibold text-[var(--text-primary)] truncate">
                                            ↳ {emiAcc.icon} {emiAcc.name}
                                          </span>
                                          <span
                                            className={`shrink-0 font-bold tabular-nums text-[9.5px] ${
                                              es.monthlyStatus === 'completed' || es.monthlyStatus === 'paid'
                                                ? 'text-[var(--fg-emerald)]'
                                                : es.monthlyStatus === 'not_started'
                                                  ? 'text-[var(--fg-sky)]'
                                                  : 'text-[var(--fg-amber)]'
                                            }`}
                                          >
                                            {es.monthlyStatus === 'completed'
                                              ? 'Done'
                                              : es.monthlyStatus === 'paid'
                                                ? 'Paid ✓'
                                                : es.monthlyStatus === 'not_started'
                                                  ? `Starts ${es.startMonth}`
                                                  : `${formatMoney(es.dueThisMonth, defaultCurrency)}/mo`}
                                          </span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                          <div className="flex-1 h-1 rounded-full bg-[var(--bg-hover)] overflow-hidden">
                                            <div
                                              style={{ width: `${es.progressPct}%` }}
                                              className={`h-full rounded-full ${es.remainingDue <= 0 ? 'bg-emerald-500' : 'bg-rose-500'}`}
                                            />
                                          </div>
                                          <span className="text-[9.5px] text-[var(--text-muted)] tabular-nums shrink-0">
                                            {es.paidInstallments}/{es.tenureMonths}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => startEditAccount(emiAcc)}
                                            className="text-[9.5px] text-[var(--fg-sky)] font-semibold cursor-pointer"
                                          >
                                            Edit
                                          </button>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* ==================== TAB 4: MORE (IMPORT / EXPORT / SETTINGS) ==================== */}
        {spendTab === 'more' && (
          <div className="space-y-3">
            {/* Spend Backup + Excel / CSV + Receipt Quick Actions */}
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/6 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <FileSpreadsheet className="w-4 h-4 text-[var(--fg-emerald)] shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-[var(--text-primary)]">
                      Spend Backup &amp; Excel / CSV (Spend Only)
                    </div>
                    <div className="text-[10.5px] text-[var(--text-muted)]">
                      Backup/restore Spend (.json) or import/export Excel &amp; CSV. Subcategory skipped.
                    </div>
                  </div>
                </div>
              </div>
              {importError && (
                <div className="text-[11px] font-semibold text-[var(--fg-rose)] bg-rose-500/10 border border-rose-500/30 rounded-xl px-2.5 py-1.5">
                  {importError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={importingFile}
                  onClick={() => importFileInputRef.current?.click()}
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{importingFile ? 'Reading…' : 'Import Excel / CSV'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScanOpen(true)}
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-[var(--fg-amber)] text-xs font-bold cursor-pointer"
                >
                  <ScanLine className="w-3.5 h-3.5" />
                  <span>Scan / Paste Receipt</span>
                </button>
              </div>
              <div className="pt-2 border-t border-[var(--border-subtle)]/70 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleBackupSpendJson}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[var(--bg-header)] hover:bg-amber-500/15 border border-amber-500/35 text-[var(--fg-amber)] text-[11px] font-bold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Backup Spend (.json)</span>
                </button>
                <button
                  type="button"
                  onClick={() => spendRestoreInputRef.current?.click()}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[var(--bg-header)] hover:bg-sky-500/15 border border-sky-500/35 text-[var(--fg-sky)] text-[11px] font-bold cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Restore Spend (.json)</span>
                </button>
              </div>
            </div>

            {/* Spend Settings Sub-tabs (Currency moved to Global Settings) */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-bubble)]/75 overflow-hidden">
              <div className="grid grid-cols-3 gap-1 p-2 border-b border-[var(--border-subtle)] bg-[var(--bg-header)]/70">
                {[
                  { id: 'accounts', label: 'Accounts' },
                  { id: 'groups', label: 'Groups' },
                  { id: 'categories', label: 'Cat & Tags' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSettingsTab(t.id)}
                    className={`py-1.5 rounded-xl text-[11px] font-bold cursor-pointer ${
                      settingsTab === t.id
                        ? 'bg-amber-500 text-[#1c1917]'
                        : 'bg-[var(--bg-hover)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <div className="p-3 space-y-3">
                {settingsTab === 'accounts' ? (() => {
                  const selectedGroup = allAccountGroups.find((g) => g.id === accGroupId) || allAccountGroups[0];
                  const groupHints = {
                    bank: 'Tracks bank accounts & debit cards (e.g. SBI, HDFC, ICICI).',
                    card: 'Tracks credit card spending & bill balances (e.g. Slice RuPay CC).',
                    cash: 'Tracks cash in hand & UPI wallets (e.g. Cash, PhonePe, Paytm).',
                    investment: 'Tracks mutual funds, SIPs, stocks & FDs.',
                    emi: 'Tracks loans & monthly EMIs with remaining due progress.',
                    other: 'Any other wallet, gift card, or custom account.',
                  };
                  const groupPlaceholders = {
                    bank: 'e.g. SBI, HDFC Bank, Axis Debit',
                    card: 'e.g. Slice RuPay CC, Amazon ICICI',
                    cash: 'e.g. Cash, PhonePe Wallet',
                    investment: 'e.g. Zerodha, Mutual Funds, FD',
                    emi: 'e.g. iPhone 16 EMI, Bike Loan',
                    other: 'e.g. Gift Card, Office Reimbursement',
                  };
                  const isEmiGroup = accType === 'emi' || accGroupId === 'emi';
                  const isCardGroup = accType === 'card' || accGroupId === 'card';
                  return (
                    <>
                    <div className="space-y-3 p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-header)]/60">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[var(--text-primary)]">
                          {editingAccountId ? 'Edit Account' : 'Add New Account'}
                        </span>
                        {editingAccountId && (
                          <button
                            type="button"
                            onClick={resetAccountForm}
                            className="text-[10.5px] font-semibold text-[var(--fg-rose)] cursor-pointer"
                          >
                            Cancel Edit
                          </button>
                        )}
                      </div>

                      {/* Step 1: Account Group (single clear selector — no duplicate Type grid!) */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className="text-[10.5px] font-bold uppercase tracking-wide text-[var(--text-secondary)]">
                            1. Account Group
                          </label>
                          <button
                            type="button"
                            onClick={() => setSettingsTab('groups')}
                            className="text-[10.5px] font-semibold text-[var(--fg-sky)] hover:underline cursor-pointer"
                          >
                            + Custom Group
                          </button>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                          {allAccountGroups.map((g) => {
                            const active = accGroupId === g.id;
                            return (
                              <button
                                key={g.id}
                                type="button"
                                onClick={() => {
                                  setAccGroupId(g.id);
                                  setAccType(accountTypeForGroupId(g.id));
                                }}
                                style={{
                                  borderColor: active ? g.color : undefined,
                                  backgroundColor: active ? `${g.color}22` : undefined,
                                }}
                                className={`flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-left text-[11px] font-semibold cursor-pointer transition ${
                                  active
                                    ? 'text-[var(--text-primary)]'
                                    : 'border-[var(--border-subtle)] bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                <span className="shrink-0">{g.icon}</span>
                                <span className="truncate">{g.name}</span>
                              </button>
                            );
                          })}
                        </div>
                        <p className="text-[10.5px] text-[var(--text-muted)]">
                          {groupHints[selectedGroup?.id] || `Saved under "${selectedGroup?.name}" group.`}
                        </p>
                      </div>

                      {/* Step 2: Account Name */}
                      <div className="space-y-1">
                        <label className="text-[10.5px] font-bold uppercase tracking-wide text-[var(--text-secondary)]">
                          2. Account Name
                        </label>
                        <input
                          type="text"
                          value={accName}
                          onChange={(e) => setAccName(e.target.value)}
                          placeholder={groupPlaceholders[selectedGroup?.id] || 'Enter account name'}
                          className="w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-amber-500"
                        />
                      </div>

                      {/* Step 3: Opening Balance or EMI Details */}
                      {isEmiGroup ? (
                        <div className="space-y-2 pt-1 border-t border-[var(--border-subtle)]">
                          <label className="text-[10.5px] font-bold uppercase tracking-wide text-[var(--fg-rose)] block">
                            3. Loan / EMI Details
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="number"
                              step="0.01"
                              value={emiTotal}
                              onChange={(e) => setEmiTotal(e.target.value)}
                              placeholder="Total due (e.g. 60000)"
                              className="w-full px-2.5 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                            />
                            <input
                              type="number"
                              step="0.01"
                              value={emiMonthly}
                              onChange={(e) => setEmiMonthly(e.target.value)}
                              placeholder="Monthly EMI (5000)"
                              className="w-full px-2.5 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                            />
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            <input
                              type="number"
                              value={emiTenure}
                              onChange={(e) => setEmiTenure(e.target.value)}
                              placeholder="Tenure mo"
                              className="w-full px-2.5 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                            />
                            <input
                              type="number"
                              value={emiPaidBefore}
                              onChange={(e) => setEmiPaidBefore(e.target.value)}
                              placeholder="Paid mo"
                              className="w-full px-2.5 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                            />
                            <input
                              type="number"
                              min="1"
                              max="31"
                              value={emiDueDay}
                              onChange={(e) => setEmiDueDay(e.target.value)}
                              placeholder="Due day"
                              className="w-full px-2.5 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                            />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div className="space-y-1">
                              <label className="text-[10px] font-semibold text-[var(--text-muted)] block">
                                Start Month (Optional)
                              </label>
                              <input
                                type="month"
                                value={emiStartMonth}
                                onChange={(e) => setEmiStartMonth(e.target.value)}
                                className="w-full px-2.5 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-semibold text-[var(--text-muted)] block">
                                On Credit Card (Optional)
                              </label>
                              <select
                                value={emiLinkedAccId}
                                onChange={(e) => setEmiLinkedAccId(e.target.value)}
                                className="w-full px-2.5 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                              >
                                <option value="">Direct / Bank EMI</option>
                                {creditCardAccounts.map((cc) => (
                                  <option key={cc.id} value={cc.id}>
                                    {cc.icon} {cc.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                          <p className="text-[10px] text-[var(--text-muted)]">
                            Short months auto-adjust due day (e.g. 31 → Feb 28/29, Apr 30).
                          </p>
                          <button
                            type="button"
                            onClick={() => handleSaveAccount()}
                            className="w-full py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold cursor-pointer"
                          >
                            {editingAccountId ? 'Update Loan / EMI' : 'Add Loan / EMI'}
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          <div className="space-y-1">
                            <label className="text-[10.5px] font-bold uppercase tracking-wide text-[var(--text-secondary)]">
                              3. Opening Balance
                            </label>
                            <div className="flex gap-2">
                              <input
                                type="number"
                                step="0.01"
                                value={accOpening}
                                onChange={(e) => setAccOpening(e.target.value)}
                                placeholder={`Current balance (${defaultCurrency}0)`}
                                className="flex-1 px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500"
                              />
                              {!isCardGroup && (
                                <button
                                  type="button"
                                  onClick={() => handleSaveAccount()}
                                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer shrink-0"
                                >
                                  {editingAccountId ? 'Update' : 'Add Account'}
                                </button>
                              )}
                            </div>
                          </div>
                          {isCardGroup && (
                            <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                              <label className="text-[10.5px] font-bold uppercase tracking-wide text-[var(--fg-amber)] block">
                                Billing &amp; Limit (Optional)
                              </label>
                              <div className="grid grid-cols-3 gap-2">
                                <input
                                  type="number"
                                  min="1"
                                  max="31"
                                  value={cardStmtDay}
                                  onChange={(e) => setCardStmtDay(e.target.value)}
                                  placeholder="Bill day"
                                  aria-label="Statement billing day"
                                  className="w-full px-2.5 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                                />
                                <input
                                  type="number"
                                  min="1"
                                  max="31"
                                  value={cardDueDay}
                                  onChange={(e) => setCardDueDay(e.target.value)}
                                  placeholder="Due day"
                                  aria-label="Payment due day"
                                  className="w-full px-2.5 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                                />
                                <input
                                  type="number"
                                  step="0.01"
                                  value={cardLimit}
                                  onChange={(e) => setCardLimit(e.target.value)}
                                  placeholder={`Limit (${defaultCurrency})`}
                                  aria-label="Credit limit"
                                  className="w-full px-2.5 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                                />
                              </div>
                              <p className="text-[10px] text-[var(--text-muted)]">
                                Short months auto-adjust (e.g. 31 → Feb 28/29, Apr 30).
                              </p>
                              <button
                                type="button"
                                onClick={() => handleSaveAccount()}
                                className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer"
                              >
                                {editingAccountId ? 'Update Credit Card' : 'Add Credit Card'}
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Existing Accounts List (Edit / Move Group / Safe Delete right from Settings) */}
                    {nonEmptyAccountGroups.length > 0 && (
                      <div className="space-y-2.5 pt-1">
                        {nonEmptyAccountGroups.map(({ group, accounts, totalBalance: grpTotal }) => (
                          <div key={group.id} className="space-y-1.5">
                            <div className="flex items-center justify-between px-1">
                              <span className="text-[10px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                                {group.icon} {group.name} ({accounts.length})
                              </span>
                              <span className="text-[10px] font-bold text-[var(--text-secondary)] tabular-nums">
                                {formatMoney(grpTotal, defaultCurrency)}
                              </span>
                            </div>
                            {accounts.map((acc) => {
                              const txCount = countTxForAccount(acc.id);
                              return (
                                <div
                                  key={acc.id}
                                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-header)]"
                                >
                                  <div className="flex items-center gap-2 min-w-0 flex-1">
                                    <span className="shrink-0">{acc.icon}</span>
                                    <div className="min-w-0">
                                      <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                                        {acc.name}
                                      </div>
                                      <div className="text-[10px] text-[var(--text-muted)] tabular-nums">
                                        {formatMoney(balances[acc.id] ?? 0, defaultCurrency)}
                                        {txCount > 0 ? ` · ${txCount} tx` : ''}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => startEditAccount(acc)}
                                      className="p-1.5 rounded-lg hover:bg-[var(--bg-active)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                                      aria-label={`Edit ${acc.name}`}
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => requestDeleteAccount(acc)}
                                      className="p-1.5 rounded-lg hover:bg-rose-500/15 text-[var(--fg-rose)] cursor-pointer"
                                      aria-label={`Delete ${acc.name}`}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    )}
                    </>
                  );
                })() : settingsTab === 'groups' ? (
                  <>
                    <form onSubmit={handleAddGroup} className="space-y-2 p-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-header)]/60">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[var(--text-primary)]">
                          {editingGroupId ? 'Edit Custom Group' : 'Add Custom Group'}
                        </span>
                        {editingGroupId && (
                          <button type="button" onClick={resetGroupForm} className="text-[10.5px] font-semibold text-[var(--fg-rose)] cursor-pointer">
                            Cancel
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-6 gap-1">
                        {GROUP_EMOJIS.map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => setGroupEmoji(em)}
                            className={`w-full aspect-square max-w-[36px] rounded-lg border text-sm flex items-center justify-center cursor-pointer ${
                              groupEmoji === em ? 'border-emerald-500 bg-emerald-500/20' : 'border-transparent hover:bg-[var(--bg-hover)]'
                            }`}
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {ACCOUNT_GROUP_COLORS.map((col) => (
                          <button
                            key={col}
                            type="button"
                            onClick={() => setGroupColor(col)}
                            style={{ backgroundColor: col }}
                            className={`w-5 h-5 rounded-full cursor-pointer transition ${
                              groupColor === col ? 'ring-2 ring-[var(--text-primary)] ring-offset-1 ring-offset-[var(--bg-header)] scale-110' : 'opacity-70'
                            }`}
                            aria-label={`Color ${col}`}
                          />
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={groupName}
                          onChange={(e) => setGroupName(e.target.value)}
                          placeholder="Group name (e.g. Business, Family)"
                          className="flex-1 px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                        />
                        <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold cursor-pointer">
                          {editingGroupId ? 'Update' : 'Add'}
                        </button>
                      </div>
                    </form>
                    <div className="space-y-1.5">
                      {groupedAccounts.map(({ group, accounts, totalBalance: grpTotal }) => (
                        <div key={group.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-header)]">
                          <div className="flex items-center gap-2 min-w-0">
                            <span>{group.icon}</span>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[var(--text-primary)] truncate">{group.name}</div>
                              <div className="text-[10px] text-[var(--text-muted)] tabular-nums">
                                {accounts.length} {accounts.length === 1 ? 'account' : 'accounts'} · {formatMoney(grpTotal, defaultCurrency)}
                              </div>
                            </div>
                          </div>
                          {!group.isDefault && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => startEditGroup(group)}
                                aria-label={`Edit ${group.name}`}
                                className="p-1.5 rounded-lg hover:bg-[var(--bg-active)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => requestDeleteGroup(group)}
                                aria-label={`Delete ${group.name}`}
                                className="p-1.5 rounded-lg hover:bg-rose-500/15 text-[var(--fg-rose)] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </>
                ) : settingsTab === 'categories' ? (
                  <>
                    <div className="grid grid-cols-2 gap-1.5">
                      {['expense', 'income'].map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setCatKind(k)}
                          className={`py-1.5 rounded-xl text-xs font-bold capitalize cursor-pointer ${
                            catKind === k
                              ? k === 'income' ? 'bg-emerald-500 text-slate-950' : 'bg-rose-500 text-white'
                              : 'bg-[var(--bg-hover)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {k} Category
                        </button>
                      ))}
                    </div>
                    <form onSubmit={handleAddCategory} className="flex gap-2">
                      <input
                        type="text"
                        value={catLabel}
                        onChange={(e) => setCatLabel(e.target.value)}
                        placeholder={`New ${catKind} category`}
                        className="flex-1 px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                      />
                      <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold cursor-pointer">
                        Add
                      </button>
                    </form>
                    <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
                      <div className="text-xs font-bold text-[var(--text-primary)]">Individual Tags</div>
                      <form onSubmit={handleAddTagSetting} className="flex gap-2">
                        <input
                          type="text"
                          value={newTagInput}
                          onChange={(e) => setNewTagInput(e.target.value)}
                          placeholder="Add tag (e.g. GoaTrip, Office)"
                          className="flex-1 px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                        />
                        <button type="submit" className="px-4 py-2 rounded-xl bg-sky-500 text-slate-950 text-xs font-bold cursor-pointer">
                          Add
                        </button>
                      </form>
                      <div className="flex flex-wrap gap-1.5">
                        {allAvailableTags.map((tg) => (
                          <span
                            key={tg}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-header)] border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-primary)]"
                          >
                            <span>#{tg}</span>
                            {moneyTags.some((x) => x.toLowerCase() === tg.toLowerCase()) && (
                              <button type="button" onClick={() => handleDeleteTagSetting(tg)} className="text-[var(--fg-rose)] cursor-pointer">
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </span>
                        ))}
                      </div>
                    </div>
                  </>
                ) : null}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Single Floating + Button (Transactions, Stats & Accounts tabs) */}
      {spendTab !== 'more' && (
        <button
          type="button"
          onClick={() => openAddModal('expense')}
          aria-label="Add transaction"
          title="Add Expense, Income, or Transfer"
          className="absolute right-4 md:right-6 bottom-[68px] z-30 w-13 h-13 rounded-2xl bg-amber-500 hover:bg-amber-400 active:scale-95 text-[#1c1917] shadow-xl flex items-center justify-center transition cursor-pointer"
        >
          <Plus className="w-6 h-6 stroke-[2.5]" />
        </button>
      )}

      {/* 4-Tab Bottom Navigation Bar (Transactions | Stats | Accounts | More) */}
      <nav
        aria-label="Spend navigation"
        className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-header)]/95 backdrop-blur px-2 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] grid grid-cols-4 gap-1 z-20"
      >
        {[
          { id: 'transactions', label: 'Transactions', Icon: ReceiptText },
          { id: 'stats', label: 'Stats', Icon: PieChart },
          { id: 'accounts', label: 'Accounts', Icon: Landmark },
          { id: 'more', label: 'More', Icon: SlidersHorizontal },
        ].map(({ id, label, Icon }) => {
          const active = spendTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setSpendTab(id)}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl transition cursor-pointer ${
                active
                  ? 'text-[var(--fg-amber)] bg-amber-500/12'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="text-[10px] font-bold leading-none truncate">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Excel / CSV Import Preview Modal */}
      <ResponsiveModal
        open={Boolean(importPreview)}
        onClose={() => setImportPreview(null)}
        title="Import Preview"
        subtitle={importPreview ? `${importPreview.fileName} · ${importPreview.sheetName}` : ''}
        maxWidthClass="md:max-w-md"
        bodyClassName="p-4 space-y-3"
      >
        {importPreview && (
          <>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-rose-500/12 p-2">
                <div className="text-[10px] text-[var(--text-muted)] font-semibold">Expenses</div>
                <div className="text-sm font-extrabold text-[var(--fg-rose)] tabular-nums">
                  {importPreview.plan.counts.expense}
                </div>
              </div>
              <div className="rounded-xl bg-emerald-500/12 p-2">
                <div className="text-[10px] text-[var(--text-muted)] font-semibold">Income</div>
                <div className="text-sm font-extrabold text-[var(--fg-emerald)] tabular-nums">
                  {importPreview.plan.counts.income}
                </div>
              </div>
              <div className="rounded-xl bg-sky-500/12 p-2">
                <div className="text-[10px] text-[var(--text-muted)] font-semibold">Transfers</div>
                <div className="text-sm font-extrabold text-[var(--fg-sky)] tabular-nums">
                  {importPreview.plan.counts.transfer}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-header)]/70 p-3 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">New accounts to create</span>
                <span className="font-bold text-[var(--text-primary)]">{importPreview.plan.newAccounts.length}</span>
              </div>
              {importPreview.plan.newAccounts.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {importPreview.plan.newAccounts.map((a) => (
                    <span key={a.id} className="px-2 py-0.5 rounded-full bg-[var(--bg-hover)] text-[10px] font-semibold">
                      {a.icon} {a.name}
                    </span>
                  ))}
                </div>
              )}
              <div className="flex justify-between pt-1">
                <span className="text-[var(--text-secondary)]">New categories</span>
                <span className="font-bold text-[var(--text-primary)]">{importPreview.plan.newCategories.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">New #tags</span>
                <span className="font-bold text-[var(--fg-emerald)]">{importPreview.plan.newTags.length}</span>
              </div>
              {importPreview.plan.skippedDuplicates > 0 && (
                <div className="flex justify-between">
                  <span className="text-[var(--text-secondary)]">Duplicates skipped</span>
                  <span className="font-bold text-[var(--fg-amber)]">{importPreview.plan.skippedDuplicates}</span>
                </div>
              )}
              {importPreview.plan.ignoredSubcategoryCount > 0 && (
                <div className="text-[10.5px] text-[var(--text-muted)] pt-1 border-t border-[var(--border-subtle)]">
                  ℹ️ {importPreview.plan.ignoredSubcategoryCount} subcategory cell(s) ignored (Tags used instead).
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setImportPreview(null)}
                className="py-2.5 rounded-xl bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={importPreview.plan.entries.length === 0}
                onClick={handleConfirmImport}
                className="py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold disabled:opacity-45 cursor-pointer"
              >
                Import {importPreview.plan.entries.length} Rows
              </button>
            </div>
          </>
        )}
      </ResponsiveModal>

      {/* Add / Edit Transaction Modal */}
      <ResponsiveModal
        open={txModalOpen}
        onClose={() => {
          setEditingTxId(null);
          setKeypadOpen(false);
          setTxModalOpen(false);
        }}
        title={`${editingTxId ? 'Edit' : 'Add'} ${txType.charAt(0).toUpperCase()}${txType.slice(1)}`}
        maxWidthClass="md:max-w-sm"
        maxHeightClass="max-h-[92dvh] md:max-h-[86vh]"
        bodyClassName="flex flex-col min-h-0"
      >
        <form
          onSubmit={handleSaveTx}
          onMouseDownCapture={(e) => {
            if (keypadOpen && !e.target?.closest?.('[data-amount-zone="true"]')) {
              setKeypadOpen(false);
            }
          }}
          className="flex-1 min-h-0 flex flex-col"
        >
          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
            <div className="grid grid-cols-3 gap-1">
              {['expense', 'income', 'transfer'].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setTxType(t);
                    if (t === 'income') setTxCategory('salary');
                    if (t === 'expense') setTxCategory('food');
                  }}
                  className={`py-1.5 rounded-xl text-[11px] font-bold capitalize cursor-pointer ${
                    txType === t
                      ? t === 'income'
                        ? 'bg-emerald-500 text-slate-950'
                        : t === 'transfer'
                          ? 'bg-sky-500 text-slate-950'
                          : 'bg-rose-500 text-white'
                      : 'bg-[var(--bg-hover)] text-[var(--text-secondary)]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div data-amount-zone="true">
              <button
                type="button"
                onClick={() => setKeypadOpen(true)}
                className={`md:hidden w-full px-3.5 py-3 rounded-xl bg-[var(--bg-input-field)] border text-left flex items-center justify-between cursor-pointer transition ${
                  keypadOpen ? 'border-emerald-500 ring-1 ring-emerald-500/40' : 'border-[var(--border-subtle)]'
                }`}
              >
                <span className="text-xs font-semibold text-[var(--text-muted)]">Amount (tap for keypad)</span>
                <span className="text-xl font-bold text-[var(--text-primary)] tabular-nums">
                  {defaultCurrency}
                  {txAmount || '0'}
                </span>
              </button>
              <div
                className={`hidden md:flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border transition ${
                  keypadOpen ? 'border-emerald-500 ring-1 ring-emerald-500/40' : 'border-[var(--border-subtle)]'
                }`}
              >
                <span className="text-base font-bold text-[var(--text-muted)] shrink-0">{defaultCurrency}</span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={txAmount}
                  onChange={(e) => setTxAmount(e.target.value)}
                  placeholder="0"
                  aria-label="Amount"
                  className="flex-1 min-w-0 bg-transparent text-xl font-bold text-[var(--text-primary)] tabular-nums outline-none"
                />
                <button
                  type="button"
                  onClick={() => setKeypadOpen((v) => !v)}
                  aria-label="Toggle calculator keypad"
                  className={`p-2 rounded-lg cursor-pointer transition shrink-0 ${
                    keypadOpen
                      ? 'bg-emerald-500/20 text-[var(--fg-emerald)]'
                      : 'bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Calculator className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold text-[var(--text-muted)]">Date</label>
                <input
                  type="date"
                  value={txDate}
                  onFocus={() => setKeypadOpen(false)}
                  onChange={(e) => setTxDate(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500"
                />
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTxDate(todayDateKey())}
                    className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold cursor-pointer ${
                      txDate === todayDateKey()
                        ? 'bg-emerald-500/15 border-emerald-500/50 text-[var(--fg-emerald)]'
                        : 'bg-[var(--bg-hover)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const d = new Date();
                      d.setDate(d.getDate() - 1);
                      setTxDate(todayDateKey(d));
                    }}
                    className="px-2 py-0.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-hover)] text-[10px] font-semibold text-[var(--text-secondary)] cursor-pointer"
                  >
                    Yesterday
                  </button>
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold text-[var(--text-muted)]">Time</label>
                <input
                  type="time"
                  value={txTime}
                  onFocus={() => setKeypadOpen(false)}
                  onChange={(e) => setTxTime(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500"
                />
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTxTime(nowTimeKey())}
                    className="px-2 py-0.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-hover)] text-[10px] font-semibold text-[var(--text-secondary)] cursor-pointer"
                  >
                    Now
                  </button>
                </div>
              </div>
            </div>

            {/* Accounts */}
            <div className="space-y-2">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-semibold text-[var(--text-muted)]">
                    {txType === 'income'
                      ? 'Account (Deposit To)'
                      : txType === 'transfer'
                        ? 'From Account'
                        : 'Account (Paid From)'}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setKeypadOpen(false);
                      setTxModalOpen(false);
                      resetAccountForm();
                      setSettingsTab('accounts');
                      setSpendTab('more');
                    }}
                    className="text-[10px] font-semibold text-[var(--fg-sky)] hover:underline cursor-pointer"
                  >
                    + Add Account
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setKeypadOpen(false);
                    if (moneyAccounts.length === 0) {
                      setTxModalOpen(false);
                      setSettingsTab('accounts');
                      setSpendTab('more');
                      return;
                    }
                    setPickerMode('account');
                  }}
                  className="md:hidden w-full px-3 py-2.5 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-left flex items-center justify-between cursor-pointer"
                >
                  <span className={txAccountId && accountMap.get(txAccountId) ? 'text-[var(--text-primary)] font-medium truncate' : 'text-[var(--text-muted)]'}>
                    {txAccountId && accountMap.get(txAccountId)
                      ? `${accountMap.get(txAccountId).icon} ${accountMap.get(txAccountId).name}`
                      : 'Select account'}
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 rotate-90" />
                </button>
                <select
                  value={txAccountId}
                  onFocus={() => setKeypadOpen(false)}
                  onChange={(e) => setTxAccountId(e.target.value)}
                  className="hidden md:block w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500"
                >
                  <option value="">Select account</option>
                  {nonEmptyAccountGroups.map(({ group, accounts }) => (
                    <optgroup key={group.id} label={`${group.icon} ${group.name}`}>
                      {accounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.icon} {acc.name} ({formatMoney(balances[acc.id] ?? 0, defaultCurrency)})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              {txType === 'transfer' && (
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-[var(--text-muted)]">To Account</label>
                  <button
                    type="button"
                    onClick={() => {
                      setKeypadOpen(false);
                      setPickerMode('toAccount');
                    }}
                    className="md:hidden w-full px-3 py-2.5 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-left flex items-center justify-between cursor-pointer"
                  >
                    <span className={txToAccountId && accountMap.get(txToAccountId) ? 'text-[var(--text-primary)] font-medium truncate' : 'text-[var(--text-muted)]'}>
                      {txToAccountId && accountMap.get(txToAccountId)
                        ? `${accountMap.get(txToAccountId).icon} ${accountMap.get(txToAccountId).name}`
                        : 'Select destination account'}
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 rotate-90" />
                  </button>
                  <select
                    value={txToAccountId}
                    onFocus={() => setKeypadOpen(false)}
                    onChange={(e) => setTxToAccountId(e.target.value)}
                    className="hidden md:block w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500"
                  >
                    <option value="">Select destination account</option>
                    {nonEmptyAccountGroups.map(({ group, accounts }) => (
                      <optgroup key={group.id} label={`${group.icon} ${group.name}`}>
                        {accounts.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {acc.icon} {acc.name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Category + Individual Tags */}
            {txType !== 'transfer' && (
              <div className="space-y-2">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-semibold text-[var(--text-muted)]">Category</label>
                    <button
                      type="button"
                      onClick={() => {
                        setKeypadOpen(false);
                        setTxModalOpen(false);
                        setSettingsTab('categories');
                        setSpendTab('more');
                      }}
                      className="text-[10px] font-semibold text-[var(--fg-sky)] hover:underline cursor-pointer"
                    >
                      Manage
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setKeypadOpen(false);
                      setPickerMode('category');
                    }}
                    className="md:hidden w-full px-3 py-2.5 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-left flex items-center justify-between cursor-pointer"
                  >
                    <span className="text-[var(--text-primary)] font-medium truncate">
                      {(() => {
                        const c = getMoneyCategoryMeta(txCategory, customMoneyCategories);
                        return `${c.emoji} ${c.label}`;
                      })()}
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 rotate-90" />
                  </button>
                  <select
                    value={txCategory}
                    onFocus={() => setKeypadOpen(false)}
                    onChange={(e) => setTxCategory(e.target.value)}
                    className="hidden md:block w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500"
                  >
                    {activeCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.emoji} {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-semibold text-[var(--text-muted)]">
                    Tags (optional)
                  </label>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {normalizeMoneyTags([...allAvailableTags, ...txTags]).map((tag) => {
                      const active = txTags.some((t) => t.toLowerCase() === tag.toLowerCase());
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() =>
                            setTxTags((prev) =>
                              prev.some((t) => t.toLowerCase() === tag.toLowerCase())
                                ? prev.filter((t) => t.toLowerCase() !== tag.toLowerCase())
                                : [...prev, tag].slice(0, 8)
                            )
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[10.5px] font-semibold cursor-pointer ${
                            active
                              ? 'bg-emerald-500/20 border-emerald-500/60 text-[var(--fg-emerald)]'
                              : 'bg-[var(--bg-hover)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                          }`}
                        >
                          <span>#{tag}</span>
                          {active && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                        </button>
                      );
                    })}
                    {txAddingTag ? (
                      <input
                        type="text"
                        value={txNewTagDraft}
                        onChange={(e) => setTxNewTagDraft(e.target.value)}
                        onBlur={commitTxNewTag}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            commitTxNewTag();
                          }
                          if (e.key === 'Escape') {
                            setTxNewTagDraft('');
                            setTxAddingTag(false);
                          }
                        }}
                        placeholder="Tag name"
                        autoFocus
                        className="w-24 px-2 py-0.5 rounded-full bg-[var(--bg-input-field)] border border-emerald-500 text-[10.5px] text-[var(--text-primary)] outline-none"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setTxAddingTag(true)}
                        className="inline-flex items-center gap-0.5 px-2.5 py-1 rounded-full border border-dashed border-[var(--border-subtle)] text-[10.5px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>New tag</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            <input
              type="text"
              value={txTitle}
              onFocus={() => setKeypadOpen(false)}
              onChange={(e) => setTxTitle(e.target.value)}
              placeholder={txType === 'transfer' ? 'Title (e.g. ATM withdrawal)' : 'Title / Paid to (optional)'}
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500"
            />

            <input
              type="text"
              value={txNote}
              onFocus={() => setKeypadOpen(false)}
              onChange={(e) => setTxNote(e.target.value)}
              placeholder="Note / remark (optional)"
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500"
            />

            <button
              type="submit"
              className={`w-full py-2.5 rounded-xl text-xs font-bold cursor-pointer capitalize ${
                txType === 'income'
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                  : txType === 'transfer'
                    ? 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                    : 'bg-rose-500 hover:bg-rose-400 text-white'
              }`}
            >
              {editingTxId ? `Update ${txType}` : `Save ${txType}`}
            </button>
          </div>

          {keypadOpen && (
            <div
              data-amount-zone="true"
              className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-header)] p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
            >
              <AmountKeypad
                value={txAmount}
                currency={defaultCurrency}
                onChange={setTxAmount}
                onDone={() => setKeypadOpen(false)}
              />
            </div>
          )}
        </form>
      </ResponsiveModal>

      {/* Quick Pay EMI Modal */}
      <ResponsiveModal
        open={Boolean(payingEmiAcc)}
        onClose={() => setPayingEmiAcc(null)}
        title={payingEmiAcc ? `Pay ${payingEmiAcc.name}` : 'Pay EMI'}
        maxWidthClass="md:max-w-sm"
        bodyClassName="p-4"
      >
        <form onSubmit={handleConfirmPayEmi} className="space-y-3">
          <div>
            <label className="text-[10.5px] font-semibold text-[var(--text-muted)] block mb-1">
              EMI Amount ({defaultCurrency})
            </label>
            <input
              type="number"
              step="0.01"
              value={payEmiAmount}
              onChange={(e) => setPayEmiAmount(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-base font-bold text-[var(--text-primary)] tabular-nums outline-none focus:border-rose-500"
            />
          </div>
          <div>
            <label className="text-[10.5px] font-semibold text-[var(--text-muted)] block mb-1">
              Pay From Account
            </label>
            <select
              value={payEmiFromId}
              onChange={(e) => setPayEmiFromId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-rose-500"
            >
              <option value="">Select account</option>
              {nonEmiAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.icon} {a.name} ({formatMoney(balances[a.id] ?? 0, defaultCurrency)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[10.5px] font-semibold text-[var(--text-muted)] block mb-1">Date</label>
            <input
              type="date"
              value={payEmiDate}
              onChange={(e) => setPayEmiDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
            />
          </div>
          <label className="flex items-start justify-between gap-2 p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-hover)]/45 cursor-pointer">
            <div>
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                Count in monthly expenses
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">
                {payEmiCountExpense
                  ? 'Logs as EMI expense and reduces loan due'
                  : 'Logs as transfer (excludes from expense total)'}
              </div>
            </div>
            <input
              type="checkbox"
              checked={payEmiCountExpense}
              onChange={(e) => setPayEmiCountExpense(e.target.checked)}
              className="mt-0.5 accent-rose-500"
            />
          </label>
          <input
            type="text"
            value={payEmiNote}
            onChange={(e) => setPayEmiNote(e.target.value)}
            placeholder="Note (optional)"
            className="w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
          />
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold cursor-pointer"
          >
            Confirm EMI Payment
          </button>
        </form>
      </ResponsiveModal>

      {/* In-App Scan / Paste Payment Receipt Modal */}
      <ResponsiveModal
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        title="Scan or Paste Receipt"
        maxWidthClass="md:max-w-sm"
        bodyClassName="p-4 space-y-3"
      >
        <input
          ref={scanFileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handlePickScanFile}
        />
        <button
          type="button"
          onClick={() => scanFileInputRef.current?.click()}
          disabled={scanningOcr}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-[var(--fg-amber)] text-xs font-bold cursor-pointer"
        >
          <ReceiptText className="w-4 h-4" />
          <span>{scanningOcr ? 'Scanning screenshot…' : 'Upload Payment Screenshot'}</span>
        </button>
        <div className="space-y-1.5">
          <label className="text-[10.5px] font-semibold text-[var(--text-muted)]">
            Or paste UPI / Bank SMS text
          </label>
          <textarea
            rows={4}
            value={scanPasteText}
            onChange={(e) => setScanPasteText(e.target.value)}
            placeholder="e.g. Paid ₹14 to Raghunathan from slice UPI Ref 123456…"
            className="w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-amber-500"
          />
        </div>
        <button
          type="button"
          onClick={handleParsePastedReceipt}
          disabled={!scanPasteText.trim()}
          className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#1c1917] text-xs font-bold disabled:opacity-45 cursor-pointer"
        >
          Extract Transaction
        </button>
      </ResponsiveModal>

      <ReceiptConfirmSheet
        open={receiptSheetOpen}
        sheetTitle="Add to SelfSpace Spend"
        thumbnailUrl={scanThumbUrl}
        isAutoAdded={false}
        txType={receiptDraft.type}
        amount={receiptDraft.amount}
        title={receiptDraft.title}
        category={receiptDraft.category}
        tags={receiptDraft.tags}
        note={receiptDraft.note}
        accountId={receiptDraft.accountId}
        date={receiptDraft.date}
        time={receiptDraft.time}
        currency={defaultCurrency}
        moneyAccounts={moneyAccounts}
        customMoneyCategories={customMoneyCategories}
        moneySubcategories={moneySubcategories}
        moneyTags={moneyTags}
        expenses={expenses}
        onChange={(patch) => setReceiptDraft((prev) => ({ ...prev, ...patch }))}
        onAddNewTag={(tag) => onSaveMoneyTags?.(normalizeMoneyTags([...moneyTags, tag]))}
        onUndoOrCancel={() => {
          if (scanThumbUrl) {
            URL.revokeObjectURL(scanThumbUrl);
            setScanThumbUrl('');
          }
          setReceiptSheetOpen(false);
        }}
        onDoneOrSave={handleSaveReceiptSheet}
        undoLabel="Cancel"
        doneLabel="Save"
        onClose={() => setReceiptSheetOpen(false)}
      />

      {/* Mobile Picker Sheet */}
      <MobileActionSheet
        open={pickerMode !== null}
        title={
          pickerMode === 'account'
            ? txType === 'income'
              ? 'Deposit To Account'
              : txType === 'transfer'
                ? 'From Account'
                : 'Paid From Account'
            : pickerMode === 'toAccount'
              ? 'To Account'
              : 'Select Category'
        }
        onClose={() => setPickerMode(null)}
        actions={
          pickerMode === 'account' || pickerMode === 'toAccount'
            ? nonEmptyAccountGroups.flatMap(({ group, accounts }) =>
                accounts.map((acc) => ({
                  key: acc.id,
                  label: `${acc.icon} ${acc.name}`,
                  subtitle: `${group.icon} ${group.name} · ${formatMoney(balances[acc.id] ?? 0, defaultCurrency)}`,
                  selected: (pickerMode === 'account' ? txAccountId : txToAccountId) === acc.id,
                  onPress: () => {
                    if (pickerMode === 'account') setTxAccountId(acc.id);
                    else setTxToAccountId(acc.id);
                  },
                }))
              )
            : activeCategories.map((c) => ({
                key: c.id,
                label: `${c.emoji} ${c.label}`,
                selected: txCategory === c.id,
                onPress: () => setTxCategory(c.id),
              }))
        }
      />

      <ThemedConfirmModal
        open={Boolean(confirmDeleteTx)}
        title="Delete transaction?"
        message={
          confirmDeleteTx
            ? `Remove "${confirmDeleteTx.title}" (${formatMoney(confirmDeleteTx.amount, confirmDeleteTx.currency)}) from your ledger?`
            : ''
        }
        confirmLabel="Delete"
        danger
        onCancel={() => setConfirmDeleteTx(null)}
        onConfirm={() => {
          const target = confirmDeleteTx;
          setConfirmDeleteTx(null);
          if (target) onSaveExpenses?.(expenses.filter((x) => x.id !== target.id));
        }}
      />

      {/* Safe Delete Account Modal (checks linked transactions!) */}
      <ResponsiveModal
        open={Boolean(deleteAccountTarget)}
        onClose={() => setDeleteAccountTarget(null)}
        title={`Delete "${deleteAccountTarget?.account?.name || ''}"?`}
        maxWidthClass="md:max-w-sm"
        bodyClassName="p-4 space-y-3"
      >
        {deleteAccountTarget && (
          <>
            {deleteAccountTarget.txCount > 0 ? (
              <div className="space-y-2.5 text-xs">
                <p className="text-[var(--text-secondary)]">
                  This account has{' '}
                  <strong className="text-[var(--fg-amber)]">
                    {deleteAccountTarget.txCount} transaction{deleteAccountTarget.txCount === 1 ? '' : 's'}
                  </strong>
                  . Choose what to do with them so no data is lost:
                </p>
                <div className="space-y-1.5">
                  <label className="text-[10.5px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                    Move transactions to
                  </label>
                  <select
                    value={deleteMoveToId}
                    onChange={(e) => setDeleteMoveToId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                  >
                    {moneyAccounts
                      .filter((a) => a.id !== deleteAccountTarget.account.id && a.type !== 'emi')
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.icon} {a.name}
                        </option>
                      ))}
                    <option value="__unlink__">Keep transactions (No Account)</option>
                  </select>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[var(--text-secondary)]">
                No transactions are linked to this account. It can be safely deleted.
              </p>
            )}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeleteAccountTarget(null)}
                className="py-2.5 rounded-xl bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteAccount}
                className="py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold cursor-pointer"
              >
                {deleteAccountTarget.txCount > 0 ? 'Move & Delete' : 'Delete Account'}
              </button>
            </div>
          </>
        )}
      </ResponsiveModal>

      {/* Safe Delete Group Modal (checks linked accounts & transactions!) */}
      <ThemedConfirmModal
        open={Boolean(deleteGroupTarget)}
        title={`Delete group "${deleteGroupTarget?.group?.name || ''}"?`}
        message={
          deleteGroupTarget?.accCount > 0
            ? `This group contains ${deleteGroupTarget.accCount} account${deleteGroupTarget.accCount === 1 ? '' : 's'} (${deleteGroupTarget.txCount} transaction${deleteGroupTarget.txCount === 1 ? '' : 's'}). Deleting it will safely move those accounts to their default groups — no data will be lost.`
            : 'This group has no accounts. Delete it?'
        }
        confirmLabel={deleteGroupTarget?.accCount > 0 ? 'Move Accounts & Delete' : 'Delete Group'}
        danger
        onCancel={() => setDeleteGroupTarget(null)}
        onConfirm={confirmDeleteGroup}
      />

    </div>
  );
}

