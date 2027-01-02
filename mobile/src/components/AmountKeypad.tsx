import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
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

/**
 * Responsive Amount Keypad + Calculator.
 * Uses TouchableOpacity with static StyleSheet objects (no Pressable style-function)
 * so NativeWind v4 + React Native 0.88 Fabric never drops key backgrounds or flex sizing.
 */
export function AmountKeypad({
  value,
  currency,
  palette,
  isLight,
  onChange,
  onDone,
}: AmountKeypadProps) {
  const { height } = useWindowDimensions();
  const [mode, setMode] = useState<'numpad' | 'calc'>('numpad');
  const [expr, setExpr] = useState(() => String(value || ''));

  const liveCalcResult = useMemo(() => evaluateCalcExpression(expr), [expr]);
  const keyH = Math.max(42, Math.min(54, Math.round(height * 0.056)));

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
      ['.', '0', '00', '='],
    ];
    return (
      <View
        style={[
          styles.container,
          {
            backgroundColor: palette.bgHeader,
            borderColor: palette.borderSubtle,
            padding: 10,
            gap: 8,
          },
        ]}
      >
        <View
          style={[
            styles.calcDisplay,
            {
              backgroundColor: palette.bgInputField,
              borderColor: palette.borderSubtle,
            },
          ]}
        >
          <Text
            style={{ color: palette.textMuted, fontFamily: 'monospace', fontSize: 12 }}
            numberOfLines={1}
          >
            {expr || '0'}
          </Text>
          <Text
            style={{
              color: palette.fgEmerald,
              fontVariant: ['tabular-nums'],
              fontSize: 20,
              fontWeight: '700',
            }}
          >
            {liveCalcResult !== null ? `= ${currency}${liveCalcResult}` : `${currency}0`}
          </Text>
        </View>

        <View style={{ gap: 6 }}>
          {rows.map((row, ri) => (
            <View key={ri} style={styles.row}>
              {row.map((key) => {
                const isOp = '÷×-+%'.includes(key);
                const isEq = key === '=';
                const isAc = key === 'AC';
                return (
                  <TouchableOpacity
                    key={key}
                    activeOpacity={0.72}
                    onPress={() => handleCalcKey(key)}
                    style={[
                      styles.key,
                      {
                        flex: 1,
                        height: Math.max(40, keyH - 2),
                        backgroundColor: isEq
                          ? '#10B981'
                          : isAc
                            ? 'rgba(244,63,94,0.2)'
                            : isOp
                              ? 'rgba(56,189,248,0.2)'
                              : keyBg,
                        borderColor: isEq || isAc || isOp ? 'transparent' : palette.borderSubtle,
                      },
                    ]}
                  >
                    {key === 'BS' ? (
                      <Delete size={17} color={palette.textPrimary} />
                    ) : (
                      <Text
                        style={{
                          fontSize: 16,
                          fontWeight: '700',
                          color: isEq
                            ? '#003824'
                            : isAc
                              ? '#FB7185'
                              : isOp
                                ? palette.fgSky
                                : palette.textPrimary,
                        }}
                      >
                        {key === '-' ? '−' : key}
                      </Text>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}
        </View>

        <View style={styles.row}>
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => {
              if (expr.trim() === '') {
                onChange('');
              } else if (liveCalcResult !== null && Number.isFinite(liveCalcResult)) {
                const clean = Math.abs(liveCalcResult);
                onChange(clean === 0 ? '' : String(Math.round(clean * 100) / 100));
              }
              setMode('numpad');
            }}
            style={[
              styles.key,
              {
                flex: 1,
                height: 40,
                backgroundColor: palette.bgHover,
                borderColor: palette.borderSubtle,
              },
            ]}
          >
            <Text style={{ color: palette.textSecondary, fontSize: 12, fontWeight: '600' }}>
              Back to Keypad
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={commitCalcAndDone}
            style={[
              styles.key,
              styles.rowCenter,
              {
                flex: 1,
                height: 40,
                backgroundColor: '#10B981',
                borderColor: 'transparent',
              },
            ]}
          >
            <Check size={15} color="#003824" strokeWidth={2.5} />
            <Text style={{ color: '#003824', fontSize: 13, fontWeight: '700' }}>Done</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.container,
        styles.numpadOuter,
        {
          backgroundColor: palette.bgHeader,
          borderColor: palette.borderSubtle,
        },
      ]}
    >
      {/* Left 3x4 Numeric Grid */}
      <View style={styles.leftGrid}>
        {[
          ['1', '2', '3'],
          ['4', '5', '6'],
          ['7', '8', '9'],
          ['.', '0', '00'],
        ].map((row, ri) => (
          <View key={ri} style={styles.row}>
            {row.map((k) => (
              <TouchableOpacity
                key={k}
                activeOpacity={0.7}
                onPress={() => handleNumKey(k)}
                style={[
                  styles.key,
                  {
                    flex: 1,
                    height: keyH,
                    backgroundColor: keyBg,
                    borderColor: palette.borderSubtle,
                  },
                ]}
              >
                <Text
                  style={{
                    color: palette.textPrimary,
                    fontVariant: ['tabular-nums'],
                    fontSize: 18,
                    fontWeight: '700',
                  }}
                >
                  {k}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        ))}
      </View>

      {/* Right Action Column: Backspace, Minus, Done, Calc */}
      <View style={styles.rightCol}>
        <TouchableOpacity
          activeOpacity={0.72}
          onPress={handleNumBackspace}
          style={[
            styles.key,
            {
              height: keyH,
              backgroundColor: palette.bgHover,
              borderColor: palette.borderSubtle,
            },
          ]}
          accessibilityLabel="Backspace"
        >
          <Delete size={19} color={palette.textPrimary} />
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.72}
          onPress={() => openCalc('-')}
          style={[
            styles.key,
            {
              height: keyH,
              backgroundColor: 'rgba(56,189,248,0.2)',
              borderColor: 'rgba(56,189,248,0.3)',
            },
          ]}
          accessibilityLabel="Subtract in calculator"
        >
          <Text style={{ color: palette.fgSky, fontSize: 20, fontWeight: '700' }}>−</Text>
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.82}
          onPress={onDone}
          style={[
            styles.key,
            styles.rowCenter,
            {
              height: keyH,
              backgroundColor: '#10B981',
              borderColor: 'transparent',
            },
          ]}
          accessibilityLabel="Done"
        >
          <Check size={14} color="#003824" strokeWidth={2.75} />
          <Text style={{ color: '#003824', fontSize: 12, fontWeight: '700' }}>Done</Text>
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => openCalc('')}
          style={[
            styles.key,
            styles.rowCenter,
            {
              height: keyH,
              backgroundColor: 'rgba(245,158,11,0.2)',
              borderColor: 'rgba(245,158,11,0.35)',
            },
          ]}
          accessibilityLabel="Open calculator"
        >
          <Calculator size={14} color="#F59E0B" />
          <Text style={{ color: '#F59E0B', fontSize: 12, fontWeight: '700' }}>Calc</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    borderRadius: 16,
    borderWidth: 1,
  },
  numpadOuter: {
    flexDirection: 'row',
    padding: 8,
    gap: 6,
  },
  leftGrid: {
    flex: 3,
    gap: 6,
  },
  rightCol: {
    flex: 1,
    gap: 6,
  },
  row: {
    flexDirection: 'row',
    gap: 6,
  },
  key: {
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowCenter: {
    flexDirection: 'row',
    gap: 4,
  },
  calcDisplay: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'flex-end',
  },
});
