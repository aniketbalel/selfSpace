import { useMemo, useState } from 'react';
import { Calculator, Check, Delete } from 'lucide-react';
import { evaluateCalcExpression } from '../lib/superFeatures.js';

function appendToken(prev, tok) {
  if (tok === '00' && (!prev || prev === '0')) return '0';
  if (tok === '.') {
    const seg = prev.split(/[+\-×÷]/).pop() || '';
    if (seg.includes('.')) return prev;
    return seg === '' ? `${prev}0.` : `${prev}.`;
  }
  if ('+-×÷'.includes(tok)) {
    if (!prev) return tok === '-' ? '-' : '';
    const last = prev[prev.length - 1];
    if ('+-×÷'.includes(last)) {
      return `${prev.slice(0, -1)}${tok}`;
    }
    return `${prev}${tok}`;
  }
  if (tok === '%') {
    if (!prev || '+-×÷%'.includes(prev[prev.length - 1])) return prev;
    return `${prev}%`;
  }
  if (prev === '0' && tok !== '.') return tok;
  return `${prev}${tok}`;
}

export default function AmountKeypad({ value, currency = '₹', onChange, onDone }) {
  const [mode, setMode] = useState('numpad'); // 'numpad' | 'calc'
  const [expr, setExpr] = useState(() => String(value || ''));

  const liveCalcResult = useMemo(() => evaluateCalcExpression(expr), [expr]);

  const handleNumKey = (tok) => {
    const next = appendToken(String(value || ''), tok);
    if (next.length > 14) return;
    onChange?.(next);
  };

  const handleNumBackspace = () => {
    onChange?.(String(value || '').slice(0, -1));
  };

  const openCalc = (starterOp = '') => {
    const cur = String(value || '').trim();
    if (starterOp && cur) {
      setExpr(`${cur}${starterOp}`);
    } else {
      setExpr(cur);
    }
    setMode('calc');
  };

  const handleCalcKey = (tok) => {
    if (tok === 'AC') {
      setExpr('');
      return;
    }
    if (tok === 'BS') {
      setExpr((prev) => prev.slice(0, -1));
      return;
    }
    if (tok === '=') {
      if (liveCalcResult !== null) {
        setExpr(String(liveCalcResult));
      }
      return;
    }
    setExpr((prev) => {
      const next = appendToken(prev, tok);
      return next.length > 32 ? prev : next;
    });
  };

  const commitCalcAndDone = () => {
    if (expr.trim() === '') {
      onChange?.('');
    } else if (liveCalcResult !== null && Number.isFinite(liveCalcResult)) {
      const clean = Math.abs(liveCalcResult);
      onChange?.(clean === 0 ? '' : String(Math.round(clean * 100) / 100));
    }
    setMode('numpad');
    onDone?.();
  };

  if (mode === 'calc') {
    const rows = [
      ['AC', 'BS', '%', '÷'],
      ['7', '8', '9', '×'],
      ['4', '5', '6', '-'],
      ['1', '2', '3', '+'],
      ['.', '0', '00', '='],
    ];
    return (
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-header)] p-2.5 space-y-2 select-none">
        <div className="rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] px-3 py-2 text-right">
          <div className="text-[11px] text-[var(--text-muted)] font-mono truncate min-h-[16px]">
            {expr || '0'}
          </div>
          <div className="text-lg font-bold text-[var(--fg-emerald)] tabular-nums leading-tight">
            {liveCalcResult !== null ? `= ${currency}${liveCalcResult}` : `${currency}0`}
          </div>
        </div>

        <div className="space-y-1.5">
          {rows.map((row, ri) => (
            <div key={ri} className="grid grid-cols-4 gap-1.5">
              {row.map((key) => {
                const isOp = '÷×-+%'.includes(key);
                const isEq = key === '=';
                const isAc = key === 'AC';
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleCalcKey(key)}
                    className={`h-[42px] rounded-xl text-[15px] font-bold flex items-center justify-center cursor-pointer active:scale-95 transition ${
                      isEq
                        ? 'bg-emerald-500 text-[#003824] hover:bg-emerald-400'
                        : isAc
                          ? 'bg-rose-500/15 text-[var(--fg-rose)] hover:bg-rose-500/25'
                          : isOp
                            ? 'bg-sky-500/15 text-[var(--fg-sky)] hover:bg-sky-500/25'
                            : 'bg-[var(--bg-bubble)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)]/60'
                    }`}
                  >
                    {key === 'BS' ? (
                      <Delete className="w-4 h-4" />
                    ) : key === '-' ? (
                      '−'
                    ) : (
                      key
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={() => {
              if (expr.trim() === '') {
                onChange?.('');
              } else if (liveCalcResult !== null && Number.isFinite(liveCalcResult)) {
                const clean = Math.abs(liveCalcResult);
                onChange?.(clean === 0 ? '' : String(Math.round(clean * 100) / 100));
              }
              setMode('numpad');
            }}
            className="h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-hover)] text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
          >
            Back to Keypad
          </button>
          <button
            type="button"
            onClick={commitCalcAndDone}
            className="h-9 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#003824] text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Done</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-header)] p-2 select-none">
      <div className="grid grid-cols-4 gap-1.5">
        {/* Left 3x4 numeric pad */}
        <div className="col-span-3 grid grid-cols-3 gap-1.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '00'].map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => handleNumKey(k)}
              className="h-[42px] rounded-xl bg-[var(--bg-bubble)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)]/60 text-[16px] font-bold text-[var(--text-primary)] tabular-nums active:scale-95 transition cursor-pointer"
            >
              {k}
            </button>
          ))}
        </div>

        {/* Right action column: Backspace, Minus, Done, Calculator under Done */}
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onClick={handleNumBackspace}
            aria-label="Backspace"
            className="h-[42px] rounded-xl bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] text-[var(--text-primary)] flex items-center justify-center active:scale-95 transition cursor-pointer"
          >
            <Delete className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => openCalc('-')}
            aria-label="Subtract in calculator"
            title="Open calculator with minus"
            className="h-[42px] rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-[var(--fg-sky)] text-lg font-bold flex items-center justify-center active:scale-95 transition cursor-pointer"
          >
            −
          </button>
          <button
            type="button"
            onClick={() => onDone?.()}
            aria-label="Done entering amount"
            className="h-[42px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#003824] text-[11px] font-bold flex items-center justify-center gap-0.5 active:scale-95 transition cursor-pointer"
          >
            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Done</span>
          </button>
          <button
            type="button"
            onClick={() => openCalc('')}
            aria-label="Open calculator"
            title="Calculator"
            className="h-[42px] rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-[var(--fg-amber)] text-[11px] font-bold flex items-center justify-center gap-1 active:scale-95 transition cursor-pointer"
          >
            <Calculator className="w-3.5 h-3.5" />
            <span>Calc</span>
          </button>
        </div>
      </div>
    </div>
  );
}
