import React, { useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  AlarmClock,
  Archive,
  ChevronDown,
  ChevronRight,
  Clock,
  Cloud,
  EyeOff,
  FolderPlus,
  LayoutGrid,
  Lock,
  Mic,
  MoreHorizontal,
  Pin,
  Plus,
  Search,
  Settings,
  Star,
} from 'lucide-react-native';
import { CategoryModal } from '../src/components/CategoryModal';
import { CloudSyncModal } from '../src/components/CloudSyncModal';
import { GlobalSearchModal } from '../src/components/GlobalSearchModal';
import { ProjectModal } from '../src/components/ProjectModal';
import { SettingsModal } from '../src/components/SettingsModal';
import { StorageAnalyzerModal } from '../src/components/StorageAnalyzerModal';
import { TaskChatLogo } from '../src/components/TaskChatLogo';
import { WallpaperModal } from '../src/components/WallpaperModal';
import { useTaskChat } from '../src/context/TaskChatContext';
import { formatTime } from '../src/lib/constants';
import { computeSmartViewMessages, formatProjectSubtitle } from '../src/lib/helpers';
import type { Category, Project, SmartViewType } from '../src/lib/types';

export default function HomeScreen() {
  const router = useRouter();
  const {
    palette,
    isCloud,
    online,
    syncing,
    pendingOutboxCount,
    authRecord,
    categories,
    projects,
    allMessages,
    hiddenCategoryIds,
    refreshWorkspace,
    lockAppNow,
    updateProject,
    deleteProject,
    clearProjectMessages,
    toast,
  } = useTaskChat();

  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [smartMenuOpen, setSmartMenuOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [catDropdownOpen, setCatDropdownOpen] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [cloudOpen, setCloudOpen] = useState(false);
  const [storageOpen, setStorageOpen] = useState(false);
  const [wallpaperOpen, setWallpaperOpen] = useState(false);
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [projModalOpen, setProjModalOpen] = useState(false);
  const [editingProj, setEditingProj] = useState<Project | null>(null);

  const smartCounts = useMemo(
    () => ({
      pending: computeSmartViewMessages('pending', projects, allMessages).length,
      reminders: computeSmartViewMessages('reminders', projects, allMessages).length,
      starred: computeSmartViewMessages('starred', projects, allMessages).length,
      voice: computeSmartViewMessages('voice', projects, allMessages).length,
    }),
    [projects, allMessages]
  );

  const totalSmart = smartCounts.pending + smartCounts.reminders;

  const activeProjects = useMemo(() => {
    const hiddenSet = new Set(hiddenCategoryIds);
    return projects
      .filter((p) => !p.is_archived)
      .filter((p) => {
        if (selectedCat === 'all') {
          return !p.category_id || !hiddenSet.has(p.category_id);
        }
        if (selectedCat === 'none') return !p.category_id;
        return p.category_id === selectedCat;
      });
  }, [projects, selectedCat, hiddenCategoryIds]);

  const archivedProjects = useMemo(() => projects.filter((p) => p.is_archived), [projects]);

  function openSmart(view: SmartViewType) {
    setSmartMenuOpen(false);
    router.push(`/smart/${view}` as any);
  }

  function showProjectActions(p: Project) {
    Alert.alert(p.name, undefined, [
      {
        text: 'Edit Details',
        onPress: () => {
          setEditingProj(p);
          setProjModalOpen(true);
        },
      },
      {
        text: p.is_pinned ? 'Unpin' : 'Pin to Top',
        onPress: () => updateProject(p.id, { is_pinned: !p.is_pinned }),
      },
      {
        text: p.is_archived ? 'Restore from Archive' : 'Archive Project',
        onPress: () => updateProject(p.id, { is_archived: !p.is_archived }),
      },
      {
        text: 'Clear Chat',
        onPress: () =>
          Alert.alert('Clear chat?', `Delete all tasks in "${p.name}"?`, [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Clear',
              style: 'destructive',
              onPress: async () => {
                await clearProjectMessages(p.id);
                toast('Chat cleared');
              },
            },
          ]),
      },
      {
        text: 'Delete Project',
        style: 'destructive',
        onPress: () =>
          Alert.alert('Delete project?', `Permanently delete "${p.name}"?`, [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Delete',
              style: 'destructive',
              onPress: async () => {
                await deleteProject(p.id);
                toast('Project deleted');
              },
            },
          ]),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  function renderProject({ item: p }: { item: Project }) {
    const total = p.total_tasks || 0;
    const done = p.done_count || 0;
    const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
    const pending = p.pending_count || 0;
    const due = p.due_count || 0;
    const subtitle = formatProjectSubtitle(p);

    return (
      <Pressable
        onPress={() => router.push(`/chat/${p.id}` as any)}
        onLongPress={() => showProjectActions(p)}
        style={{
          backgroundColor: palette.bgSidebar,
          borderColor: palette.borderSubtle,
          borderLeftColor: p.color || palette.accent,
          borderWidth: 1,
          borderLeftWidth: 3.5,
        }}
        className="mx-3 mb-2 rounded-2xl p-3 flex-row items-center gap-3"
      >
        <View
          style={{ backgroundColor: `${p.color || '#10b981'}22` }}
          className="w-11 h-11 rounded-full items-center justify-center"
        >
          <Text className="text-xl">{p.icon || '📁'}</Text>
        </View>

        <View className="flex-1 min-w-0">
          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-row items-center gap-1.5 flex-1">
              {p.is_pinned ? <Pin size={12} color={palette.accent} /> : null}
              <Text
                style={{ color: palette.textPrimary }}
                className="text-[15px] font-bold flex-shrink"
                numberOfLines={1}
              >
                {p.name}
              </Text>
            </View>
            <Text style={{ color: palette.textMuted }} className="text-[10px]">
              {p.last_message?.created_at ? formatTime(p.last_message.created_at) : ''}
            </Text>
          </View>

          <View className="flex-row items-center justify-between gap-2 mt-0.5">
            <Text
              style={{ color: palette.textSecondary }}
              className="text-xs flex-1"
              numberOfLines={1}
            >
              {subtitle}
            </Text>
            {pending > 0 ? (
              <View
                style={{ backgroundColor: due > 0 ? '#f59e0b' : palette.accent }}
                className="min-w-[20px] h-5 px-1.5 rounded-full items-center justify-center"
              >
                <Text className="text-white text-[10px] font-bold">{pending}</Text>
              </View>
            ) : null}
          </View>

          {total > 0 ? (
            <View className="flex-row items-center gap-2 mt-2">
              <View
                style={{ backgroundColor: palette.bgActive }}
                className="flex-1 h-1.5 rounded-full overflow-hidden"
              >
                <View
                  style={{
                    width: `${pct}%`,
                    height: '100%',
                    backgroundColor: p.color || palette.accent,
                    borderRadius: 99,
                  }}
                />
              </View>
              <Text style={{ color: palette.textMuted }} className="text-[10px] font-semibold">
                {done}/{total}
              </Text>
            </View>
          ) : null}
        </View>

        <Pressable
          onPress={(e) => {
            e.stopPropagation?.();
            showProjectActions(p);
          }}
          hitSlop={10}
          className="p-1"
        >
          <MoreHorizontal size={18} color={palette.textSecondary} />
        </Pressable>
      </Pressable>
    );
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: palette.bgHeader }}>
      {/* Top App Header */}
      <View
        style={{
          backgroundColor: palette.bgHeader,
          borderBottomColor: palette.borderSubtle,
          borderBottomWidth: 1,
        }}
        className="px-3.5 py-2.5 flex-row items-center justify-between gap-2"
      >
        <View className="flex-row items-center gap-2.5 flex-shrink">
          <TaskChatLogo size={34} />
          <View className="flex-shrink">
            <Text style={{ color: palette.textPrimary }} className="text-base font-bold leading-5">
              TaskChat
            </Text>
            <Text style={{ color: palette.textSecondary }} className="text-[10px]" numberOfLines={1}>
              {pendingOutboxCount > 0 ? `${pendingOutboxCount} queued offline` : 'Personal Tasks'}
            </Text>
          </View>
        </View>

        <View className="flex-row items-center gap-1.5">
          <Pressable
            onPress={() => setCloudOpen(true)}
            style={{
              backgroundColor: isCloud
                ? online
                  ? 'rgba(16,185,129,0.16)'
                  : 'rgba(245,158,11,0.16)'
                : 'rgba(14,165,233,0.14)',
              borderColor: isCloud
                ? online
                  ? 'rgba(16,185,129,0.4)'
                  : 'rgba(245,158,11,0.4)'
                : 'rgba(14,165,233,0.35)',
              borderWidth: 1,
            }}
            className="flex-row items-center gap-1 px-2.5 py-1.5 rounded-full"
          >
            <Cloud size={12} color={isCloud ? (online ? '#10b981' : '#f59e0b') : '#0ea5e9'} />
            <Text
              style={{
                color: isCloud ? (online ? palette.fgEmerald : palette.fgAmber) : palette.fgSky,
              }}
              className="text-[11px] font-bold"
            >
              {isCloud ? (online ? 'Cloud' : 'Offline') : 'Local'}
            </Text>
          </Pressable>

          <Pressable onPress={() => setSearchOpen(true)} className="p-2" hitSlop={6}>
            <Search size={19} color={palette.textSecondary} />
          </Pressable>
          <Pressable onPress={() => setSettingsOpen(true)} className="p-2" hitSlop={6}>
            <Settings size={19} color={palette.textSecondary} />
          </Pressable>
          {authRecord?.password_hash ? (
            <Pressable onPress={lockAppNow} className="p-2" hitSlop={6}>
              <Lock size={18} color={palette.textSecondary} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Main Content Surface */}
      <View style={{ flex: 1, backgroundColor: palette.bgApp }}>
        {/* Compact 3-button row: Category / + Project / Smart Views */}
        <View className="flex-row items-center gap-2 px-3 pt-2.5 pb-2">
          <Pressable
            onPress={() => {
              setEditingCat(null);
              setCatModalOpen(true);
            }}
            style={{
              backgroundColor: palette.bgHeader,
              borderColor: palette.borderSubtle,
              borderWidth: 1,
            }}
            className="flex-1 flex-row items-center justify-center gap-1 py-2.5 rounded-xl"
          >
            <FolderPlus size={14} color={palette.textPrimary} />
            <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">
              Category
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              setEditingProj(null);
              setProjModalOpen(true);
            }}
            style={{ backgroundColor: palette.accent }}
            className="flex-1 flex-row items-center justify-center gap-1 py-2.5 rounded-xl"
          >
            <Plus size={15} color="#fff" />
            <Text className="text-white text-xs font-bold">Project</Text>
          </Pressable>

          <Pressable
            onPress={() => setSmartMenuOpen((v) => !v)}
            style={{
              backgroundColor: smartMenuOpen ? 'rgba(16,185,129,0.18)' : palette.bgHeader,
              borderColor: smartMenuOpen ? palette.accent : palette.borderSubtle,
              borderWidth: 1,
            }}
            className="flex-1 flex-row items-center justify-center gap-1 py-2.5 rounded-xl"
          >
            <LayoutGrid size={14} color={smartMenuOpen ? palette.accent : palette.textPrimary} />
            <Text
              style={{ color: smartMenuOpen ? palette.accent : palette.textPrimary }}
              className="text-xs font-bold"
            >
              Smart
            </Text>
            {totalSmart > 0 ? (
              <View className="bg-amber-500 px-1.5 rounded-full">
                <Text className="text-[9px] text-white font-bold">{totalSmart}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>

        {/* Smart Views 2x2 Dropdown */}
        {smartMenuOpen ? (
          <View
            style={{
              backgroundColor: palette.bgModal,
              borderColor: palette.borderSubtle,
              borderWidth: 1,
            }}
            className="mx-3 mb-2 p-2.5 rounded-2xl flex-row flex-wrap gap-2"
          >
            {(
              [
                { id: 'pending', label: 'Pending', count: smartCounts.pending, color: '#f59e0b', Icon: Clock },
                { id: 'reminders', label: 'Reminders', count: smartCounts.reminders, color: '#10b981', Icon: AlarmClock },
                { id: 'starred', label: 'Starred', count: smartCounts.starred, color: '#eab308', Icon: Star },
                { id: 'voice', label: 'Voice Notes', count: smartCounts.voice, color: '#0ea5e9', Icon: Mic },
              ] as const
            ).map(({ id, label, count, color, Icon }) => (
              <Pressable
                key={id}
                onPress={() => openSmart(id)}
                style={{
                  width: '48.4%',
                  backgroundColor: palette.bgHeader,
                  borderColor: palette.borderSubtle,
                  borderWidth: 1,
                }}
                className="flex-row items-center justify-between px-3 py-2.5 rounded-xl"
              >
                <View className="flex-row items-center gap-2">
                  <Icon size={15} color={color} />
                  <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">
                    {label}
                  </Text>
                </View>
                <Text style={{ color: palette.textSecondary }} className="text-xs font-bold">
                  {count}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {/* Category Pills + Manager Toggle */}
        <View className="flex-row items-center px-3 pb-2 gap-1.5">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-1">
            <View className="flex-row gap-1.5">
              <Pressable
                onPress={() => setSelectedCat('all')}
                style={{
                  backgroundColor: selectedCat === 'all' ? 'rgba(16,185,129,0.2)' : palette.bgHeader,
                  borderColor: selectedCat === 'all' ? palette.accent : palette.borderSubtle,
                  borderWidth: 1,
                }}
                className="px-3 py-1.5 rounded-full"
              >
                <Text
                  style={{ color: selectedCat === 'all' ? palette.fgEmerald : palette.textPrimary }}
                  className="text-xs font-bold"
                >
                  All
                </Text>
              </Pressable>
              {categories.map((c) => {
                const active = selectedCat === c.id;
                const isHiddenInAll = hiddenCategoryIds.includes(c.id);
                const count = projects.filter((p) => !p.is_archived && p.category_id === c.id).length;
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => setSelectedCat(c.id)}
                    onLongPress={() => {
                      setEditingCat(c);
                      setCatModalOpen(true);
                    }}
                    style={{
                      backgroundColor: active ? `${c.color}28` : palette.bgHeader,
                      borderColor: active ? c.color : palette.borderSubtle,
                      borderWidth: 1,
                    }}
                    className="flex-row items-center gap-1.5 px-3 py-1.5 rounded-full"
                  >
                    <Text className="text-xs">{c.icon || '📂'}</Text>
                    <Text
                      style={{ color: active ? palette.textPrimary : palette.textSecondary }}
                      className="text-xs font-semibold"
                    >
                      {c.name}
                    </Text>
                    {isHiddenInAll ? <EyeOff size={11} color={palette.fgAmber} /> : null}
                    <Text style={{ color: palette.textMuted }} className="text-[10px] font-bold">
                      {count}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>

          <Pressable
            onPress={() => setCatDropdownOpen((v) => !v)}
            style={{
              backgroundColor: palette.bgHeader,
              borderColor: palette.borderSubtle,
              borderWidth: 1,
            }}
            className="w-8 h-8 rounded-full items-center justify-center"
          >
            <ChevronDown size={15} color={palette.textSecondary} />
          </Pressable>
        </View>

        {catDropdownOpen ? (
          <View
            style={{
              backgroundColor: palette.bgModal,
              borderColor: palette.borderSubtle,
              borderWidth: 1,
            }}
            className="mx-3 mb-2 p-2.5 rounded-2xl gap-1"
          >
            <Text style={{ color: palette.textMuted }} className="text-[10px] font-bold uppercase px-2 mb-1">
              Manage Categories (tap to edit)
            </Text>
            {categories.map((c) => {
              const hidden = hiddenCategoryIds.includes(c.id);
              return (
                <Pressable
                  key={c.id}
                  onPress={() => {
                    setCatDropdownOpen(false);
                    setEditingCat(c);
                    setCatModalOpen(true);
                  }}
                  className="flex-row items-center justify-between px-2.5 py-2 rounded-xl"
                >
                  <View className="flex-row items-center gap-2">
                    <Text>{c.icon || '📂'}</Text>
                    <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                      {c.name}
                    </Text>
                  </View>
                  <View className="flex-row items-center gap-1.5">
                    {hidden ? (
                      <Text style={{ color: palette.fgAmber }} className="text-[10px] font-semibold">
                        Hidden from All
                      </Text>
                    ) : null}
                    <ChevronRight size={14} color={palette.textMuted} />
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {/* Project List */}
        <FlatList
          data={activeProjects}
          keyExtractor={(item) => item.id}
          renderItem={renderProject}
          contentContainerStyle={{ paddingBottom: 40, paddingTop: 4 }}
          refreshControl={
            <RefreshControl
              refreshing={syncing}
              onRefresh={() => refreshWorkspace()}
              tintColor={palette.accent}
            />
          }
          ListEmptyComponent={
            <View className="items-center justify-center py-16 px-8">
              <Text className="text-4xl mb-2">💬</Text>
              <Text style={{ color: palette.textPrimary }} className="text-base font-bold">
                No projects here yet
              </Text>
              <Text style={{ color: palette.textSecondary }} className="text-xs text-center mt-1">
                Tap &quot;+ Project&quot; above to create your first task chat thread.
              </Text>
            </View>
          }
          ListFooterComponent={
            archivedProjects.length > 0 ? (
              <View className="mt-3 px-3">
                <Pressable
                  onPress={() => setShowArchived((v) => !v)}
                  style={{
                    backgroundColor: palette.bgHeader,
                    borderColor: palette.borderSubtle,
                    borderWidth: 1,
                  }}
                  className="flex-row items-center justify-between px-3.5 py-2.5 rounded-xl mb-2"
                >
                  <View className="flex-row items-center gap-2">
                    <Archive size={15} color={palette.textSecondary} />
                    <Text style={{ color: palette.textSecondary }} className="text-xs font-bold">
                      Archived ({archivedProjects.length})
                    </Text>
                  </View>
                  <ChevronRight
                    size={15}
                    color={palette.textSecondary}
                    style={{ transform: [{ rotate: showArchived ? '90deg' : '0deg' }] }}
                  />
                </Pressable>
                {showArchived
                  ? archivedProjects.map((p) => (
                      <View key={p.id} className="-mx-3 opacity-80">
                        {renderProject({ item: p })}
                      </View>
                    ))
                  : null}
              </View>
            ) : null
          }
        />
      </View>

      {/* Modals */}
      <GlobalSearchModal
        visible={searchOpen}
        onClose={() => setSearchOpen(false)}
        onOpenProject={(projectId) => router.push(`/chat/${projectId}` as any)}
      />
      <SettingsModal
        visible={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onOpenCloud={() => setCloudOpen(true)}
        onOpenStorage={() => setStorageOpen(true)}
        onOpenWallpaper={() => setWallpaperOpen(true)}
      />
      <CloudSyncModal visible={cloudOpen} onClose={() => setCloudOpen(false)} />
      <StorageAnalyzerModal visible={storageOpen} onClose={() => setStorageOpen(false)} />
      <WallpaperModal visible={wallpaperOpen} onClose={() => setWallpaperOpen(false)} />
      <CategoryModal
        visible={catModalOpen}
        editingCategory={editingCat}
        onClose={() => setCatModalOpen(false)}
      />
      <ProjectModal
        visible={projModalOpen}
        editingProject={editingProj}
        defaultCategoryId={selectedCat}
        onClose={() => {
          setProjModalOpen(false);
          setEditingProj(null);
        }}
      />
    </SafeAreaView>
  );
}
