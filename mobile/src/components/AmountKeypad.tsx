import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Calculator, Check, Delete } from 'lucide-react-native';
import type { ThemePalette } from '../lib/constants';
import { evaluateCalcExpression } from '../lib/superFeatures';

function appendToken(prev: string, tok: string): string {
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

interface AmountKeypadProps {
  value: string;
  currency: string;
  palette: ThemePalette;
  isLight: boolean;
  onChange: (next: string) => void;
  onDone: () => void;
}

export function AmountKeypad({
  value,
  currency,
  palette,
  isLight,
  onChange,
  onDone,
}: AmountKeypadProps) {
  const [mode, setMode] = useState<'numpad' | 'calc'>('numpad');
  const [expr, setExpr] = useState(() => String(value || ''));

  const liveCalcResult = useMemo(() => evaluateCalcExpression(expr), [expr]);

  function handleNumKey(tok: string) {
    const next = appendToken(String(value || ''), tok);
    if (next.length > 14) return;
    onChange(next);
  }

  function handleNumBackspace() {
    onChange(String(value || '').slice(0, -1));
  }

  function openCalc(starterOp = '') {
    const cur = String(value || '').trim();
    if (starterOp && cur) setExpr(`${cur}${starterOp}`);
    else setExpr(cur);
    setMode('calc');
  }

  function handleCalcKey(tok: string) {
    if (tok === 'AC') {
      setExpr('');
      return;
    }
    if (tok === 'BS') {
      setExpr((prev) => prev.slice(0, -1));
      return;
    }
    if (tok === '=') {
      if (liveCalcResult !== null) setExpr(String(liveCalcResult));
      return;
    }
    setExpr((prev) => {
      const next = appendToken(prev, tok);
      return next.length > 32 ? prev : next;
    });
  }

  function commitCalcAndDone() {
    if (expr.trim() === '') {
      onChange('');
    } else if (liveCalcResult !== null && Number.isFinite(liveCalcResult)) {
      const clean = Math.abs(liveCalcResult);
      onChange(clean === 0 ? '' : String(Math.round(clean * 100) / 100));
    }
    setMode('numpad');
    onDone();
  }

  const keyBg = isLight ? '#FFFFFF' : '#1E2722';

  if (mode === 'calc') {
    const rows = [
      ['AC', 'BS', '%', '÷'],
      ['7', '8', '9', '×'],
      ['4', '5', '6', '-'],
      ['1', '2', '3', '+'],
      ['00', '0', '.', '='],
    ];
    return (
      <View
        style={{
          backgroundColor: palette.bgHeader,
          borderColor: palette.borderSubtle,
          borderWidth: 1,
        }}
        className="rounded-2xl p-2.5 gap-2"
      >
        <View
          style={{
            backgroundColor: palette.bgInputField,
            borderColor: palette.borderSubtle,
            borderWidth: 1,
          }}
          className="rounded-xl px-3 py-2 items-end"
        >
          <Text
            style={{ color: palette.textMuted, fontFamily: 'monospace' }}
            className="text-[11px]"
            numberOfLines={1}
          >
            {expr || '0'}
          </Text>
          <Text
            style={{ color: palette.fgEmerald, fontVariant: ['tabular-nums'] }}
            className="text-lg font-bold"
          >
            {liveCalcResult !== null ? `= ${currency}${liveCalcResult}` : `${currency}0`}
          </Text>
        </View>

        <View className="gap-1.5">
          {rows.map((row, ri) => (
            <View key={ri} className="flex-row gap-1.5">
              {row.map((key) => {
                const isOp = '÷×-+%'.includes(key);
                const isEq = key === '=';
                const isAc = key === 'AC';
                return (
                  <Pressable
                    key={key}
                    onPress={() => handleCalcKey(key)}
                    style={({ pressed }) => ({
                      flex: 1,
                      height: 42,
                      borderRadius: 12,
                      alignItems: 'center',
                      justifyContent: 'center',
                      opacity: pressed ? 0.78 : 1,
                      backgroundColor: isEq
                        ? '#10B981'
                        : isAc
                          ? 'rgba(244,63,94,0.18)'
                          : isOp
                            ? 'rgba(56,189,248,0.18)'
                            : keyBg,
                      borderColor: isEq || isAc || isOp ? 'transparent' : palette.borderSubtle,
                      borderWidth: 1,
                    })}
                  >
                    {key === 'BS' ? (
                      <Delete size={16} color={palette.textPrimary} />
                    ) : (
                      <Text
                        style={{
                          color: isEq
                            ? '#003824'
                            : isAc
                              ? '#FB7185'
                              : isOp
                                ? palette.fgSky
                                : palette.textPrimary,
                        }}
                        className="text-[15px] font-bold"
                      >
                        {key === '-' ? '−' : key}
                      </Text>
                    )}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>

        <View className="flex-row gap-1.5 pt-0.5">
          <Pressable
            onPress={() => {
              if (expr.trim() === '') {
                onChange('');
              } else if (liveCalcResult !== null && Number.isFinite(liveCalcResult)) {
                const clean = Math.abs(liveCalcResult);
                onChange(clean === 0 ? '' : String(Math.round(clean * 100) / 100));
              }
              setMode('numpad');
            }}
            style={{
              flex: 1,
              height: 38,
              backgroundColor: palette.bgHover,
              borderColor: palette.borderSubtle,
              borderWidth: 1,
            }}
            className="rounded-xl items-center justify-center"
          >
            <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold">
              Back to Keypad
            </Text>
          </Pressable>
          <Pressable
            onPress={commitCalcAndDone}
            style={{ flex: 1, height: 38, backgroundColor: '#10B981' }}
            className="rounded-xl flex-row items-center justify-center gap-1"
          >
            <Check size={14} color="#003824" strokeWidth={2.5} />
            <Text style={{ color: '#003824' }} className="text-xs font-bold">
              Done
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View
      style={{
        backgroundColor: palette.bgHeader,
        borderColor: palette.borderSubtle,
        borderWidth: 1,
      }}
      className="rounded-2xl p-2 flex-row gap-1.5"
    >
      {/* Left 3x4 Numeric Grid */}
      <View style={{ flex: 3 }} className="gap-1.5">
        {[
          ['1', '2', '3'],
          ['4', '5', '6'],
          ['7', '8', '9'],
          ['0', '.', '00'],
        ].map((row, ri) => (
          <View key={ri} className="flex-row gap-1.5">
            {row.map((k) => (
              <Pressable
                key={k}
                onPress={() => handleNumKey(k)}
                style={({ pressed }) => ({
                  flex: 1,
                  height: 42,
                  borderRadius: 12,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: pressed ? palette.bgHover : keyBg,
                  borderColor: palette.borderSubtle,
                  borderWidth: 1,
                })}
              >
                <Text
                  style={{ color: palette.textPrimary, fontVariant: ['tabular-nums'] }}
                  className="text-[16px] font-bold"
                >
                  {k}
                </Text>
              </Pressable>
            ))}
          </View>
        ))}
      </View>

      {/* Right Action Column: Backspace, Minus, Done, Calc under Done */}
      <View style={{ flex: 1 }} className="gap-1.5">
        <Pressable
          onPress={handleNumBackspace}
          style={({ pressed }) => ({
            height: 42,
            borderRadius: 12,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: palette.bgHover,
            opacity: pressed ? 0.75 : 1,
          })}
          accessibilityLabel="Backspace"
        >
          <Delete size={17} color={palette.textPrimary} />
        </Pressable>
        <Pressable
          onPress={() => openCalc('-')}
          style={({ pressed }) => ({
            height: 42,
            borderRadius: 12,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'rgba(56,189,248,0.18)',
            opacity: pressed ? 0.75 : 1,
          })}
          accessibilityLabel="Subtract in calculator"
        >
          <Text style={{ color: palette.fgSky }} className="text-lg font-bold">
            −
          </Text>
        </Pressable>
        <Pressable
          onPress={onDone}
          style={({ pressed }) => ({
            height: 42,
            borderRadius: 12,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 2,
            backgroundColor: '#10B981',
            opacity: pressed ? 0.85 : 1,
          })}
          accessibilityLabel="Done"
        >
          <Check size={13} color="#003824" strokeWidth={2.5} />
          <Text style={{ color: '#003824' }} className="text-[11px] font-bold">
            Done
          </Text>
        </Pressable>
        <Pressable
          onPress={() => openCalc('')}
          style={({ pressed }) => ({
            height: 42,
            borderRadius: 12,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 3,
            backgroundColor: 'rgba(245,158,11,0.18)',
            opacity: pressed ? 0.75 : 1,
          })}
          accessibilityLabel="Open calculator"
        >
          <Calculator size={13} color="#F59E0B" />
          <Text style={{ color: '#F59E0B' }} className="text-[11px] font-bold">
            Calc
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
