import { uuid } from './helpers';
import {
  DEFAULT_ACCOUNT_GROUPS,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  defaultGroupIdForAccountType,
  getAllMoneyCategories,
  getEffectiveEntryTags,
  getMoneyCategoryMeta,
  guessExpenseCategory,
  normalizeMoneyTags,
  todayDateKey,
  type AccountType,
  type CurrencySymbol,
  type ExpenseEntry,
  type MoneyAccount,
  type MoneyCategory,
  type MoneyTxType,
} from './superFeatures';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function parseExcelSerialDate(serial: number): { date: string; time: string } | null {
  const num = Number(serial);
  if (!Number.isFinite(num) || num <= 0) return null;
  const totalSeconds = Math.round(num * 86400);
  const days = Math.floor(totalSeconds / 86400);
  const secsOfDay = totalSeconds - days * 86400;
  const dt = new Date(Date.UTC(1899, 11, 30) + days * 86400 * 1000);
  const date = `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
  const hh = Math.floor(secsOfDay / 3600) % 24;
  const mm = Math.floor((secsOfDay % 3600) / 60);
  const hasTime = secsOfDay > 0;
  return { date, time: hasTime ? `${pad2(hh)}:${pad2(mm)}` : '' };
}

export function parseMoneyManagerDate(raw: unknown): { date: string; time: string } | null {
  if (raw == null || raw === '') return null;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return {
      date: `${raw.getFullYear()}-${pad2(raw.getMonth() + 1)}-${pad2(raw.getDate())}`,
      time: `${pad2(raw.getHours())}:${pad2(raw.getMinutes())}`,
    };
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return parseExcelSerialDate(raw);
  }
  const s = String(raw).trim();
  if (!s) return null;

  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::\d{2})?)?/);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return {
        date: `${year}-${pad2(month)}-${pad2(day)}`,
        time: iso[4] !== undefined ? `${pad2(Number(iso[4]))}:${iso[5]}` : '',
      };
    }
  }

  const dmy = s.match(
    /^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?)?/i
  );
  if (dmy) {
    let day = Number(dmy[1]);
    let month = Number(dmy[2]);
    const rawYr = Number(dmy[3]);
    const year = rawYr < 100 ? 2000 + rawYr : rawYr;
    if (month > 12 && day <= 12) {
      const tmp = day;
      day = month;
      month = tmp;
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 1990 && year <= 2100) {
      let time = '';
      if (dmy[4] !== undefined && dmy[5] !== undefined) {
        let hh = Number(dmy[4]);
        const mm = Number(dmy[5]);
        const ap = (dmy[6] || '').toLowerCase();
        if (ap === 'pm' && hh < 12) hh += 12;
        if (ap === 'am' && hh === 12) hh = 0;
        if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
          time = `${pad2(hh)}:${pad2(mm)}`;
        }
      }
      return { date: `${year}-${pad2(month)}-${pad2(day)}`, time };
    }
  }
  return null;
}

export function normalizeCurrencySymbol(raw: unknown, fallback: CurrencySymbol = '₹'): CurrencySymbol {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return fallback;
  if (s === 'INR' || s === '₹' || s === 'RS' || s === 'RS.') return '₹';
  if (s === 'USD' || s === '$') return '$';
  if (s === 'EUR' || s === '€') return '€';
  return fallback;
}

export function guessAccountTypeFromName(name: string): { type: AccountType; icon: string; color: string } {
  const s = String(name || '').toLowerCase();
  if (/\bemi\b|loan|mortgage|finance/.test(s)) {
    return { type: 'emi', icon: '📅', color: '#f43f5e' };
  }
  if (/\bcc\b|credit\s*card|credit|rupay\s*cc|amex|mastercard/.test(s)) {
    return { type: 'card', icon: '💳', color: '#f59e0b' };
  }
  if (/debit/.test(s)) {
    return { type: 'debit_card', icon: '🏧', color: '#06b6d4' };
  }
  if (/\bcash\b|pocket/.test(s)) {
    return { type: 'cash', icon: '💵', color: '#10b981' };
  }
  if (/invest|mutual|sip|zerodha|groww|stock|fd\b|ppf|nps|demat/.test(s)) {
    return { type: 'investment', icon: '📈', color: '#22c55e' };
  }
  if (/slice|paytm|phonepe|gpay|google\s*pay|upi|wallet|amazon\s*pay|mobikwik|cred/.test(s)) {
    return { type: 'wallet', icon: '📱', color: '#a78bfa' };
  }
  if (/\bsbi\b|hdfc|icici|axis|kotak|pnb|bob|canara|union|indusind|idfc|federal|bank|savings|account/.test(s)) {
    return { type: 'bank', icon: '🏦', color: '#38bdf8' };
  }
  return { type: 'other', icon: '🗂️', color: '#94a3b8' };
}

function splitImportTags(raw: unknown): string[] {
  if (!raw) return [];
  return normalizeMoneyTags(
    String(raw)
      .split(/[,;|/]+/)
      .map((t) => t.trim())
      .filter(Boolean)
  );
}

function txDedupSignature(entry: Partial<ExpenseEntry>, accountNameMap: Map<string, string>): string {
  const accName = (entry.accountId ? accountNameMap.get(entry.accountId) : '') || '';
  const amt = Math.round((Number(entry.amount) || 0) * 100) / 100;
  return [
    entry.type || 'expense',
    entry.date || '',
    entry.time || '',
    amt.toFixed(2),
    String(entry.title || '').trim().toLowerCase(),
    accName.trim().toLowerCase(),
  ].join('|');
}

export interface MoneyImportPlan {
  entries: ExpenseEntry[];
  newAccounts: MoneyAccount[];
  newCategories: MoneyCategory[];
  newTags: string[];
  skippedDuplicates: number;
  skippedRows: number;
  skippedTransfersIn: number;
  ignoredSubcategoryCount: number;
  counts: { expense: number; income: number; transfer: number };
}

export function buildMoneyImportPlan(
  rows: unknown[][],
  opts: {
    existingExpenses?: ExpenseEntry[];
    existingAccounts?: MoneyAccount[];
    existingCustomCategories?: MoneyCategory[];
    existingTags?: string[];
    defaultCurrency?: CurrencySymbol;
  } = {}
): MoneyImportPlan {
  const {
    existingExpenses = [],
    existingAccounts = [],
    existingCustomCategories = [],
    existingTags = [],
    defaultCurrency = '₹',
  } = opts;

  const empty: MoneyImportPlan = {
    entries: [],
    newAccounts: [],
    newCategories: [],
    newTags: [],
    skippedDuplicates: 0,
    skippedRows: 0,
    skippedTransfersIn: 0,
    ignoredSubcategoryCount: 0,
    counts: { expense: 0, income: 0, transfer: 0 },
  };
  if (!Array.isArray(rows) || rows.length < 2) return empty;

  let headerIdx = -1;
  for (let i = 0; i < Math.min(rows.length, 10); i += 1) {
    const r = rows[i];
    if (!Array.isArray(r)) continue;
    const lower = r.map((c) => String(c ?? '').trim().toLowerCase());
    if (
      lower.some((c) => c === 'date') &&
      lower.some((c) => c === 'amount' || c === 'inr' || c === 'income/expense' || c === 'category')
    ) {
      headerIdx = i;
      break;
    }
  }
  if (headerIdx === -1) headerIdx = 0;

  const headers = rows[headerIdx].map((c) => String(c ?? '').trim().toLowerCase());
  const firstCol = (...names: string[]) => headers.findIndex((h) => names.includes(h));
  const lastCol = (...names: string[]) => {
    for (let i = headers.length - 1; i >= 0; i -= 1) {
      if (names.includes(headers[i])) return i;
    }
    return -1;
  };

  const colDate = firstCol('date', 'datetime', 'time', 'transaction date');
  const colAccount = firstCol('account', 'wallet', 'from account', 'payment mode');
  const colCategory = firstCol('category');
  const colSubcategory = firstCol('subcategory', 'sub category', 'sub-category');
  const colNote = firstCol('note', 'memo', 'remarks', 'remark');
  const colDesc = firstCol('description', 'details', 'payee', 'merchant', 'title');
  const colType = firstCol('income/expense', 'type', 'tx type', 'transaction type', 'kind');
  const colTag = firstCol('tag', 'tags', 'label', 'labels');
  const colAmount = firstCol('amount', 'inr', 'value', 'total', 'usd', 'eur');
  const colCurrency = firstCol('currency', 'curr');
  const colFallbackAmt = lastCol('account', 'inr', 'amount');

  const accountByKey = new Map<string, MoneyAccount>();
  const accountNameById = new Map<string, string>();
  for (const a of existingAccounts) {
    if (!a?.name) continue;
    accountByKey.set(a.name.trim().toLowerCase(), a);
    accountNameById.set(a.id, a.name.trim().toLowerCase());
  }

  const allBuiltInAndCustom: MoneyCategory[] = [
    ...EXPENSE_CATEGORIES.map((c) => ({ ...c, kind: 'expense' as const })),
    ...INCOME_CATEGORIES.map((c) => ({ ...c, kind: 'income' as const })),
    ...(Array.isArray(existingCustomCategories) ? existingCustomCategories : []),
  ];
  const findCategory = (label: string, kind: 'expense' | 'income') => {
    const clean = String(label || '').trim().toLowerCase();
    if (!clean) return null;
    return (
      allBuiltInAndCustom.find(
        (c) =>
          c.kind === kind &&
          (c.label.trim().toLowerCase() === clean || c.id.trim().toLowerCase() === clean)
      ) || null
    );
  };

  const newAccounts: MoneyAccount[] = [];
  const newCategories: MoneyCategory[] = [];
  const newTagsSet = new Set(normalizeMoneyTags(existingTags).map((t) => t.toLowerCase()));
  const newTags: string[] = [];

  const ensureAccount = (rawName: string): MoneyAccount | null => {
    const cleanName = String(rawName || '').trim().slice(0, 36);
    if (!cleanName) return null;
    const key = cleanName.toLowerCase();
    const existing = accountByKey.get(key);
    if (existing) return existing;
    const guessed = guessAccountTypeFromName(cleanName);
    const acc: MoneyAccount = {
      id: uuid(),
      name: cleanName,
      icon: guessed.icon,
      color: guessed.color,
      type: guessed.type,
      groupId: defaultGroupIdForAccountType(guessed.type),
      openingBalance: 0,
    };
    accountByKey.set(key, acc);
    accountNameById.set(acc.id, key);
    newAccounts.push(acc);
    return acc;
  };

  const ensureCategory = (rawLabel: string, kind: 'expense' | 'income'): string => {
    const clean = String(rawLabel || '').trim().slice(0, 28);
    if (!clean) return kind === 'income' ? 'income_other' : 'other';
    const existing = findCategory(clean, kind);
    if (existing) return existing.id;

    const catObj: MoneyCategory = {
      id: `imp_${kind}_${clean.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 18)}_${Date.now().toString(36).slice(-3)}`,
      label: clean,
      emoji: kind === 'income' ? '💰' : getMoneyCategoryMeta(guessExpenseCategory(clean)).emoji || '🏷️',
      color: kind === 'income' ? '#10b981' : '#f59e0b',
      kind,
    };
    allBuiltInAndCustom.push(catObj);
    newCategories.push(catObj);
    return catObj.id;
  };

  const existingSigs = new Set<string>();
  for (const e of existingExpenses) {
    existingSigs.add(txDedupSignature(e, accountNameById));
  }
  const seenBatchSigs = new Set<string>();

  const entries: ExpenseEntry[] = [];
  let skippedDuplicates = 0;
  let skippedRows = 0;
  let skippedTransfersIn = 0;
  let ignoredSubcategoryCount = 0;
  const counts = { expense: 0, income: 0, transfer: 0 };

  for (let r = headerIdx + 1; r < rows.length; r += 1) {
    const row = rows[r];
    if (!Array.isArray(row) || row.every((c) => String(c ?? '').trim() === '')) continue;

    const parsedDate = colDate >= 0 ? parseMoneyManagerDate(row[colDate]) : null;
    const rawType = colType >= 0 ? String(row[colType] ?? '').trim().toLowerCase() : 'expense';
    if (/transfer[-\s]?in/.test(rawType)) {
      skippedTransfersIn += 1;
      continue;
    }

    let txType: MoneyTxType = 'expense';
    if (/income|credit|earning/.test(rawType)) txType = 'income';
    else if (/transfer/.test(rawType)) txType = 'transfer';

    let amtNum = Number(String(colAmount >= 0 ? row[colAmount] ?? '' : '').replace(/,/g, '').trim());
    if ((!Number.isFinite(amtNum) || amtNum <= 0) && colFallbackAmt >= 0 && colFallbackAmt !== colAccount) {
      amtNum = Number(String(row[colFallbackAmt] ?? '').replace(/,/g, '').trim());
    }
    if (!Number.isFinite(amtNum) || amtNum <= 0 || amtNum > 100000000) {
      skippedRows += 1;
      continue;
    }
    const amount = Math.round(amtNum * 100) / 100;

    const currency = colCurrency >= 0 ? normalizeCurrencySymbol(row[colCurrency], defaultCurrency) : defaultCurrency;
    const rawAccount = colAccount >= 0 ? String(row[colAccount] ?? '').trim() : '';
    const rawCategory = colCategory >= 0 ? String(row[colCategory] ?? '').trim() : '';
    // Subcategory intentionally NOT imported — user uses Tags under Category instead
    if (colSubcategory >= 0 && String(row[colSubcategory] ?? '').trim()) {
      ignoredSubcategoryCount += 1;
    }
    const rawNote = colNote >= 0 ? String(row[colNote] ?? '').trim() : '';
    const rawDesc = colDesc >= 0 ? String(row[colDesc] ?? '').trim() : '';
    const rowTags = colTag >= 0 ? splitImportTags(row[colTag]) : [];

    for (const tg of rowTags) {
      const k = tg.toLowerCase();
      if (!newTagsSet.has(k)) {
        newTagsSet.add(k);
        newTags.push(tg);
      }
    }

    const fromAcc = ensureAccount(rawAccount);
    let toAcc: MoneyAccount | null = null;
    let categoryId = 'other';
    if (txType === 'transfer') {
      toAcc = ensureAccount(rawCategory);
    } else {
      categoryId = ensureCategory(rawCategory, txType === 'income' ? 'income' : 'expense');
    }

    const title =
      rawNote ||
      rawDesc ||
      (txType === 'transfer' ? (toAcc ? `Transfer to ${toAcc.name}` : 'Transfer') : rawCategory || 'Imported');
    const note = rawNote && rawDesc && rawNote !== rawDesc ? rawDesc.slice(0, 160) : '';
    const date = parsedDate?.date || todayDateKey();
    const time = parsedDate?.time || '';

    const entry: ExpenseEntry = {
      id: uuid(),
      type: txType,
      title: String(title).slice(0, 80),
      amount,
      currency,
      category: txType === 'transfer' ? 'other' : categoryId,
      ...(rowTags.length > 0 ? { tags: rowTags.slice(0, 8) } : {}),
      ...(note ? { note } : {}),
      ...(fromAcc ? { accountId: fromAcc.id } : {}),
      ...(txType === 'transfer' && toAcc ? { toAccountId: toAcc.id } : {}),
      date,
      ...(time ? { time } : {}),
      createdAt: `${date}T${time || '12:00'}:00.000Z`,
    };

    const sig = txDedupSignature(entry, accountNameById);
    if (existingSigs.has(sig) || seenBatchSigs.has(sig)) {
      skippedDuplicates += 1;
      continue;
    }
    seenBatchSigs.add(sig);
    entries.push(entry);
    counts[txType] += 1;
  }

  return {
    entries,
    newAccounts,
    newCategories,
    newTags,
    skippedDuplicates,
    skippedRows,
    skippedTransfersIn,
    ignoredSubcategoryCount,
    counts,
  };
}

export function extractSheetRowsFromWorkbook(XLSX: any, workbook: any): { sheetName: string; rows: unknown[][] } {
  const names: string[] = workbook?.SheetNames || [];
  if (!names.length) return { sheetName: '', rows: [] };
  const preferred =
    names.find((n) => /money\s*manager|expense|transaction|spend|ledger/i.test(n)) || names[0];
  const sheet = workbook.Sheets[preferred];
  const rows: unknown[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: true });
  return { sheetName: preferred, rows };
}

export function buildMoneyCsvExport(
  expenses: ExpenseEntry[] = [],
  moneyAccounts: MoneyAccount[] = [],
  customMoneyCategories: MoneyCategory[] = [],
  defaultCurrency: CurrencySymbol = '₹'
): string {
  const accMap = new Map((moneyAccounts || []).map((a) => [a.id, a.name]));
  const esc = (v: unknown) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = ['Date', 'Account', 'Category', 'Note', 'Amount', 'Currency', 'Income/Expense', 'Tag'];
  const lines = [header.join(',')];
  for (const e of expenses || []) {
    const type = e.type || 'expense';
    const dt = e.time ? `${e.date || ''} ${e.time}:00` : e.date || '';
    const acc = e.accountId ? accMap.get(e.accountId) || '' : '';
    const cat =
      type === 'transfer'
        ? e.toAccountId
          ? accMap.get(e.toAccountId) || 'Transfer'
          : 'Transfer'
        : getMoneyCategoryMeta(e.category, customMoneyCategories).label;
    const note = [e.title, e.note].filter(Boolean).join(' — ');
    const cur =
      e.currency === '$'
        ? 'USD'
        : e.currency === '€'
          ? 'EUR'
          : defaultCurrency === '$'
            ? 'USD'
            : defaultCurrency === '€'
              ? 'EUR'
              : 'INR';
    const kindLabel = type === 'income' ? 'Income' : type === 'transfer' ? 'Transfer-Out' : 'Expense';
    const tags = getEffectiveEntryTags(e).join(', ');
    lines.push([dt, acc, cat, note, e.amount, cur, kindLabel, tags].map(esc).join(','));
  }
  return lines.join('\n');
}

export interface CategoryStatItem {
  id: string;
  label: string;
  emoji: string;
  color: string;
  amount: number;
  count: number;
  pct: number;
}

export interface TagStatItem {
  tag: string;
  amount: number;
  count: number;
  pct: number;
}

export function computeSpendStats(
  entries: ExpenseEntry[] = [],
  customMoneyCategories: MoneyCategory[] = [],
  kind: 'expense' | 'income' = 'expense'
): { total: number; count: number; byCategory: CategoryStatItem[]; byTag: TagStatItem[] } {
  const filtered = (Array.isArray(entries) ? entries : []).filter((e) => (e.type || 'expense') === kind);
  let total = 0;
  const catMap = new Map<string, Omit<CategoryStatItem, 'pct'>>();
  const tagMap = new Map<string, Omit<TagStatItem, 'pct'>>();

  for (const e of filtered) {
    const amt = Number(e.amount) || 0;
    if (amt <= 0) continue;
    total += amt;

    const meta = getMoneyCategoryMeta(e.category, customMoneyCategories);
    const curCat = catMap.get(meta.id) || {
      id: meta.id,
      label: meta.label,
      emoji: meta.emoji,
      color: meta.color || (kind === 'income' ? '#10b981' : '#f59e0b'),
      amount: 0,
      count: 0,
    };
    curCat.amount = Math.round((curCat.amount + amt) * 100) / 100;
    curCat.count += 1;
    catMap.set(meta.id, curCat);

    for (const tg of getEffectiveEntryTags(e)) {
      const key = tg.toLowerCase();
      const curTag = tagMap.get(key) || { tag: tg, amount: 0, count: 0 };
      curTag.amount = Math.round((curTag.amount + amt) * 100) / 100;
      curTag.count += 1;
      tagMap.set(key, curTag);
    }
  }

  total = Math.round(total * 100) / 100;
  const byCategory = [...catMap.values()]
    .sort((a, b) => b.amount - a.amount)
    .map((c) => ({ ...c, pct: total > 0 ? Math.round((c.amount / total) * 1000) / 10 : 0 }));
  const byTag = [...tagMap.values()]
    .sort((a, b) => b.amount - a.amount)
    .map((t) => ({ ...t, pct: total > 0 ? Math.round((t.amount / total) * 1000) / 10 : 0 }));

  return { total, count: filtered.length, byCategory, byTag };
}

export { DEFAULT_ACCOUNT_GROUPS, getAllMoneyCategories };
