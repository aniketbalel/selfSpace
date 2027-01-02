import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import type { ThemePalette } from '../lib/constants';
import { daysInMonth, todayDateKey } from '../lib/superFeatures';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function formatReadableDateChip(dateKey: string): string {
  const m = String(dateKey || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return dateKey || '';
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  const dow = DAY_SHORT[dt.getUTCDay()];
  const yy = String(y).slice(-2);
  return `${String(d).padStart(2, '0')}/${String(mo).padStart(2, '0')}/${yy} (${dow})`;
}

export function formatReadableTimeChip(timeKey: string): string {
  const m = String(timeKey || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return timeKey || '';
  let h = Number(m[1]);
  const min = m[2];
  const ap = h >= 12 ? 'pm' : 'am';
  h = h % 12;
  if (h === 0) h = 12;
  return `${String(h).padStart(2, '0')}:${min} ${ap}`;
}

interface CalendarDatePickerModalProps {
  visible: boolean;
  value: string; // YYYY-MM-DD
  palette: ThemePalette;
  isLight: boolean;
  accentColor?: string;
  onCancel: () => void;
  onConfirm: (nextDateKey: string) => void;
}

export function CalendarDatePickerModal({
  visible,
  value,
  palette,
  isLight,
  accentColor = '#10B981',
  onCancel,
  onConfirm,
}: CalendarDatePickerModalProps) {
  const [selected, setSelected] = useState(value || todayDateKey());
  const [viewYear, setViewYear] = useState(() => Number((value || todayDateKey()).slice(0, 4)) || new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(() => Number((value || todayDateKey()).slice(5, 7)) || new Date().getMonth() + 1);

  useEffect(() => {
    if (!visible) return;
    const safe = /^\d{4}-\d{2}-\d{2}$/.test(value || '') ? value : todayDateKey();
    setSelected(safe);
    setViewYear(Number(safe.slice(0, 4)));
    setViewMonth(Number(safe.slice(5, 7)));
  }, [visible, value]);

  const cells = useMemo(() => {
    const totalDays = daysInMonth(viewYear, viewMonth);
    const firstDow = new Date(Date.UTC(viewYear, viewMonth - 1, 1)).getUTCDay();
    const out: Array<{ key: string; day: number | null; dateKey?: string }> = [];
    for (let i = 0; i < firstDow; i++) {
      out.push({ key: `pad_${i}`, day: null });
    }
    for (let d = 1; d <= totalDays; d++) {
      const dk = `${viewYear}-${String(viewMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      out.push({ key: dk, day: d, dateKey: dk });
    }
    while (out.length % 7 !== 0) {
      out.push({ key: `end_${out.length}`, day: null });
    }
    return out;
  }, [viewYear, viewMonth]);

  const headerParts = useMemo(() => {
    const m = selected.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return { year: String(viewYear), label: selected };
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    const dt = new Date(Date.UTC(y, mo - 1, d));
    return {
      year: String(y),
      label: `${DAY_SHORT[dt.getUTCDay()]}, ${d} ${MONTH_SHORT[mo - 1]}`,
    };
  }, [selected, viewYear]);

  function shiftMonth(delta: number) {
    let m = viewMonth + delta;
    let y = viewYear;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setViewYear(y);
    setViewMonth(m);
  }

  const todayKey = todayDateKey();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <TouchableOpacity activeOpacity={1} onPress={onCancel} style={StyleSheet.absoluteFill} />
        <View
          style={[
            styles.dialog,
            {
              backgroundColor: isLight ? '#FFFFFF' : '#262C29',
              borderColor: palette.borderSubtle,
            },
          ]}
        >
          {/* Material Header */}
          <View style={[styles.calHeader, { backgroundColor: isLight ? accentColor : '#1C221F' }]}>
            <Text style={{ color: isLight ? 'rgba(255,255,255,0.8)' : palette.textMuted, fontSize: 13, fontWeight: '600' }}>
              {headerParts.year}
            </Text>
            <Text style={{ color: isLight ? '#FFFFFF' : palette.textPrimary, fontSize: 28, fontWeight: '700', marginTop: 2 }}>
              {headerParts.label}
            </Text>
          </View>

          {/* Month Switcher */}
          <View style={styles.monthBar}>
            <TouchableOpacity activeOpacity={0.7} onPress={() => shiftMonth(-1)} style={styles.navBtn}>
              <ChevronLeft size={20} color={palette.textPrimary} />
            </TouchableOpacity>
            <Text style={{ color: palette.textPrimary, fontSize: 14, fontWeight: '700' }}>
              {MONTH_NAMES[viewMonth - 1]} {viewYear}
            </Text>
            <TouchableOpacity activeOpacity={0.7} onPress={() => shiftMonth(1)} style={styles.navBtn}>
              <ChevronRight size={20} color={palette.textPrimary} />
            </TouchableOpacity>
          </View>

          {/* Weekday Labels */}
          <View style={styles.weekRow}>
            {WEEKDAYS.map((w, i) => (
              <Text key={`${w}_${i}`} style={[styles.weekLabel, { color: palette.textMuted }]}>
                {w}
              </Text>
            ))}
          </View>

          {/* Days Grid */}
          <View style={styles.grid}>
            {cells.map((cell) => {
              if (!cell.day || !cell.dateKey) {
                return <View key={cell.key} style={styles.dayCell} />;
              }
              const isSelected = cell.dateKey === selected;
              const isToday = cell.dateKey === todayKey;
              return (
                <TouchableOpacity
                  key={cell.key}
                  activeOpacity={0.7}
                  onPress={() => setSelected(cell.dateKey!)}
                  style={styles.dayCell}
                >
                  <View
                    style={[
                      styles.dayBubble,
                      isSelected
                        ? { backgroundColor: accentColor }
                        : isToday
                          ? { borderWidth: 1, borderColor: accentColor }
                          : null,
                    ]}
                  >
                    <Text
                      style={{
                        color: isSelected
                          ? '#003824'
                          : isToday
                            ? accentColor
                            : palette.textPrimary,
                        fontSize: 13,
                        fontWeight: isSelected || isToday ? '700' : '500',
                        fontVariant: ['tabular-nums'],
                      }}
                    >
                      {cell.day}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Footer Actions */}
          <View style={styles.footer}>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => {
                setSelected(todayKey);
                setViewYear(Number(todayKey.slice(0, 4)));
                setViewMonth(Number(todayKey.slice(5, 7)));
              }}
              style={styles.footerBtn}
            >
              <Text style={{ color: palette.textSecondary, fontSize: 12, fontWeight: '700' }}>
                TODAY
              </Text>
            </TouchableOpacity>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <TouchableOpacity activeOpacity={0.7} onPress={onCancel} style={styles.footerBtn}>
                <Text style={{ color: accentColor, fontSize: 13, fontWeight: '700' }}>CANCEL</Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => onConfirm(selected)}
                style={styles.footerBtn}
              >
                <Text style={{ color: accentColor, fontSize: 13, fontWeight: '700' }}>OK</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

interface TimePickerModalProps {
  visible: boolean;
  value: string; // HH:mm (24h)
  palette: ThemePalette;
  isLight: boolean;
  accentColor?: string;
  onCancel: () => void;
  onConfirm: (nextTimeKey: string) => void;
}

export function TimePickerModal({
  visible,
  value,
  palette,
  isLight,
  accentColor = '#10B981',
  onCancel,
  onConfirm,
}: TimePickerModalProps) {
  const [hour12, setHour12] = useState(12);
  const [minute, setMinute] = useState(0);
  const [period, setPeriod] = useState<'AM' | 'PM'>('AM');

  useEffect(() => {
    if (!visible) return;
    const m = String(value || '').match(/^(\d{1,2}):(\d{2})$/);
    if (m) {
      const h24 = Number(m[1]);
      const min = Number(m[2]);
      setPeriod(h24 >= 12 ? 'PM' : 'AM');
      const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
      setHour12(h12);
      setMinute(Math.max(0, Math.min(59, min)));
    }
  }, [visible, value]);

  function commit() {
    let h24 = hour12 % 12;
    if (period === 'PM') h24 += 12;
    onConfirm(`${String(h24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`);
  }

  function applyNow() {
    const now = new Date();
    const h = now.getHours();
    setPeriod(h >= 12 ? 'PM' : 'AM');
    setHour12(h % 12 === 0 ? 12 : h % 12);
    setMinute(now.getMinutes());
  }

  const hours = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const quickMins = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <TouchableOpacity activeOpacity={1} onPress={onCancel} style={StyleSheet.absoluteFill} />
        <View
          style={[
            styles.dialog,
            {
              backgroundColor: isLight ? '#FFFFFF' : '#262C29',
              borderColor: palette.borderSubtle,
            },
          ]}
        >
          {/* Material Digital Time Header */}
          <View style={[styles.timeHeader, { backgroundColor: isLight ? accentColor : '#1C221F' }]}>
            <Text style={{ color: isLight ? '#FFFFFF' : palette.textPrimary, fontSize: 38, fontWeight: '700', fontVariant: ['tabular-nums'] }}>
              {String(hour12).padStart(2, '0')}:{String(minute).padStart(2, '0')}
            </Text>
            <View style={{ gap: 4, marginLeft: 12 }}>
              {(['AM', 'PM'] as const).map((p) => {
                const active = period === p;
                return (
                  <TouchableOpacity
                    key={p}
                    activeOpacity={0.75}
                    onPress={() => setPeriod(p)}
                    style={[
                      styles.ampmBtn,
                      {
                        backgroundColor: active
                          ? isLight
                            ? 'rgba(255,255,255,0.28)'
                            : `${accentColor}30`
                          : 'transparent',
                        borderColor: active ? (isLight ? '#FFFFFF' : accentColor) : 'transparent',
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? (isLight ? '#FFFFFF' : accentColor) : isLight ? 'rgba(255,255,255,0.65)' : palette.textMuted,
                        fontSize: 12,
                        fontWeight: '700',
                      }}
                    >
                      {p}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <ScrollView style={{ maxHeight: 300 }} contentContainerStyle={{ padding: 14, gap: 14 }}>
            {/* Hour Grid */}
            <View style={{ gap: 6 }}>
              <Text style={{ color: palette.textMuted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase' }}>
                Hour
              </Text>
              <View style={styles.chipGrid}>
                {hours.map((h) => {
                  const active = hour12 === h;
                  return (
                    <TouchableOpacity
                      key={h}
                      activeOpacity={0.72}
                      onPress={() => setHour12(h)}
                      style={[
                        styles.numChip,
                        {
                          backgroundColor: active ? accentColor : palette.bgHover,
                          borderColor: active ? accentColor : palette.borderSubtle,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? '#003824' : palette.textPrimary,
                          fontSize: 13,
                          fontWeight: '700',
                          fontVariant: ['tabular-nums'],
                        }}
                      >
                        {h}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Minute Grid + +/-1 fine-tune */}
            <View style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ color: palette.textMuted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase' }}>
                  Minute
                </Text>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <TouchableOpacity
                    activeOpacity={0.72}
                    onPress={() => setMinute((m) => (m + 59) % 60)}
                    style={[styles.stepBtn, { backgroundColor: palette.bgHover, borderColor: palette.borderSubtle }]}
                  >
                    <Text style={{ color: palette.textPrimary, fontSize: 12, fontWeight: '700' }}>−1m</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.72}
                    onPress={() => setMinute((m) => (m + 1) % 60)}
                    style={[styles.stepBtn, { backgroundColor: palette.bgHover, borderColor: palette.borderSubtle }]}
                  >
                    <Text style={{ color: palette.textPrimary, fontSize: 12, fontWeight: '700' }}>+1m</Text>
                  </TouchableOpacity>
                </View>
              </View>
              <View style={styles.chipGrid}>
                {quickMins.map((mn) => {
                  const active = minute === mn;
                  return (
                    <TouchableOpacity
                      key={mn}
                      activeOpacity={0.72}
                      onPress={() => setMinute(mn)}
                      style={[
                        styles.numChip,
                        {
                          backgroundColor: active ? accentColor : palette.bgHover,
                          borderColor: active ? accentColor : palette.borderSubtle,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? '#003824' : palette.textPrimary,
                          fontSize: 13,
                          fontWeight: '700',
                          fontVariant: ['tabular-nums'],
                        }}
                      >
                        {String(mn).padStart(2, '0')}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity activeOpacity={0.7} onPress={applyNow} style={styles.footerBtn}>
              <Text style={{ color: palette.textSecondary, fontSize: 12, fontWeight: '700' }}>NOW</Text>
            </TouchableOpacity>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <TouchableOpacity activeOpacity={0.7} onPress={onCancel} style={styles.footerBtn}>
                <Text style={{ color: accentColor, fontSize: 13, fontWeight: '700' }}>CANCEL</Text>
              </TouchableOpacity>
              <TouchableOpacity activeOpacity={0.75} onPress={commit} style={styles.footerBtn}>
                <Text style={{ color: accentColor, fontSize: 13, fontWeight: '700' }}>OK</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.62)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  dialog: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
  calHeader: {
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 8,
  },
  navBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekRow: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingBottom: 4,
  },
  weekLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  dayCell: {
    width: '14.2857%',
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayBubble: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  footerBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  timeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    paddingHorizontal: 16,
  },
  ampmBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  numChip: {
    width: '22.8%',
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
});
