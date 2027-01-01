import React, { useEffect, useState } from 'react';
import {
  Image,
  Linking,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ExternalLink, Play, ShoppingBag, Tag, Trash2 } from 'lucide-react-native';
import type { ThemePalette } from '../lib/constants';
import {
  BOOKMARK_TAGS,
  BOOKMARK_TAG_MAP,
  classifyUrl,
  fetchLinkPreview,
  type BookmarkTagId,
  type LinkMeta,
  type LinkPreview,
} from '../lib/superFeatures';

interface LinkPreviewCardProps {
  url: string;
  noteText?: string;
  palette: ThemePalette;
  isLight: boolean;
  meta?: LinkMeta;
  projectName?: string;
  compact?: boolean;
  onChangeMeta?: (next: LinkMeta) => void;
  onOpenProject?: () => void;
  onDelete?: () => void;
}

export function LinkPreviewCard({
  url,
  noteText,
  palette,
  isLight,
  meta,
  projectName,
  compact = false,
  onChangeMeta,
  onOpenProject,
  onDelete,
}: LinkPreviewCardProps) {
  const initial = classifyUrl(url);
  const [preview, setPreview] = useState<LinkPreview>({
    url,
    domain: initial.domain,
    site: initial.site,
    label: initial.label,
    badgeColor: initial.badgeColor,
    title: '',
    thumbnailUrl: initial.thumbnailUrl,
  });
  const [editingPrice, setEditingPrice] = useState(false);
  const [priceDraft, setPriceDraft] = useState(meta?.price || '');
  const [tagMenuOpen, setTagMenuOpen] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setPriceDraft(meta?.price || '');
  }, [meta?.price]);

  useEffect(() => {
    let active = true;
    setImgFailed(false);
    fetchLinkPreview(url)
      .then((res) => {
        if (active && res) setPreview(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [url]);

  const activeTag = meta?.tag ? BOOKMARK_TAG_MAP[meta.tag] : null;
  const isShopping =
    preview.site === 'amazon' || preview.site === 'flipkart' || preview.site === 'shopping';
  const isVideo = preview.site === 'youtube' || preview.site === 'instagram';

  function commitPrice() {
    setEditingPrice(false);
    const cleaned = priceDraft.trim();
    if (cleaned === (meta?.price || '')) return;
    onChangeMeta?.({ ...meta, price: cleaned || undefined });
  }

  function handleSelectTag(tagId: BookmarkTagId) {
    setTagMenuOpen(false);
    const nextTag = meta?.tag === tagId ? undefined : tagId;
    onChangeMeta?.({ ...meta, tag: nextTag });
  }

  return (
    <View
      style={{
        backgroundColor: isLight ? '#F8FBF8' : '#131A16',
        borderColor: palette.borderSubtle,
        borderWidth: 1,
      }}
      className={`rounded-2xl overflow-hidden ${compact ? 'mt-1.5' : ''}`}
    >
      {/* Thumbnail + clickable preview */}
      <Pressable
        onPress={() => Linking.openURL(url).catch(() => {})}
        style={({ pressed }) => ({ opacity: pressed ? 0.88 : 1 })}
      >
        {preview.thumbnailUrl && !imgFailed ? (
          <View className="relative">
            <Image
              source={{ uri: preview.thumbnailUrl }}
              onError={() => setImgFailed(true)}
              style={{ width: '100%', height: compact ? 132 : 156, backgroundColor: '#0E1511' }}
              resizeMode="cover"
            />
            {isVideo ? (
              <View
                style={{
                  position: 'absolute',
                  top: 0,
                  right: 0,
                  bottom: 0,
                  left: 0,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <View
                  style={{ backgroundColor: 'rgba(0,0,0,0.58)' }}
                  className="w-11 h-11 rounded-full items-center justify-center"
                >
                  <Play size={18} color="#fff" fill="#fff" />
                </View>
              </View>
            ) : null}
            <View
              style={{
                position: 'absolute',
                top: 8,
                left: 8,
                backgroundColor: preview.badgeColor,
              }}
              className="px-2 py-0.5 rounded-full"
            >
              <Text className="text-white text-[10px] font-bold">{preview.label}</Text>
            </View>
          </View>
        ) : (
          <View
            style={{
              backgroundColor: `${preview.badgeColor}18`,
              borderBottomColor: palette.borderSubtle,
              borderBottomWidth: 1,
            }}
            className="flex-row items-center justify-between px-3 py-2.5"
          >
            <View className="flex-row items-center gap-2 flex-1 min-w-0">
              <View
                style={{ backgroundColor: preview.badgeColor }}
                className="w-7 h-7 rounded-lg items-center justify-center shrink-0"
              >
                {isShopping ? (
                  <ShoppingBag size={14} color="#fff" />
                ) : isVideo ? (
                  <Play size={13} color="#fff" fill="#fff" />
                ) : (
                  <ExternalLink size={13} color="#fff" />
                )}
              </View>
              <View className="flex-1 min-w-0">
                <Text style={{ color: palette.textPrimary }} className="text-[12px] font-bold" numberOfLines={1}>
                  {preview.label}
                </Text>
                <Text style={{ color: palette.textMuted }} className="text-[10px]" numberOfLines={1}>
                  {preview.domain || 'Web link'}
                </Text>
              </View>
            </View>
            <ExternalLink size={14} color={palette.textMuted} />
          </View>
        )}

        <View className="px-3 pt-2.5 pb-1.5">
          {preview.title ? (
            <Text
              style={{ color: palette.textPrimary }}
              className="text-[13px] font-semibold leading-4"
              numberOfLines={2}
            >
              {preview.title}
            </Text>
          ) : null}
          <Text
            style={{ color: preview.title ? palette.textMuted : palette.fgEmerald }}
            className="text-[11px] mt-0.5"
            numberOfLines={1}
          >
            {preview.domain || url.replace(/^https?:\/\//i, '')}
          </Text>
        </View>
      </Pressable>

      {noteText ? (
        <View className="px-3 pb-2">
          <Text style={{ color: palette.textPrimary }} className="text-[12px] leading-4">
            {noteText}
          </Text>
        </View>
      ) : null}

      {/* Compact Meta Strip: Tag + Price + Optional Project Jump + Delete */}
      {onChangeMeta || projectName || onDelete ? (
        <View
          style={{ borderTopColor: palette.borderSubtle, borderTopWidth: 1 }}
          className="px-2.5 py-2 gap-1.5"
        >
          <View className="flex-row items-center justify-between gap-2 flex-wrap">
            <View className="flex-row items-center gap-1.5 flex-wrap flex-1 min-w-0">
              {onChangeMeta ? (
                <Pressable
                  onPress={() => setTagMenuOpen((v) => !v)}
                  hitSlop={6}
                  style={{
                    backgroundColor: activeTag ? activeTag.bg : palette.bgHover,
                    borderColor: activeTag ? activeTag.color : palette.borderSubtle,
                    borderWidth: 1,
                  }}
                  className="flex-row items-center gap-1 px-2.5 py-1 rounded-full"
                >
                  <Tag size={10} color={activeTag ? activeTag.color : palette.textMuted} />
                  <Text
                    style={{ color: activeTag ? activeTag.color : palette.textSecondary }}
                    className="text-[10px] font-semibold"
                  >
                    {activeTag ? activeTag.label : 'Tag'}
                  </Text>
                </Pressable>
              ) : null}

              {editingPrice ? (
                <TextInput
                  value={priceDraft}
                  onChangeText={setPriceDraft}
                  onBlur={commitPrice}
                  onSubmitEditing={commitPrice}
                  placeholder="₹999"
                  placeholderTextColor={palette.textMuted}
                  autoFocus
                  returnKeyType="done"
                  style={{
                    backgroundColor: palette.bgInputField,
                    color: palette.textPrimary,
                    borderColor: palette.accent,
                    borderWidth: 1,
                  }}
                  className="px-2 py-0.5 rounded-full text-[10px] font-semibold min-w-[68px]"
                />
              ) : onChangeMeta ? (
                <Pressable
                  onPress={() => setEditingPrice(true)}
                  hitSlop={6}
                  style={{
                    backgroundColor: meta?.price
                      ? isLight
                        ? 'rgba(16,185,129,0.14)'
                        : 'rgba(78,222,163,0.14)'
                      : palette.bgHover,
                    borderColor: meta?.price ? palette.fgEmerald : palette.borderSubtle,
                    borderWidth: 1,
                  }}
                  className="px-2.5 py-1 rounded-full"
                >
                  <Text
                    style={{ color: meta?.price ? palette.fgEmerald : palette.textMuted }}
                    className="text-[10px] font-semibold"
                  >
                    {meta?.price || '+ Price'}
                  </Text>
                </Pressable>
              ) : meta?.price ? (
                <Text style={{ color: palette.fgEmerald }} className="text-[10px] font-bold">
                  {meta.price}
                </Text>
              ) : null}
            </View>

            <View className="flex-row items-center gap-1.5 shrink-0">
              {projectName ? (
                <Pressable onPress={onOpenProject} hitSlop={6} className="px-1.5 py-1 rounded-full">
                  <Text
                    style={{ color: palette.textMuted }}
                    className="text-[10px] font-semibold"
                    numberOfLines={1}
                  >
                    {projectName} ›
                  </Text>
                </Pressable>
              ) : null}
              {onDelete ? (
                <Pressable
                  onPress={onDelete}
                  hitSlop={8}
                  accessibilityLabel="Remove saved item"
                  className="p-1 rounded-full"
                >
                  <Trash2 size={14} color={palette.textMuted} />
                </Pressable>
              ) : null}
            </View>
          </View>

          {tagMenuOpen && onChangeMeta ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View className="flex-row items-center gap-1.5 pt-0.5">
                {BOOKMARK_TAGS.map((t) => {
                  const selected = meta?.tag === t.id;
                  return (
                    <Pressable
                      key={t.id}
                      onPress={() => handleSelectTag(t.id)}
                      style={{
                        backgroundColor: selected ? t.color : t.bg,
                        borderColor: t.color,
                        borderWidth: 1,
                      }}
                      className="px-2.5 py-1 rounded-full"
                    >
                      <Text
                        style={{ color: selected ? '#0E1511' : t.color }}
                        className="text-[10px] font-bold"
                      >
                        {t.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
