import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { CheckSquare, ChevronRight, FileText, HardDrive, Mic, RefreshCw, Square, Trash2, X } from 'lucide-react-native';
import { useTaskChat } from '../context/TaskChatContext';
import { formatBytes } from '../lib/helpers';
import type { StorageReport } from '../lib/types';
import { ThemedBottomSheet, ThemedConfirmModal } from './ThemedSheet';

const FREE_QUOTA_BYTES = 1024 * 1024 * 1024; // 1 GB reference bar

interface StorageAnalyzerModalProps {
  visible: boolean;
  onClose: () => void;
}

export function StorageAnalyzerModal({ visible, onClose }: StorageAnalyzerModalProps) {
  const { palette, getStorageReport, deleteMessagesBulk, toast } = useTaskChat();
  const [report, setReport] = useState<StorageReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<'projects' | 'categories' | 'items'>('projects');
  const [itemFilter, setItemFilter] = useState<'all' | 'voice' | 'file' | 'done'>('all');
  const [projectDrillId, setProjectDrillId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<{ ids: string[]; label: string } | null>(null);

  async function scan() {
    setLoading(true);
    try {
      const r = await getStorageReport();
      setReport(r);
      setSelectedIds([]);
    } catch (err: any) {
      toast(String(err?.message || 'Storage scan failed'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (visible) {
      scan();
    } else {
      setProjectDrillId(null);
      setSelectedIds([]);
      setItemFilter('all');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const filteredItems = useMemo(() => {
    if (!report) return [];
    return report.items.filter((it) => {
      if (projectDrillId && it.projectId !== projectDrillId) return false;
      if (itemFilter === 'voice') return it.type === 'voice';
      if (itemFilter === 'file') return it.type !== 'voice';
      if (itemFilter === 'done') return it.status === 'done';
      return true;
    });
  }, [report, projectDrillId, itemFilter]);

  const doneMediaIds = useMemo(
    () => (report ? report.items.filter((it) => it.status === 'done').map((it) => it.messageId) : []),
    [report]
  );

  function toggleSelect(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function handleDeleteIds(ids: string[], label: string) {
    if (!ids.length) return;
    setConfirmDelete({ ids, label });
  }

  const quotaPct = report ? Math.min(100, (report.totalBytes / FREE_QUOTA_BYTES) * 100) : 0;
  const voicePct =
    report && report.totalBytes > 0 ? Math.round((report.voiceBytes / report.totalBytes) * 100) : 0;

  return (
    <>
      <ThemedBottomSheet
        visible={visible}
        palette={palette}
        onClose={onClose}
        title="Storage Analyzer"
        maxHeightClass="max-h-[90%]"
        headerRight={
          <View className="flex-row items-center gap-2">
            <Pressable onPress={scan} hitSlop={8}>
              <RefreshCw size={17} color={palette.textSecondary} />
            </Pressable>
            <Pressable onPress={onClose} hitSlop={8}>
              <X size={20} color={palette.textSecondary} />
            </Pressable>
          </View>
        }
      >
        <View className="flex-1 min-h-0 px-4 pt-3 pb-2">
          {loading ? (
            <View className="py-12 items-center gap-2">
              <ActivityIndicator color={palette.accent} />
              <Text style={{ color: palette.textSecondary }} className="text-xs">
                Scanning voice notes &amp; attachments…
              </Text>
            </View>
          ) : report ? (
            <>
              {/* Stacked Voice/Files Bar + 1 GB Quota % */}
              <View
                style={{
                  backgroundColor: palette.bgHeader,
                  borderColor: palette.borderSubtle,
                  borderWidth: 1,
                }}
                className="p-3 rounded-2xl mb-3 gap-2"
              >
                <View className="flex-row items-end justify-between">
                  <View>
                    <Text style={{ color: palette.textMuted }} className="text-[10px] font-bold uppercase">
                      Total Used
                    </Text>
                    <Text style={{ color: palette.textPrimary, fontVariant: ['tabular-nums'] }} className="text-lg font-bold">
                      {formatBytes(report.totalBytes)}
                    </Text>
                  </View>
                  <Text style={{ color: palette.textSecondary, fontVariant: ['tabular-nums'] }} className="text-[11px] font-semibold">
                    {quotaPct < 0.1 && report.totalBytes > 0 ? '<0.1%' : `${quotaPct.toFixed(1)}%`} of 1 GB
                  </Text>
                </View>

                <View
                  style={{ backgroundColor: palette.bgActive }}
                  className="h-2 rounded-full overflow-hidden flex-row"
                >
                  <View style={{ width: `${voicePct}%`, backgroundColor: '#10b981' }} />
                  <View style={{ width: `${Math.max(0, report.totalBytes > 0 ? 100 - voicePct : 0)}%`, backgroundColor: '#0ea5e9' }} />
                </View>

                <View className="flex-row items-center justify-between">
                  <Text style={{ color: palette.fgEmerald, fontVariant: ['tabular-nums'] }} className="text-[11px] font-semibold">
                    ● Voice ({report.voiceCount}): {formatBytes(report.voiceBytes)}
                  </Text>
                  <Text style={{ color: palette.fgSky, fontVariant: ['tabular-nums'] }} className="text-[11px] font-semibold">
                    ● Files ({report.fileCount}): {formatBytes(report.fileBytes)}
                  </Text>
                </View>

                {doneMediaIds.length > 0 ? (
                  <Pressable
                    onPress={() => {
                      setProjectDrillId(null);
                      setItemFilter('done');
                      setTab('items');
                    }}
                    className="mt-1 py-2 px-3 rounded-xl bg-amber-500/15 flex-row items-center justify-between"
                  >
                    <Text style={{ color: palette.fgAmber }} className="text-[11px] font-bold">
                      Review Done Tasks Media ({doneMediaIds.length})
                    </Text>
                    <ChevronRight size={14} color={palette.fgAmber} />
                  </Pressable>
                ) : null}
              </View>

              {/* Tabs */}
              <View className="flex-row gap-1.5 mb-3">
                {(['projects', 'categories', 'items'] as const).map((t) => (
                  <Pressable
                    key={t}
                    onPress={() => {
                      setTab(t);
                      if (t !== 'items') setProjectDrillId(null);
                    }}
                    style={{
                      backgroundColor: tab === t ? 'rgba(16,185,129,0.2)' : palette.bgActive,
                      borderColor: tab === t ? palette.accent : 'transparent',
                      borderWidth: 1,
                    }}
                    className="flex-1 py-2 rounded-xl items-center"
                  >
                    <Text style={{ color: palette.textPrimary }} className="text-xs font-bold capitalize">
                      {t}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {tab === 'projects' ? (
                <ScrollView className="flex-1">
                  <View className="pb-6 gap-2">
                    {report.byProject.map((p) => {
                      const pct =
                        report.totalBytes > 0 ? Math.max(2, Math.round((p.totalBytes / report.totalBytes) * 100)) : 0;
                      const projDoneIds = report.items
                        .filter((it) => it.projectId === p.id && it.status === 'done')
                        .map((it) => it.messageId);
                      return (
                        <Pressable
                          key={p.id}
                          onPress={() => {
                            setProjectDrillId(p.id);
                            setItemFilter('all');
                            setTab('items');
                          }}
                          style={{
                            backgroundColor: palette.bgHeader,
                            borderColor: palette.borderSubtle,
                            borderWidth: 1,
                          }}
                          className="p-3 rounded-xl gap-2"
                        >
                          <View className="flex-row items-center justify-between gap-2">
                            <View className="flex-row items-center gap-2.5 flex-1 min-w-0">
                              <Text className="text-lg">{p.icon}</Text>
                              <View className="flex-1 min-w-0">
                                <Text style={{ color: palette.textPrimary }} className="text-sm font-bold" numberOfLines={1}>
                                  {p.name}
                                </Text>
                                <Text style={{ color: palette.textSecondary, fontVariant: ['tabular-nums'] }} className="text-[11px]">
                                  {formatBytes(p.totalBytes)} · {p.itemCount} item(s)
                                </Text>
                              </View>
                            </View>
                            {projDoneIds.length > 0 ? (
                              <Pressable
                                onPress={(e) => {
                                  e.stopPropagation?.();
                                  handleDeleteIds(projDoneIds, `${p.name} (Done)`);
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-500/20"
                              >
                                <Text style={{ color: palette.fgRose }} className="text-[10px] font-bold">
                                  Clean Done ({projDoneIds.length})
                                </Text>
                              </Pressable>
                            ) : (
                              <ChevronRight size={15} color={palette.textMuted} />
                            )}
                          </View>
                          <View style={{ backgroundColor: palette.bgActive }} className="h-1.5 rounded-full overflow-hidden">
                            <View style={{ width: `${pct}%`, height: '100%', backgroundColor: '#10b981' }} />
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                </ScrollView>
              ) : null}

              {tab === 'categories' ? (
                <ScrollView className="flex-1">
                  <View className="pb-6 gap-2">
                    {report.byCategory.map((c) => {
                      const pct =
                        report.totalBytes > 0 ? Math.max(2, Math.round((c.totalBytes / report.totalBytes) * 100)) : 0;
                      return (
                        <View
                          key={c.id}
                          style={{
                            backgroundColor: palette.bgHeader,
                            borderColor: palette.borderSubtle,
                            borderWidth: 1,
                          }}
                          className="p-3 rounded-xl gap-2"
                        >
                          <View className="flex-row items-center justify-between">
                            <View className="flex-row items-center gap-2.5">
                              <Text className="text-lg">{c.icon}</Text>
                              <View>
                                <Text style={{ color: palette.textPrimary }} className="text-sm font-bold">
                                  {c.name}
                                </Text>
                                <Text style={{ color: palette.textSecondary }} className="text-[11px]">
                                  {c.projectCount} projects · {c.itemCount} media items
                                </Text>
                              </View>
                            </View>
                            <Text style={{ color: palette.textPrimary, fontVariant: ['tabular-nums'] }} className="text-xs font-bold">
                              {formatBytes(c.totalBytes)}
                            </Text>
                          </View>
                          <View style={{ backgroundColor: palette.bgActive }} className="h-1.5 rounded-full overflow-hidden">
                            <View style={{ width: `${pct}%`, height: '100%', backgroundColor: '#0ea5e9' }} />
                          </View>
                        </View>
                      );
                    })}
                  </View>
                </ScrollView>
              ) : null}

              {tab === 'items' ? (
                <View className="flex-1 min-h-0">
                  {/* Filter chips + optional drill banner */}
                  <View className="flex-row items-center gap-1.5 mb-2 flex-wrap">
                    {projectDrillId ? (
                      <Pressable
                        onPress={() => setProjectDrillId(null)}
                        style={{ backgroundColor: 'rgba(14,165,233,0.18)' }}
                        className="flex-row items-center gap-1 px-2.5 py-1 rounded-full"
                      >
                        <Text style={{ color: palette.fgSky }} className="text-[11px] font-bold">
                          Filtered project ×
                        </Text>
                      </Pressable>
                    ) : null}
                    {(['all', 'voice', 'file', 'done'] as const).map((f) => (
                      <Pressable
                        key={f}
                        onPress={() => setItemFilter(f)}
                        style={{
                          backgroundColor: itemFilter === f ? 'rgba(16,185,129,0.2)' : palette.bgActive,
                          borderColor: itemFilter === f ? palette.accent : 'transparent',
                          borderWidth: 1,
                        }}
                        className="px-2.5 py-1 rounded-full"
                      >
                        <Text style={{ color: palette.textPrimary }} className="text-[11px] font-semibold capitalize">
                          {f === 'file' ? 'Files' : f}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  {selectedIds.length > 0 ? (
                    <View className="flex-row items-center justify-between px-3 py-2 rounded-xl bg-rose-500/15 mb-2">
                      <Text style={{ color: palette.fgRose, fontVariant: ['tabular-nums'] }} className="text-xs font-bold">
                        {selectedIds.length} selected
                      </Text>
                      <View className="flex-row items-center gap-2">
                        <Pressable onPress={() => setSelectedIds([])}>
                          <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold">
                            Clear
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => handleDeleteIds(selectedIds, `${selectedIds.length} selected item(s)`)}
                          className="px-3 py-1 rounded-lg bg-rose-600"
                        >
                          <Text className="text-white text-xs font-bold">Delete</Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : null}

                  <FlatList
                    data={filteredItems}
                    keyExtractor={(it) => it.messageId}
                    contentContainerStyle={{ gap: 8, paddingBottom: 24 }}
                    ListEmptyComponent={
                      <Text style={{ color: palette.textMuted }} className="text-xs text-center py-8">
                        No voice notes or file attachments match this filter.
                      </Text>
                    }
                    renderItem={({ item: it }) => {
                      const sel = selectedIds.includes(it.messageId);
                      return (
                        <Pressable
                          onPress={() => toggleSelect(it.messageId)}
                          style={{
                            backgroundColor: sel ? 'rgba(244,63,94,0.12)' : palette.bgHeader,
                            borderColor: sel ? palette.fgRose : palette.borderSubtle,
                            borderWidth: 1,
                          }}
                          className="p-3 rounded-xl flex-row items-center gap-2.5"
                        >
                          {sel ? (
                            <CheckSquare size={17} color={palette.fgRose} />
                          ) : (
                            <Square size={17} color={palette.textMuted} />
                          )}
                          {it.type === 'voice' ? (
                            <Mic size={16} color="#10b981" />
                          ) : (
                            <FileText size={16} color="#0ea5e9" />
                          )}
                          <View className="flex-1 min-w-0">
                            <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold" numberOfLines={1}>
                              {it.attachmentName || it.content || 'Voice note'}
                            </Text>
                            <Text style={{ color: palette.textSecondary, fontVariant: ['tabular-nums'] }} className="text-[10px]">
                              {it.projectName} · {formatBytes(it.sizeBytes)}
                              {it.status === 'done' ? ' · Done' : ''}
                            </Text>
                          </View>
                          <Pressable
                            onPress={(e) => {
                              e.stopPropagation?.();
                              handleDeleteIds([it.messageId], it.projectName);
                            }}
                            className="p-2 rounded-lg bg-rose-500/15"
                          >
                            <Trash2 size={14} color={palette.fgRose} />
                          </Pressable>
                        </Pressable>
                      );
                    }}
                  />
                </View>
              ) : null}
            </>
          ) : null}
        </View>
      </ThemedBottomSheet>
      <ThemedConfirmModal
        visible={confirmDelete !== null}
        palette={palette}
        title="Delete media?"
        message={`Remove ${confirmDelete?.ids.length || 0} item(s) from ${confirmDelete?.label || ''}? This also removes those chat items.`}
        confirmLabel="Delete"
        danger
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          const target = confirmDelete;
          setConfirmDelete(null);
          if (!target) return;
          await deleteMessagesBulk(target.ids);
          toast(`Deleted ${target.ids.length} item(s)`);
          scan();
        }}
      />
    </>
  );
}
