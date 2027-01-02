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
  Search,
  Trash2,
  X,
} from 'lucide-react-native';
import type { ThemePalette } from '../lib/constants';
import { isImageAttachment } from '../lib/helpers';
import {
  BOOKMARK_TAGS,
  BOOKMARK_TAG_MAP,
  classifyUrl,
  extractFirstUrl,
  getCachedLinkPreviewSync,
  getHubTabAccent,
  warmLinkPreviewCache,
  type HubAccentResolved,
  type LinkMeta,
} from '../lib/superFeatures';
import type { Message, Project } from '../lib/types';
import { LinkPreviewCard } from './LinkPreviewCard';
import { ThemedConfirmModal } from './ThemedSheet';
import { FloatingActionButton } from './FloatingActionButton';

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
  accent?: HubAccentResolved;
  searchOpen?: boolean;
  onCloseSearch?: () => void;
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
  accent: accentProp,
  searchOpen = false,
  onCloseSearch,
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
  const savesAccent = accentProp || getHubTabAccent('saves', undefined, isLight);
  // null = Folder overview, '__all__' = All Saved items, <folderId> = inside that folder
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>('all');
  const [savesQuery, setSavesQuery] = useState('');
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

  const normalizedQuery = savesQuery.trim().toLowerCase();

  const filtered = useMemo(() => {
    let list = savedItems;
    if (filter === 'notes') list = list.filter((x) => !x.url);
    else if (filter === 'shopping') {
      list = list.filter((x) => x.site === 'amazon' || x.site === 'flipkart' || x.site === 'shopping');
    } else if (filter === 'youtube' || filter === 'instagram') {
      list = list.filter((x) => x.site === filter);
    } else if (filter !== 'all') {
      list = list.filter((x) => x.tag === filter);
    }
    if (normalizedQuery) {
      list = list.filter((x) => {
        const hay = `${x.msg.content || ''} ${x.url || ''} ${x.folderName || ''} ${x.msg.attachment_name || ''} ${x.tag || ''}`.toLowerCase();
        return hay.includes(normalizedQuery);
      });
    }
    return list;
  }, [savedItems, filter, normalizedQuery]);

  const filteredFolders = useMemo(() => {
    if (!normalizedQuery) return folders;
    return folders.filter((f) => {
      if ((f.name || '').toLowerCase().includes(normalizedQuery)) return true;
      const items = folderItemsMap.get(f.id) || [];
      return items.some((m) => String(m.content || '').toLowerCase().includes(normalizedQuery));
    });
  }, [folders, folderItemsMap, normalizedQuery]);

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
      <View style={{ flex: 1, backgroundColor: 'transparent' }} key={`saves-overview-${cacheWarmTick}`}>
        <ScrollView
          onScroll={onScroll}
          scrollEventThrottle={16}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingTop: 12,
            paddingBottom: Math.max(bottomInset, 16) + 84,
            gap: 16,
          }}
        >
          {/* Scoped Saves-only Search bar */}
          {searchOpen || savesQuery ? (
            <View
              style={{
                backgroundColor: palette.bgInputField,
                borderColor: savesAccent.border,
                borderWidth: 1,
                borderRadius: 12,
                paddingHorizontal: 10,
                paddingVertical: 6,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <Search size={14} color={savesAccent.fg} />
              <TextInput
                value={savesQuery}
                onChangeText={setSavesQuery}
                placeholder="Search Saves folders & links…"
                placeholderTextColor={palette.textMuted}
                autoFocus={searchOpen}
                style={{ color: palette.textPrimary, flex: 1, fontSize: 12.5, paddingVertical: 2 }}
              />
              <Pressable
                onPress={() => {
                  setSavesQuery('');
                  onCloseSearch?.();
                }}
                hitSlop={8}
              >
                <X size={14} color={palette.textMuted} />
              </Pressable>
            </View>
          ) : null}

          {/* Header strip */}
          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-1 min-w-0">
              <Text style={{ color: palette.textPrimary }} className="text-base font-bold">
                Saved Folders
              </Text>
            </View>
            <Pressable
              onPress={onAddFolder}
              style={{ backgroundColor: savesAccent.solidBg }}
              className="flex-row items-center gap-1.5 px-3 py-2 rounded-full"
            >
              <FolderPlus size={14} color={savesAccent.onSolid} strokeWidth={2.5} />
              <Text
                style={{ color: savesAccent.onSolid }}
                className="text-xs font-bold"
              >
                Add Folder
              </Text>
            </Pressable>
          </View>

          {/* Saves Numbers-First Hero KPI Strip (matches Spend & Notes!) */}
          <View className="flex-row gap-2">
            <View
              style={{
                flex: 1,
                backgroundColor: savesAccent.soft,
                borderColor: savesAccent.border,
                borderWidth: 1,
              }}
              className="rounded-2xl p-2 items-center"
            >
              <Text style={{ color: savesAccent.fg }} className="text-xs font-semibold uppercase" numberOfLines={1}>
                Folders
              </Text>
              <Text
                style={{ color: savesAccent.fg, fontVariant: ['tabular-nums'] }}
                className="text-2xl font-extrabold mt-0.5"
              >
                {folders.length}
              </Text>
            </View>
            <View
              style={{
                flex: 1,
                backgroundColor: isLight ? 'rgba(14,165,233,0.1)' : 'rgba(14,165,233,0.12)',
                borderColor: 'rgba(14,165,233,0.28)',
                borderWidth: 1,
              }}
              className="rounded-2xl p-2 items-center"
            >
              <Text style={{ color: palette.fgSky }} className="text-xs font-semibold uppercase" numberOfLines={1}>
                Links
              </Text>
              <Text
                style={{ color: palette.fgSky, fontVariant: ['tabular-nums'] }}
                className="text-2xl font-extrabold mt-0.5"
              >
                {allSavedStats.links}
              </Text>
            </View>
            <View
              style={{
                flex: 1,
                backgroundColor: palette.glassBg,
                borderColor: palette.glassBorder,
                borderWidth: 1,
              }}
              className="rounded-2xl p-2 items-center"
            >
              <Text style={{ color: palette.textMuted }} className="text-xs font-semibold uppercase" numberOfLines={1}>
                Notes
              </Text>
              <Text
                style={{ color: palette.textPrimary, fontVariant: ['tabular-nums'] }}
                className="text-2xl font-extrabold mt-0.5"
              >
                {allSavedStats.notes}
              </Text>
            </View>
          </View>

          {/* All Saved Banner */}
          <Pressable
            onPress={() => {
              setFilter('all');
              setActiveFolderId('__all__');
            }}
            style={{
              backgroundColor: palette.glassBg,
              borderColor: palette.glassBorder,
              borderWidth: 1,
            }}
            className="rounded-2xl p-4 flex-row items-center justify-between"
          >
            <View className="flex-row items-center gap-3 flex-1 min-w-0">
              <View
                style={{ backgroundColor: savesAccent.soft }}
                className="w-11 h-11 rounded-2xl items-center justify-center shrink-0"
              >
                <Bookmark size={20} color={savesAccent.fg} />
              </View>
              <View className="flex-1 min-w-0">
                <Text style={{ color: palette.textPrimary }} className="text-base font-bold">
                  All Saved
                </Text>
                <Text style={{ color: palette.textMuted }} className="text-xs" numberOfLines={1}>
                  {allSavedStats.links} {allSavedStats.links === 1 ? 'link' : 'links'} &amp; {allSavedStats.notes} {allSavedStats.notes === 1 ? 'note' : 'notes'} across all folders
                </Text>
              </View>
            </View>
            <View className="flex-row items-center gap-1.5 shrink-0">
              <View
                style={{ backgroundColor: savesAccent.soft }}
                className="px-2.5 py-1 rounded-full"
              >
                <Text
                  style={{ color: savesAccent.fg, fontVariant: ['tabular-nums'] }}
                  className="text-xs font-bold"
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
              {filteredFolders.map((folder) => {
                const items = folderItemsMap.get(folder.id) || [];
                const count = items.length || folder.message_count || folder.total_tasks || 0;
                const linkCount = items.filter((m) => Boolean(extractFirstUrl(m.content || ''))).length;
                const noteCount = Math.max(0, items.length - linkCount);
                const previewItems = items.slice(0, 3);
                const extraCount = Math.max(0, items.length - previewItems.length);
                const accent = folder.color || savesAccent.dot;
                return (
                  <Pressable
                    key={folder.id}
                    onPress={() => {
                      setFilter('all');
                      setActiveFolderId(folder.id);
                    }}
                    onLongPress={() => onEditFolder(folder)}
                    style={{
                      backgroundColor: palette.glassBg,
                      borderColor: `${accent}52`,
                      borderWidth: 1,
                    }}
                    className="rounded-2xl overflow-hidden"
                  >
                    {/* Folder Header */}
                    <View className="p-4 flex-row items-center justify-between gap-2">
                      <View className="flex-row items-center gap-2 flex-1 min-w-0">
                        <View
                          style={{ backgroundColor: `${accent}24` }}
                          className="w-11 h-11 rounded-2xl items-center justify-center shrink-0"
                        >
                          <Text className="text-2xl">{folder.icon || '🔖'}</Text>
                        </View>
                        <View className="flex-1 min-w-0">
                          <Text
                            style={{ color: palette.textPrimary }}
                            className="text-base font-bold"
                            numberOfLines={1}
                          >
                            {folder.name}
                          </Text>
                          <Text
                            style={{ color: palette.textMuted, fontVariant: ['tabular-nums'] }}
                            className="text-xs mt-0.5"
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
                        borderTopColor: palette.glassBorder,
                        borderTopWidth: 1,
                        backgroundColor: palette.glassElevated,
                      }}
                      className="px-4 py-2 gap-2"
                    >
                      {previewItems.length === 0 ? (
                        <Text style={{ color: palette.textMuted }} className="text-xs italic">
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
                                      className="text-xs font-semibold"
                                      numberOfLines={1}
                                    >
                                      {labelText}
                                    </Text>
                                    <View className="flex-row items-center gap-1.5 mt-0.5 flex-wrap">
                                      <Text
                                        style={{ color: info.badgeColor }}
                                        className="text-xs font-bold uppercase"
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
                                            className="text-xs font-bold"
                                          >
                                            {tagObj.label}
                                          </Text>
                                        </View>
                                      ) : null}
                                      {meta?.price ? (
                                        <Text
                                          style={{ color: palette.textSecondary, fontVariant: ['tabular-nums'] }}
                                          className="text-xs font-semibold"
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
                                    className="text-xs font-medium"
                                    numberOfLines={1}
                                  >
                                    {m.content || m.attachment_name || 'Saved photo'}
                                  </Text>
                                  <Text style={{ color: palette.textMuted }} className="text-xs">
                                    {isImg ? 'Saved photo' : m.type === 'file' ? 'Attachment' : 'Note'}
                                  </Text>
                                </View>
                              </View>
                            );
                          })}
                          {extraCount > 0 ? (
                            <Text style={{ color: palette.fgSky }} className="text-xs font-semibold pt-0.5">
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
                          <Text style={{ color: palette.fgSky }} className="text-xs font-bold">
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

        {/* Dynamic Accent Floating Action Button: New Save Folder (Fabric-safe) */}
        <FloatingActionButton
          onPress={onAddFolder}
          accessibilityLabel="New save folder"
          backgroundColor={savesAccent.solidBg}
          iconColor={savesAccent.onSolid}
          bottom={Math.max(bottomInset, 16) + 14}
        />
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
    <View style={{ flex: 1, backgroundColor: 'transparent' }}>
      {/* Folder Sub-Header */}
      <View
        style={{
          backgroundColor: palette.glassHeader,
          borderBottomColor: palette.glassBorder,
          borderBottomWidth: 1,
        }}
        className="px-4 pt-2 pb-2 gap-2"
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
              className="text-base font-bold flex-1"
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
                  backgroundColor: savesAccent.solidBg,
                  opacity: saving || !quickInput.trim() ? 0.72 : 1,
                }}
                className="w-9 h-9 rounded-full items-center justify-center"
              >
                {saving ? (
                  <ActivityIndicator size="small" color={savesAccent.onSolid} />
                ) : (
                  <Plus size={15} color={savesAccent.onSolid} strokeWidth={2.5} />
                )}
              </Pressable>
            </View>
            {saveError ? (
              <Text style={{ color: palette.fgRose }} className="text-xs px-2">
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
                      ? savesAccent.soft
                      : isLight
                        ? '#E3EAE3'
                        : '#242C27',
                    borderColor: active ? savesAccent.border : palette.borderSubtle,
                    borderWidth: 1,
                  }}
                  className="px-3 py-1 rounded-full"
                >
                  <Text
                    style={{ color: active ? savesAccent.fg : palette.textSecondary }}
                    className="text-xs font-semibold"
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
                  backgroundColor: palette.glassBg,
                  borderColor: palette.glassBorder,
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
                        className="text-sm leading-5"
                      >
                        {item.msg.content}
                      </Text>
                    ) : (
                      <Text style={{ color: palette.textMuted }} className="text-xs">
                        {item.msg.attachment_name || 'Saved photo'}
                      </Text>
                    )}
                    {activeFolderId === '__all__' && item.folderName ? (
                      <Pressable
                        onPress={() => onOpenProject(item.msg.project_id, item.msg.id)}
                        hitSlop={6}
                        className="mt-1.5 self-start"
                      >
                        <Text style={{ color: palette.fgSky }} className="text-xs font-semibold">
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
