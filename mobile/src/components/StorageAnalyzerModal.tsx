import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FileText, HardDrive, Mic, RefreshCw, Trash2, X } from 'lucide-react-native';
import { useTaskChat } from '../context/TaskChatContext';
import { formatBytes } from '../lib/helpers';
import type { StorageReport } from '../lib/types';
import { ThemedConfirmModal } from './ThemedSheet';

interface StorageAnalyzerModalProps {
  visible: boolean;
  onClose: () => void;
}

export function StorageAnalyzerModal({ visible, onClose }: StorageAnalyzerModalProps) {
  const insets = useSafeAreaInsets();
  const { palette, getStorageReport, deleteMessagesBulk, toast } = useTaskChat();
  const [report, setReport] = useState<StorageReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<'projects' | 'categories' | 'items'>('projects');

  async function scan() {
    setLoading(true);
    try {
      const r = await getStorageReport();
      setReport(r);
    } catch (err: any) {
      toast(String(err?.message || 'Storage scan failed'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (visible) scan();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const [confirmDelete, setConfirmDelete] = useState<{ ids: string[]; label: string } | null>(null);

  function handleDeleteIds(ids: string[], label: string) {
    if (!ids.length) return;
    setConfirmDelete({ ids, label });
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 bg-black/60 justify-end">
        <View
          style={{
            backgroundColor: palette.bgModal,
            borderColor: palette.borderSubtle,
            borderTopWidth: 1,
            paddingBottom: Math.max(insets.bottom, 16),
          }}
          className="rounded-t-3xl max-h-[90%]"
        >
          <View className="flex-row items-center justify-between px-4 py-3.5 border-b border-slate-500/20">
            <View className="flex-row items-center gap-2">
              <HardDrive size={18} color={palette.accent} />
              <Text style={{ color: palette.textPrimary }} className="text-base font-bold">
                Storage Analyzer
              </Text>
            </View>
            <View className="flex-row items-center gap-2">
              <Pressable onPress={scan} hitSlop={8}>
                <RefreshCw size={17} color={palette.textSecondary} />
              </Pressable>
              <Pressable onPress={onClose} hitSlop={8}>
                <X size={20} color={palette.textSecondary} />
              </Pressable>
            </View>
          </View>

          <ScrollView className="p-4">
            {loading ? (
              <View className="py-12 items-center gap-2">
                <ActivityIndicator color={palette.accent} />
                <Text style={{ color: palette.textSecondary }} className="text-xs">
                  Scanning voice notes & attachments…
                </Text>
              </View>
            ) : report ? (
              <>
                <View className="flex-row gap-2 mb-4">
                  <View
                    style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
                    className="flex-1 p-3 rounded-xl"
                  >
                    <Text style={{ color: palette.textMuted }} className="text-[10px] font-bold uppercase">
                      Total Used
                    </Text>
                    <Text style={{ color: palette.textPrimary }} className="text-lg font-bold mt-0.5">
                      {formatBytes(report.totalBytes)}
                    </Text>
                  </View>
                  <View
                    style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
                    className="flex-1 p-3 rounded-xl"
                  >
                    <Text style={{ color: palette.fgEmerald }} className="text-[10px] font-bold uppercase">
                      Voice ({report.voiceCount})
                    </Text>
                    <Text style={{ color: palette.textPrimary }} className="text-sm font-bold mt-1">
                      {formatBytes(report.voiceBytes)}
                    </Text>
                  </View>
                  <View
                    style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
                    className="flex-1 p-3 rounded-xl"
                  >
                    <Text style={{ color: palette.fgSky }} className="text-[10px] font-bold uppercase">
                      Files ({report.fileCount})
                    </Text>
                    <Text style={{ color: palette.textPrimary }} className="text-sm font-bold mt-1">
                      {formatBytes(report.fileBytes)}
                    </Text>
                  </View>
                </View>

                <View className="flex-row gap-1.5 mb-3">
                  {(['projects', 'categories', 'items'] as const).map((t) => (
                    <Pressable
                      key={t}
                      onPress={() => setTab(t)}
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

                <View className="pb-8 gap-2">
                  {tab === 'projects'
                    ? report.byProject.map((p) => {
                        const projDoneIds = report.items
                          .filter((it) => it.projectId === p.id && it.status === 'done')
                          .map((it) => it.messageId);
                        return (
                          <View
                            key={p.id}
                            style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
                            className="p-3 rounded-xl flex-row items-center justify-between gap-2"
                          >
                            <View className="flex-row items-center gap-2.5 flex-1">
                              <Text className="text-lg">{p.icon}</Text>
                              <View className="flex-1">
                                <Text style={{ color: palette.textPrimary }} className="text-sm font-bold">
                                  {p.name}
                                </Text>
                                <Text style={{ color: palette.textSecondary }} className="text-[11px]">
                                  {formatBytes(p.totalBytes)} · {p.itemCount} media item(s)
                                </Text>
                              </View>
                            </View>
                            {projDoneIds.length > 0 ? (
                              <Pressable
                                onPress={() => handleDeleteIds(projDoneIds, `${p.name} (Done)`)}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-500/20"
                              >
                                <Text className="text-rose-400 text-[10px] font-bold">
                                  Clean Done ({projDoneIds.length})
                                </Text>
                              </Pressable>
                            ) : null}
                          </View>
                        );
                      })
                    : null}

                  {tab === 'categories'
                    ? report.byCategory.map((c) => (
                        <View
                          key={c.id}
                          style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
                          className="p-3 rounded-xl flex-row items-center justify-between"
                        >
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
                          <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">
                            {formatBytes(c.totalBytes)}
                          </Text>
                        </View>
                      ))
                    : null}

                  {tab === 'items'
                    ? report.items.length === 0
                      ? (
                        <Text style={{ color: palette.textMuted }} className="text-xs text-center py-6">
                          No voice notes or file attachments stored yet.
                        </Text>
                        )
                      : report.items.slice(0, 60).map((it) => (
                          <View
                            key={it.messageId}
                            style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
                            className="p-3 rounded-xl flex-row items-center gap-2.5"
                          >
                            {it.type === 'voice' ? (
                              <Mic size={16} color="#10b981" />
                            ) : (
                              <FileText size={16} color="#0ea5e9" />
                            )}
                            <View className="flex-1">
                              <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold" numberOfLines={1}>
                                {it.attachmentName || it.content || 'Voice note'}
                              </Text>
                              <Text style={{ color: palette.textSecondary }} className="text-[10px]">
                                {it.projectName} · {formatBytes(it.sizeBytes)}
                              </Text>
                            </View>
                            <Pressable
                              onPress={() => handleDeleteIds([it.messageId], it.projectName)}
                              className="p-2 rounded-lg bg-rose-500/15"
                            >
                              <Trash2 size={14} color="#fb7185" />
                            </Pressable>
                          </View>
                        ))
                    : null}
                </View>
              </>
            ) : null}
          </ScrollView>
        </View>
      </View>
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
    </Modal>
  );
}
