import { useMemo, useState } from 'react';
import { Check, Plus, Tag, Wallet, X } from 'lucide-react';
import {
  formatMoney,
  formatReceiptDateTimeChip,
  getAllAvailableMoneyTags,
  getAllMoneyCategories,
  getMoneyCategoryMeta,
  nowTimeKey,
  todayDateKey,
} from '../lib/superFeatures.js';
import AmountKeypad from './AmountKeypad.jsx';
import { MobileActionSheet, ResponsiveModal } from './MobileSheet.jsx';

export function AboutMoneySpendBody({
  thumbnailUrl = '',
  isAutoAdded = false,
  scanning = false,
  txType,
  amount,
  title,
  category,
  tags = [],
  note,
  accountId,
  date,
  time,
  currency = '₹',
  moneyAccounts = [],
  customMoneyCategories = [],
  moneySubcategories = {},
  moneyTags = [],
  expenses = [],
  onChange,
  onAddNewTag,
  onUndoOrCancel,
  onDoneOrSave,
  undoLabel = 'Undo',
  doneLabel = 'Done',
  saving = false,
}) {
  const [editingAmount, setEditingAmount] = useState(false);
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [accountSheetOpen, setAccountSheetOpen] = useState(false);
  const [addingTag, setAddingTag] = useState(false);
  const [newTagDraft, setNewTagDraft] = useState('');

  const categories = useMemo(
    () => getAllMoneyCategories(customMoneyCategories, txType === 'income' ? 'income' : 'expense'),
    [customMoneyCategories, txType]
  );
  const availableTags = useMemo(
    () => getAllAvailableMoneyTags(moneyTags, moneySubcategories, [...expenses, { tags }]),
    [moneyTags, moneySubcategories, expenses, tags]
  );
  const activeCatMeta = getMoneyCategoryMeta(category, customMoneyCategories);
  const nonEmiAccounts = useMemo(
    () => moneyAccounts.filter((a) => a?.type !== 'emi'),
    [moneyAccounts]
  );
  const selectedAccount = useMemo(
    () => nonEmiAccounts.find((a) => a.id === accountId) || null,
    [nonEmiAccounts, accountId]
  );

  const toggleTag = (tag) => {
    const exists = tags.some((t) => t.toLowerCase() === tag.toLowerCase());
    const nextTags = exists
      ? tags.filter((t) => t.toLowerCase() !== tag.toLowerCase())
      : [...tags, tag].slice(0, 8);
    onChange({ tags: nextTags });
  };

  const commitNewTag = () => {
    const clean = newTagDraft.trim().replace(/^#+/, '').trim().slice(0, 28);
    setNewTagDraft('');
    setAddingTag(false);
    if (!clean) return;
    onAddNewTag?.(clean);
    if (!tags.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      onChange({ tags: [...tags, clean].slice(0, 8) });
    }
  };

  const numAmt = Number(String(amount || '').replace(/,/g, '')) || 0;
  const dateChip = formatReceiptDateTimeChip(date || todayDateKey(), time || nowTimeKey());

  return (
    <div className="space-y-3.5">
      {scanning && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-500/12 border border-amber-500/35 text-xs text-[var(--fg-amber)]">
          <span className="w-3.5 h-3.5 rounded-full border-2 border-amber-400 border-t-transparent animate-spin shrink-0" />
          <span>Scanning payment receipt…</span>
        </div>
      )}

      {/* AboutMoney Hero Card: Receipt Thumbnail + "Added to SelfSpace" + Large Amount + Payee */}
      <div className="flex items-start gap-3">
        {thumbnailUrl ? (
          <img
            src={thumbnailUrl}
            alt="Payment receipt"
            className="w-16 h-[84px] rounded-2xl object-cover border border-[var(--border-subtle)] bg-black/30 shrink-0 shadow-sm"
          />
        ) : null}

        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span
              className={`text-xs font-semibold ${
                isAutoAdded ? 'text-[var(--fg-emerald)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              {isAutoAdded ? '✓ Added to SelfSpace' : 'Add to SelfSpace Spend'}
            </span>
            <div className="inline-flex rounded-full p-0.5 bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-[10px]">
              {['expense', 'income'].map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() =>
                    onChange({
                      type: k,
                      category: k === 'income' ? 'salary' : 'other',
                    })
                  }
                  className={`px-2 py-0.5 rounded-full font-bold capitalize cursor-pointer transition ${
                    txType === k
                      ? k === 'income'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-rose-500 text-white'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>

          {editingAmount ? (
            <div className="flex items-center gap-1.5">
              <span className="text-2xl font-bold text-[var(--text-muted)]">{currency}</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                value={amount}
                onChange={(e) => onChange({ amount: e.target.value })}
                onBlur={() => setEditingAmount(false)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    setEditingAmount(false);
                  }
                }}
                autoFocus
                className="w-36 px-2 py-0.5 rounded-lg bg-[var(--bg-input-field)] border border-emerald-500 text-2xl font-bold text-[var(--text-primary)] tabular-nums outline-none"
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined' && window.innerWidth < 768) {
                  setKeypadOpen(true);
                } else {
                  setEditingAmount(true);
                }
              }}
              title="Tap to edit amount"
              className="text-left block cursor-pointer group"
            >
              <div className="text-3xl font-extrabold tracking-tight text-[var(--text-primary)] tabular-nums leading-none group-hover:text-[var(--fg-emerald)] transition">
                {numAmt > 0 ? formatMoney(numAmt, currency) : `${currency}0`}
              </div>
            </button>
          )}

          <input
            type="text"
            value={title}
            onChange={(e) => onChange({ title: e.target.value })}
            placeholder={txType === 'income' ? 'Received from…' : 'Paid to / Merchant…'}
            aria-label="Payee or merchant"
            className="w-full bg-transparent text-sm font-medium text-[var(--text-secondary)] placeholder:text-[var(--text-muted)] outline-none border-b border-transparent focus:border-[var(--border-subtle)] pb-0.5 truncate"
          />
          <div className="text-[11px] text-[var(--text-muted)] truncate">
            {activeCatMeta.emoji} {activeCatMeta.label}
            {tags.length > 0 ? ` · ${tags.map((t) => `#${t}`).join(' ')}` : ''}
          </div>
        </div>
      </div>

      {keypadOpen && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-header)] p-2">
          <AmountKeypad
            value={String(amount || '')}
            currency={currency}
            onChange={(val) => onChange({ amount: val })}
            onDone={() => setKeypadOpen(false)}
          />
        </div>
      )}

      {/* Date/Time & Account Pills */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="inline-flex items-center px-3 py-1.5 rounded-full bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] tabular-nums">
          {dateChip}
        </span>

        <button
          type="button"
          onClick={() => setAccountSheetOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer transition"
        >
          {selectedAccount ? (
            <span>
              {selectedAccount.icon} {selectedAccount.name}
            </span>
          ) : (
            <>
              <Wallet className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              <span className="text-[var(--text-secondary)]">Account</span>
            </>
          )}
        </button>
      </div>

      {/* Category Chips */}
      <div className="space-y-1.5">
        <div className="text-xs font-semibold text-[var(--text-secondary)]">Category</div>
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {categories.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onChange({ category: cat.id })}
                className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-bold border cursor-pointer transition ${
                  active
                    ? 'bg-[var(--text-primary)] text-[var(--bg-app)] border-[var(--text-primary)] shadow-xs'
                    : 'bg-[var(--bg-hover)]/75 text-[var(--text-primary)] border-[var(--border-subtle)] hover:bg-[var(--bg-active)]'
                }`}
              >
                <span>{cat.emoji}</span>
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Individual Tags Chips + New Tag */}
      <div className="space-y-1.5">
        <div className="text-xs font-semibold text-[var(--text-secondary)]">Tags</div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {availableTags.map((tag) => {
            const active = tags.some((t) => t.toLowerCase() === tag.toLowerCase());
            return (
              <button
                key={tag}
                type="button"
                onClick={() => toggleTag(tag)}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-2xl text-xs font-semibold border cursor-pointer transition ${
                  active
                    ? 'bg-emerald-500/20 border-emerald-500/60 text-[var(--fg-emerald)]'
                    : 'bg-[var(--bg-hover)]/75 border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Tag className="w-3 h-3" />
                <span>{tag}</span>
                {active && <Check className="w-3 h-3 stroke-[3]" />}
              </button>
            );
          })}

          {addingTag ? (
            <div className="inline-flex items-center gap-1">
              <input
                type="text"
                value={newTagDraft}
                onChange={(e) => setNewTagDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitNewTag();
                  }
                  if (e.key === 'Escape') {
                    setNewTagDraft('');
                    setAddingTag(false);
                  }
                }}
                onBlur={commitNewTag}
                placeholder="Tag name"
                autoFocus
                className="w-28 px-2.5 py-1 rounded-2xl bg-[var(--bg-input-field)] border border-emerald-500 text-xs text-[var(--text-primary)] outline-none"
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAddingTag(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-2xl bg-[var(--bg-hover)]/75 border border-dashed border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-active)] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New tag</span>
            </button>
          )}
        </div>
      </div>

      {/* Note Input */}
      <input
        type="text"
        value={note}
        onChange={(e) => onChange({ note: e.target.value })}
        placeholder="Add note (optional)…"
        className="w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-emerald-500"
      />

      {/* AboutMoney Undo | Done Bottom Pill Actions */}
      <div className="grid grid-cols-2 gap-2.5 pt-1">
        <button
          type="button"
          onClick={onUndoOrCancel}
          disabled={saving}
          className="py-3 rounded-full bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] border border-[var(--border-subtle)] text-sm font-bold text-[var(--text-primary)] cursor-pointer disabled:opacity-50 transition"
        >
          {undoLabel}
        </button>
        <button
          type="button"
          onClick={onDoneOrSave}
          disabled={saving || numAmt <= 0}
          className="py-3 rounded-full bg-[var(--text-primary)] hover:opacity-90 text-sm font-bold text-[var(--bg-app)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition"
        >
          {saving ? 'Saving…' : doneLabel}
        </button>
      </div>

      <MobileActionSheet
        open={accountSheetOpen}
        title="Select Account"
        onClose={() => setAccountSheetOpen(false)}
        actions={[
          {
            key: '__none__',
            label: 'No Account',
            selected: !accountId,
            onPress: () => onChange({ accountId: '' }),
          },
          ...nonEmiAccounts.map((acc) => ({
            key: acc.id,
            label: `${acc.icon} ${acc.name}`,
            selected: accountId === acc.id,
            onPress: () => onChange({ accountId: acc.id }),
          })),
        ]}
      />
    </div>
  );
}

export default function ReceiptConfirmSheet({
  open,
  sheetTitle = 'Payment Receipt',
  onClose,
  ...bodyProps
}) {
  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      title={sheetTitle}
      maxWidthClass="md:max-w-md"
      maxHeightClass="max-h-[92dvh] md:max-h-[86vh]"
      bodyClassName="p-4"
    >
      <AboutMoneySpendBody {...bodyProps} />
    </ResponsiveModal>
  );
}
