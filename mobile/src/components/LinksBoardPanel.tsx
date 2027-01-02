import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  Archive,
  ArrowLeft,
  Bookmark,
  ChevronRight,
  ExternalLink,
  FileText,
  FolderPlus,
  Image as ImageIcon,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react-native';
import type { ThemePalette } from '../lib/constants';
import { isImageAttachment } from '../lib/helpers';
import {
  BOOKMARK_TAGS,
  BOOKMARK_TAG_MAP,
  classifyUrl,
  extractFirstUrl,
  getCachedLinkPreviewSync,
  warmLinkPreviewCache,
  type LinkMeta,
} from '../lib/superFeatures';
import type { Message, Project } from '../lib/types';
import { LinkPreviewCard } from './LinkPreviewCard';
import { ThemedConfirmModal } from './ThemedSheet';

function formatShortLinkLabel(rawUrl: string, domain: string): string {
  const cached = getCachedLinkPreviewSync(rawUrl);
  if (cached?.title) return cached.title;
  try {
    const u = new URL(rawUrl);
    const cleanPath = decodeURIComponent(u.pathname || '').replace(/\/+$/, '');
    if (cleanPath && cleanPath.length > 1) {
      const slug = cleanPath.split('/').filter(Boolean).pop() || '';
      if (slug && slug.length >= 4 && !/^[A-Za-z0-9_-]{8,15}$/.test(slug)) {
        return slug.replace(/[-_]+/g, ' ').slice(0, 56);
      }
      return `${domain}${cleanPath.slice(0, 28)}${cleanPath.length > 28 ? '…' : ''}`;
    }
  } catch {
    // ignore
  }
  return domain || rawUrl.replace(/^https?:\/\//i, '').slice(0, 44);
}

function extractNoteWithoutUrl(content: string | undefined, url: string): string {
  if (!content || !url) return '';
  return String(content).replace(url, '').replace(/\s{2,}/g, ' ').trim();
}

interface LinksBoardPanelProps {
  messages: Message[];
  projects: Project[];
  folderProjectIds: string[];
  linkMeta: Record<string, LinkMeta>;
  palette: ThemePalette;
  isLight: boolean;
  bottomInset: number;
  onUpdateLinkMeta: (messageId: string, meta: LinkMeta) => void;
  onAddFolder: () => void;
  onEditFolder: (folder: Project) => void;
  onRestoreFolder?: (folder: Project) => void;
  onQuickSave: (folderId: string, text: string) => Promise<void> | void;
  onDeleteMessage: (messageId: string) => Promise<void> | void;
  onOpenProject: (projectId: string, highlightId?: string) => void;
  onScroll?: (e: any) => void;
}

export function LinksBoardPanel({
  messages,
  projects,
  folderProjectIds,
  linkMeta,
  palette,
  isLight,
  bottomInset,
  onUpdateLinkMeta,
  onAddFolder,
  onEditFolder,
  onRestoreFolder,
  onQuickSave,
  onDeleteMessage,
  onOpenProject,
  onScroll,
}: LinksBoardPanelProps) {
  // null = Folder overview, '__all__' = All Saved items, <folderId> = inside that folder
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>('all');
  const [quickInput, setQuickInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [confirmDeleteMsg, setConfirmDeleteMsg] = useState<Message | null>(null);
  const [showArchivedFolders, setShowArchivedFolders] = useState(false);
  const [cacheWarmTick, setCacheWarmTick] = useState(0);

  useEffect(() => {
    let active = true;
    warmLinkPreviewCache()
      .then(() => {
        if (active) setCacheWarmTick((n) => n + 1);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const folderSet = useMemo(() => new Set(folderProjectIds), [folderProjectIds]);
  const folders = useMemo(
    () => projects.filter((p) => !p.is_archived && folderSet.has(p.id)),
    [projects, folderSet]
  );
  const archivedFolders = useMemo(
    () => projects.filter((p) => p.is_archived && folderSet.has(p.id)),
    [projects, folderSet]
  );
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const activeFolder = useMemo(
    () => (activeFolderId && activeFolderId !== '__all__' ? projectMap.get(activeFolderId) || null : null),
    [activeFolderId, projectMap]
  );

  // Items inside a folder show ALL saved items (links, notes, photos).
  // In "All Saved", show all items in folders + any links saved in regular chats (so nothing is ever lost).
  const savedItems = useMemo(() => {
    const out: {
      msg: Message;
      url: string | null;
      site: string;
      tag?: string;
      folderName?: string;
      inFolder: boolean;
    }[] = [];
    for (const m of messages) {
      if (m.type === 'voice') continue;
      const inFolder = folderSet.has(m.project_id);
      if (activeFolderId && activeFolderId !== '__all__') {
        if (m.project_id !== activeFolderId) continue;
      } else if (activeFolderId === '__all__') {
        if (!inFolder && !extractFirstUrl(m.content || '')) continue;
      } else {
        continue;
      }
      const url = extractFirstUrl(m.content || '');
      const info = url ? classifyUrl(url) : null;
      const proj = projectMap.get(m.project_id);
      out.push({
        msg: m,
        url,
        site: info?.site || 'note',
        tag: linkMeta[m.id]?.tag,
        folderName: proj ? `${proj.icon || '🔖'} ${proj.name}` : undefined,
        inFolder,
      });
    }
    return out.sort((a, b) => String(b.msg.created_at).localeCompare(String(a.msg.created_at)));
  }, [messages, activeFolderId, folderSet, linkMeta, projectMap]);

  const allSavedStats = useMemo(() => {
    let links = 0;
    let notes = 0;
    for (const m of messages) {
      if (m.type === 'voice') continue;
      const url = extractFirstUrl(m.content || '');
      if (folderSet.has(m.project_id) || url) {
        if (url) links += 1;
        else notes += 1;
      }
    }
    return { total: links + notes, links, notes };
  }, [messages, folderSet]);

  const folderItemsMap = useMemo(() => {
    const map = new Map<string, Message[]>();
    for (const f of folders) map.set(f.id, []);
    for (const m of messages) {
      if (m.type === 'voice') continue;
      const bucket = map.get(m.project_id);
      if (bucket) bucket.push(m);
    }
    for (const [fid, arr] of map.entries()) {
      arr.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      map.set(fid, arr);
    }
    return map;
  }, [folders, messages]);

  const filtered = useMemo(() => {
    if (filter === 'all') return savedItems;
    if (filter === 'notes') return savedItems.filter((x) => !x.url);
    if (filter === 'shopping') {
      return savedItems.filter((x) => x.site === 'amazon' || x.site === 'flipkart' || x.site === 'shopping');
    }
    if (filter === 'youtube' || filter === 'instagram') {
      return savedItems.filter((x) => x.site === filter);
    }
    return savedItems.filter((x) => x.tag === filter);
  }, [savedItems, filter]);

  async function handleQuickSaveSubmit() {
    const text = quickInput.trim();
    if (!text || saving) return;
    const targetFolderId = activeFolder?.id || folders[0]?.id;
    if (!targetFolderId) {
      onAddFolder();
      return;
    }
    setSaveError('');
    setSaving(true);
    try {
      await onQuickSave(targetFolderId, text);
      setQuickInput('');
      setFilter('all');
    } catch (err: any) {
      setSaveError(err?.message || 'Could not save item. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  // ---- Folder Overview with Live Content Previews ----
  if (!activeFolderId) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.bgApp }} key={`saves-overview-${cacheWarmTick}`}>
        <ScrollView
          onScroll={onScroll}
          scrollEventThrottle={16}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingTop: 12,
            paddingBottom: Math.max(bottomInset, 16) + 84,
            gap: 12,
          }}
        >
          {/* Header strip */}
          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-1 min-w-0">
              <Text style={{ color: palette.textPrimary }} className="text-[16px] font-bold">
                Saved Folders
              </Text>
              <Text style={{ color: palette.textMuted }} className="text-[11px]" numberOfLines={1}>
                {folders.length} {folders.length === 1 ? 'folder' : 'folders'} · {allSavedStats.links} links · {allSavedStats.notes} notes
              </Text>
            </View>
            <Pressable
              onPress={onAddFolder}
              style={{ backgroundColor: isLight ? '#0284C7' : '#38BDF8' }}
              className="flex-row items-center gap-1.5 px-3 py-2 rounded-full"
            >
              <FolderPlus size={14} color={isLight ? '#fff' : '#082F49'} strokeWidth={2.5} />
              <Text
                style={{ color: isLight ? '#fff' : '#082F49' }}
                className="text-[12px] font-bold"
              >
                Add Folder
              </Text>
            </Pressable>
          </View>

          {/* All Saved Banner */}
          <Pressable
            onPress={() => {
              setFilter('all');
              setActiveFolderId('__all__');
            }}
            style={({ pressed }) => ({
              backgroundColor: pressed ? palette.bgHover : isLight ? '#FFFFFF' : '#1A211D',
              borderColor: palette.borderSubtle,
              borderWidth: 1,
            })}
            className="rounded-2xl p-3.5 flex-row items-center justify-between"
          >
            <View className="flex-row items-center gap-3 flex-1 min-w-0">
              <View
                style={{ backgroundColor: isLight ? 'rgba(2,132,199,0.14)' : 'rgba(56,189,248,0.18)' }}
                className="w-11 h-11 rounded-2xl items-center justify-center shrink-0"
              >
                <Bookmark size={20} color={palette.fgSky} />
              </View>
              <View className="flex-1 min-w-0">
                <Text style={{ color: palette.textPrimary }} className="text-[15px] font-bold">
                  All Saved
                </Text>
                <Text style={{ color: palette.textMuted }} className="text-[11px]" numberOfLines={1}>
                  {allSavedStats.links} links &amp; {allSavedStats.notes} notes across all folders
                </Text>
              </View>
            </View>
            <View className="flex-row items-center gap-1.5 shrink-0">
              <View
                style={{ backgroundColor: isLight ? 'rgba(2,132,199,0.12)' : 'rgba(56,189,248,0.18)' }}
                className="px-2.5 py-1 rounded-full"
              >
                <Text
                  style={{ color: palette.fgSky, fontVariant: ['tabular-nums'] }}
                  className="text-[12px] font-bold"
                >
                  {allSavedStats.total}
                </Text>
              </View>
              <ChevronRight size={16} color={palette.textMuted} />
            </View>
          </Pressable>

          {/* Stacked Folder Cards with Contents Preview */}
          {folders.length === 0 ? (
            <View
              style={{
                borderColor: palette.borderSubtle,
                borderWidth: 1,
                borderStyle: 'dashed',
                backgroundColor: isLight ? '#F8FBF8' : '#161D19',
              }}
              className="items-center justify-center py-14 px-8 rounded-2xl"
            >
              <Text className="text-4xl mb-2">🔖</Text>
              <Text style={{ color: palette.textPrimary }} className="text-base font-bold">
                Create your first folder
              </Text>
              <Text style={{ color: palette.textSecondary }} className="text-xs text-center mt-1">
                Organize shopping links, Instagram reels, YouTube videos &amp; ideas you want to check later.
              </Text>
            </View>
          ) : (
            <View className="gap-3">
              {folders.map((folder) => {
                const items = folderItemsMap.get(folder.id) || [];
                const count = items.length || folder.message_count || folder.total_tasks || 0;
                const linkCount = items.filter((m) => Boolean(extractFirstUrl(m.content || ''))).length;
                const noteCount = Math.max(0, items.length - linkCount);
                const previewItems = items.slice(0, 3);
                const extraCount = Math.max(0, items.length - previewItems.length);
                const accent = folder.color || '#0ea5e9';
                return (
                  <Pressable
                    key={folder.id}
                    onPress={() => {
                      setFilter('all');
                      setActiveFolderId(folder.id);
                    }}
                    onLongPress={() => onEditFolder(folder)}
                    style={({ pressed }) => ({
                      backgroundColor: pressed ? palette.bgHover : isLight ? '#FFFFFF' : '#1A211D',
                      borderColor: `${accent}52`,
                      borderWidth: 1,
                    })}
                    className="rounded-2xl overflow-hidden"
                  >
                    {/* Folder Header */}
                    <View className="px-3.5 py-3 flex-row items-center justify-between gap-2.5">
                      <View className="flex-row items-center gap-3 flex-1 min-w-0">
                        <View
                          style={{ backgroundColor: `${accent}24` }}
                          className="w-11 h-11 rounded-2xl items-center justify-center shrink-0"
                        >
                          <Text className="text-2xl">{folder.icon || '🔖'}</Text>
                        </View>
                        <View className="flex-1 min-w-0">
                          <Text
                            style={{ color: palette.textPrimary }}
                            className="text-[15px] font-bold"
                            numberOfLines={1}
                          >
                            {folder.name}
                          </Text>
                          <Text
                            style={{ color: palette.textMuted, fontVariant: ['tabular-nums'] }}
                            className="text-[11px] mt-0.5"
                            numberOfLines={1}
                          >
                            {count === 0
                              ? 'Empty folder'
                              : `${count} saved${linkCount > 0 ? ` · ${linkCount} ${linkCount === 1 ? 'link' : 'links'}` : ''}${noteCount > 0 ? ` · ${noteCount} ${noteCount === 1 ? 'note' : 'notes'}` : ''}`}
                          </Text>
                        </View>
                      </View>
                      <View className="flex-row items-center gap-0.5 shrink-0">
                        <Pressable
                          onPress={(e) => {
                            e.stopPropagation?.();
                            onEditFolder(folder);
                          }}
                          hitSlop={10}
                          accessibilityLabel="Folder options"
                          className="p-1.5"
                        >
                          <MoreHorizontal size={17} color={palette.textMuted} />
                        </Pressable>
                        <ChevronRight size={16} color={palette.textMuted} />
                      </View>
                    </View>

                    {/* Preview of Items Inside Folder */}
                    <View
                      style={{
                        borderTopColor: palette.borderSubtle,
                        borderTopWidth: 1,
                        backgroundColor: isLight ? '#F4F8F4' : '#141B17',
                      }}
                      className="px-3.5 py-2.5 gap-2"
                    >
                      {previewItems.length === 0 ? (
                        <Text style={{ color: palette.textMuted }} className="text-[11px] italic">
                          Tap to save a link, reel, or note inside
                        </Text>
                      ) : (
                        <>
                          {previewItems.map((m) => {
                            const url = extractFirstUrl(m.content || '');
                            const isImg = isImageAttachment(m.attachment_mime, m.attachment_name);
                            const meta = linkMeta[m.id];
                            const tagObj = meta?.tag ? BOOKMARK_TAG_MAP[meta.tag] : null;
                            if (url) {
                              const info = classifyUrl(url);
                              const cached = getCachedLinkPreviewSync(url);
                              const thumb = cached?.thumbnailUrl || info.thumbnailUrl;
                              const labelText = formatShortLinkLabel(url, info.domain);
                              return (
                                <View key={m.id} className="flex-row items-center gap-2.5">
                                  {thumb ? (
                                    <Image
                                      source={{ uri: thumb }}
                                      style={{ width: 34, height: 34, borderRadius: 8, backgroundColor: '#1f2937' }}
                                      resizeMode="cover"
                                    />
                                  ) : (
                                    <View
                                      style={{ backgroundColor: `${info.badgeColor}24` }}
                                      className="w-[34px] h-[34px] rounded-lg items-center justify-center shrink-0"
                                    >
                                      <ExternalLink size={14} color={info.badgeColor} />
                                    </View>
                                  )}
                                  <View className="flex-1 min-w-0">
                                    <Text
                                      style={{ color: palette.textPrimary }}
                                      className="text-[12px] font-semibold"
                                      numberOfLines={1}
                                    >
                                      {labelText}
                                    </Text>
                                    <View className="flex-row items-center gap-1.5 mt-0.5 flex-wrap">
                                      <Text
                                        style={{ color: info.badgeColor }}
                                        className="text-[10px] font-bold uppercase"
                                      >
                                        {info.label}
                                      </Text>
                                      {tagObj ? (
                                        <View
                                          style={{ backgroundColor: tagObj.bg }}
                                          className="px-1.5 py-0.5 rounded-full"
                                        >
                                          <Text
                                            style={{ color: tagObj.color }}
                                            className="text-[9px] font-bold"
                                          >
                                            {tagObj.label}
                                          </Text>
                                        </View>
                                      ) : null}
                                      {meta?.price ? (
                                        <Text
                                          style={{ color: palette.textSecondary, fontVariant: ['tabular-nums'] }}
                                          className="text-[10px] font-semibold"
                                        >
                                          {meta.price}
                                        </Text>
                                      ) : null}
                                    </View>
                                  </View>
                                </View>
                              );
                            }
                            return (
                              <View key={m.id} className="flex-row items-center gap-2.5">
                                {isImg && m.attachment_url ? (
                                  <Image
                                    source={{ uri: m.attachment_url }}
                                    style={{ width: 34, height: 34, borderRadius: 8, backgroundColor: '#1f2937' }}
                                    resizeMode="cover"
                                  />
                                ) : (
                                  <View
                                    style={{ backgroundColor: palette.bgHover }}
                                    className="w-[34px] h-[34px] rounded-lg items-center justify-center shrink-0"
                                  >
                                    {m.type === 'file' ? (
                                      <ImageIcon size={14} color={palette.textSecondary} />
                                    ) : (
                                      <FileText size={14} color={palette.textSecondary} />
                                    )}
                                  </View>
                                )}
                                <View className="flex-1 min-w-0">
                                  <Text
                                    style={{ color: palette.textPrimary }}
                                    className="text-[12px] font-medium"
                                    numberOfLines={1}
                                  >
                                    {m.content || m.attachment_name || 'Saved photo'}
                                  </Text>
                                  <Text style={{ color: palette.textMuted }} className="text-[10px]">
                                    {isImg ? 'Saved photo' : m.type === 'file' ? 'Attachment' : 'Note'}
                                  </Text>
                                </View>
                              </View>
                            );
                          })}
                          {extraCount > 0 ? (
                            <Text style={{ color: palette.fgSky }} className="text-[11px] font-semibold pt-0.5">
                              +{extraCount} more inside →
                            </Text>
                          ) : null}
                        </>
                      )}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}

          {archivedFolders.length > 0 ? (
            <View className="gap-2 pt-1">
              <Pressable
                onPress={() => setShowArchivedFolders((v) => !v)}
                style={{
                  backgroundColor: isLight ? '#E8F0E9' : '#161D19',
                  borderColor: palette.borderSubtle,
                  borderWidth: 1,
                }}
                className="flex-row items-center justify-between px-3.5 py-2.5 rounded-xl"
              >
                <View className="flex-row items-center gap-2">
                  <Archive size={15} color={palette.textSecondary} />
                  <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold">
                    Archived Folders ({archivedFolders.length})
                  </Text>
                </View>
                <ChevronRight
                  size={15}
                  color={palette.textSecondary}
                  style={{ transform: [{ rotate: showArchivedFolders ? '90deg' : '0deg' }] }}
                />
              </Pressable>
              {showArchivedFolders
                ? archivedFolders.map((folder) => (
                    <View
                      key={folder.id}
                      style={{
                        backgroundColor: isLight ? '#FFFFFF' : '#1A211D',
                        borderColor: palette.borderSubtle,
                        borderWidth: 1,
                      }}
                      className="flex-row items-center justify-between gap-2 px-3 py-2.5 rounded-xl"
                    >
                      <View className="flex-row items-center gap-2 flex-1 min-w-0">
                        <Text className="text-base">{folder.icon || '🔖'}</Text>
                        <Text
                          style={{ color: palette.textPrimary }}
                          className="text-xs font-semibold flex-1"
                          numberOfLines={1}
                        >
                          {folder.name}
                        </Text>
                      </View>
                      {onRestoreFolder ? (
                        <Pressable
                          onPress={() => onRestoreFolder(folder)}
                          style={{ backgroundColor: 'rgba(56,189,248,0.16)' }}
                          className="flex-row items-center gap-1 px-2.5 py-1 rounded-full"
                        >
                          <RotateCcw size={12} color={palette.fgSky} />
                          <Text style={{ color: palette.fgSky }} className="text-[11px] font-bold">
                            Restore
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ))
                : null}
            </View>
          ) : null}
        </ScrollView>

        {/* Sky-Blue Floating Action Button: New Save Folder */}
        <Pressable
          onPress={onAddFolder}
          accessibilityLabel="New save folder"
          style={({ pressed }) => ({
            position: 'absolute',
            right: 18,
            bottom: Math.max(bottomInset, 16) + 14,
            width: 56,
            height: 56,
            borderRadius: 16,
            backgroundColor: '#0284c7',
            alignItems: 'center',
            justifyContent: 'center',
            transform: [{ scale: pressed ? 0.94 : 1 }],
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.3,
            shadowRadius: 8,
            elevation: 7,
            zIndex: 30,
          })}
        >
          <Plus size={26} color="#FFFFFF" strokeWidth={2.5} />
        </Pressable>
      </View>
    );
  }

  // ---- Inside Folder / All Saved Board ----
  const chips = [
    { id: 'all', label: `All (${savedItems.length})` },
    { id: 'youtube', label: 'YouTube' },
    { id: 'instagram', label: 'Reels' },
    { id: 'shopping', label: 'Shopping' },
    { id: 'notes', label: 'Notes' },
    ...BOOKMARK_TAGS.map((t) => ({ id: t.id, label: t.label })),
  ];

  return (
    <View style={{ flex: 1, backgroundColor: palette.bgApp }}>
      {/* Folder Sub-Header */}
      <View
        style={{
          backgroundColor: palette.bgHeader,
          borderBottomColor: palette.borderSubtle,
          borderBottomWidth: 1,
        }}
        className="px-3 pt-2 pb-2 gap-2"
      >
        <View className="flex-row items-center justify-between gap-2">
          <Pressable
            onPress={() => setActiveFolderId(null)}
            className="flex-row items-center gap-2 flex-1 min-w-0 py-0.5"
          >
            <ArrowLeft size={19} color={palette.textPrimary} />
            <Text className="text-base">{activeFolder ? activeFolder.icon || '🔖' : '🗂️'}</Text>
            <Text
              style={{ color: palette.textPrimary }}
              className="text-[15px] font-bold flex-1"
              numberOfLines={1}
            >
              {activeFolder ? activeFolder.name : 'All Saved'}
            </Text>
          </Pressable>
          {activeFolder ? (
            <Pressable
              onPress={() => onEditFolder(activeFolder)}
              hitSlop={8}
              accessibilityLabel="Folder options"
              className="p-1.5"
            >
              <MoreHorizontal size={18} color={palette.textSecondary} />
            </Pressable>
          ) : null}
        </View>

        {/* Quick Save Bar inside folder */}
        {activeFolder ? (
          <View className="gap-1">
            <View
              style={{
                backgroundColor: palette.bgInputField,
                borderColor: palette.borderSubtle,
                borderWidth: 1,
                opacity: saving ? 0.8 : 1,
              }}
              className="flex-row items-center gap-2 px-3 py-1.5 rounded-full"
            >
              <TextInput
                value={quickInput}
                editable={!saving}
                onChangeText={(t) => {
                  setQuickInput(t);
                  if (saveError) setSaveError('');
                }}
                onSubmitEditing={handleQuickSaveSubmit}
                returnKeyType="done"
                placeholder="Save a link, reel, or note for later…"
                placeholderTextColor={palette.textMuted}
                style={{ color: palette.textPrimary, flex: 1, fontSize: 13, paddingVertical: 4 }}
              />
              <Pressable
                onPress={handleQuickSaveSubmit}
                disabled={saving || !quickInput.trim()}
                accessibilityLabel={saving ? 'Saving item' : 'Save item'}
                style={{
                  backgroundColor: isLight ? '#0284C7' : '#38BDF8',
                  opacity: saving || !quickInput.trim() ? 0.72 : 1,
                }}
                className="w-9 h-9 rounded-full items-center justify-center"
              >
                {saving ? (
                  <ActivityIndicator size="small" color={isLight ? '#fff' : '#082F49'} />
                ) : (
                  <Plus size={15} color={isLight ? '#fff' : '#082F49'} strokeWidth={2.5} />
                )}
              </Pressable>
            </View>
            {saveError ? (
              <Text style={{ color: palette.fgRose }} className="text-[11px] px-2">
                {saveError}
              </Text>
            ) : null}
          </View>
        ) : null}

        {/* Filter Pills */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View className="flex-row gap-1.5 py-0.5">
            {chips.map((c) => {
              const active = filter === c.id;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setFilter(c.id)}
                  style={{
                    backgroundColor: active
                      ? isLight
                        ? 'rgba(2,132,199,0.16)'
                        : 'rgba(56,189,248,0.2)'
                      : isLight
                        ? '#E3EAE3'
                        : '#242C27',
                    borderColor: active ? palette.fgSky : palette.borderSubtle,
                    borderWidth: 1,
                  }}
                  className="px-3 py-1 rounded-full"
                >
                  <Text
                    style={{ color: active ? palette.fgSky : palette.textSecondary }}
                    className="text-[11px] font-semibold"
                  >
                    {c.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </View>

      {/* Saved Items Board */}
      <ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: Math.max(bottomInset, 16) + 84,
          gap: 12,
        }}
      >
        {filtered.length === 0 ? (
          <View className="items-center justify-center py-14 px-8">
            <Text className="text-4xl mb-2">{activeFolder?.icon || '🔖'}</Text>
            <Text style={{ color: palette.textPrimary }} className="text-base font-bold">
              {activeFolder ? 'Nothing saved here yet' : 'No saved items match this filter'}
            </Text>
            <Text style={{ color: palette.textSecondary }} className="text-xs text-center mt-1">
              {activeFolder
                ? 'Paste a link above or share from Instagram, YouTube, Amazon, or Chrome directly into Saves.'
                : 'Open a folder to save a new link or note, or try switching the filter above.'}
            </Text>
          </View>
        ) : (
          filtered.map((item) => {
            if (item.url) {
              const noteText = extractNoteWithoutUrl(item.msg.content, item.url);
              return (
                <LinkPreviewCard
                  key={item.msg.id}
                  url={item.url}
                  noteText={noteText}
                  palette={palette}
                  isLight={isLight}
                  meta={linkMeta[item.msg.id]}
                  projectName={activeFolderId === '__all__' ? item.folderName : undefined}
                  onChangeMeta={(next) => onUpdateLinkMeta(item.msg.id, next)}
                  onOpenProject={() => onOpenProject(item.msg.project_id, item.msg.id)}
                  onDelete={() => setConfirmDeleteMsg(item.msg)}
                />
              );
            }

            const isImg = isImageAttachment(item.msg.attachment_mime, item.msg.attachment_name);
            return (
              <View
                key={item.msg.id}
                style={{
                  backgroundColor: isLight ? '#FFFFFF' : '#1A211D',
                  borderColor: palette.borderSubtle,
                  borderWidth: 1,
                }}
                className="rounded-2xl overflow-hidden"
              >
                {isImg && item.msg.attachment_url ? (
                  <Image
                    source={{ uri: item.msg.attachment_url }}
                    style={{ width: '100%', height: 150 }}
                    resizeMode="cover"
                  />
                ) : null}
                <View className="p-3.5 flex-row items-start justify-between gap-2">
                  <View className="flex-1 min-w-0">
                    {item.msg.content ? (
                      <Text
                        style={{ color: palette.textPrimary }}
                        className="text-[13px] leading-5"
                      >
                        {item.msg.content}
                      </Text>
                    ) : (
                      <Text style={{ color: palette.textMuted }} className="text-[12px]">
                        {item.msg.attachment_name || 'Saved photo'}
                      </Text>
                    )}
                    {activeFolderId === '__all__' && item.folderName ? (
                      <Pressable
                        onPress={() => onOpenProject(item.msg.project_id, item.msg.id)}
                        hitSlop={6}
                        className="mt-1.5 self-start"
                      >
                        <Text style={{ color: palette.fgSky }} className="text-[10px] font-semibold">
                          {item.folderName} ›
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                  <Pressable onPress={() => setConfirmDeleteMsg(item.msg)} hitSlop={8} className="p-1">
                    <Trash2 size={14} color={palette.textMuted} />
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      <ThemedConfirmModal
        visible={confirmDeleteMsg !== null}
        palette={palette}
        title="Remove saved item?"
        message="This permanently removes this item from your folder."
        confirmLabel="Remove"
        danger
        onCancel={() => setConfirmDeleteMsg(null)}
        onConfirm={async () => {
          const target = confirmDeleteMsg;
          setConfirmDeleteMsg(null);
          if (!target) return;
          await onDeleteMessage(target.id);
        }}
      />
    </View>
  );
}
