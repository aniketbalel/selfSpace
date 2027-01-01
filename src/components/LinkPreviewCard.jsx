import { useEffect, useState } from 'react';
import { ExternalLink, Play, ShoppingBag, Tag, Trash2 } from 'lucide-react';
import {
  BOOKMARK_TAGS,
  BOOKMARK_TAG_MAP,
  classifyUrl,
  fetchLinkPreview,
} from '../lib/superFeatures.js';

export default function LinkPreviewCard({
  url,
  noteText = '',
  meta = {},
  projectName,
  compact = false,
  onChangeMeta,
  onOpenProject,
  onDelete,
}) {
  const initial = classifyUrl(url);
  const [preview, setPreview] = useState({
    url,
    domain: initial.domain,
    site: initial.site,
    label: initial.label,
    badgeColor: initial.badgeColor,
    title: '',
    thumbnailUrl: initial.thumbnailUrl || null,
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

  const commitPrice = () => {
    setEditingPrice(false);
    const cleaned = priceDraft.trim();
    if (cleaned === (meta?.price || '')) return;
    onChangeMeta?.({ ...meta, price: cleaned || undefined });
  };

  return (
    <div
      className={`rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-header)]/85 overflow-hidden ${
        compact ? 'mt-1.5 max-w-sm' : ''
      }`}
    >
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="block hover:opacity-95 transition"
      >
        {preview.thumbnailUrl && !imgFailed ? (
          <div className="relative bg-black/40">
            <img
              src={preview.thumbnailUrl}
              alt={preview.title || preview.label}
              onError={() => setImgFailed(true)}
              loading="lazy"
              className={`w-full object-cover ${compact ? 'h-32' : 'h-36'}`}
            />
            {isVideo && (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-10 h-10 rounded-full bg-black/60 flex items-center justify-center">
                  <Play className="w-4 h-4 text-white fill-white ml-0.5" />
                </div>
              </div>
            )}
            <span
              style={{ backgroundColor: preview.badgeColor }}
              className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-bold text-white shadow"
            >
              {preview.label}
            </span>
          </div>
        ) : (
          <div
            style={{ backgroundColor: `${preview.badgeColor}18` }}
            className="px-3 py-2 flex items-center justify-between border-b border-[var(--border-subtle)]"
          >
            <div className="flex items-center gap-2 min-w-0">
              <div
                style={{ backgroundColor: preview.badgeColor }}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-white shrink-0"
              >
                {isShopping ? (
                  <ShoppingBag className="w-3.5 h-3.5" />
                ) : isVideo ? (
                  <Play className="w-3.5 h-3.5 fill-white" />
                ) : (
                  <ExternalLink className="w-3.5 h-3.5" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-[12px] font-bold text-[var(--text-primary)] truncate">
                  {preview.label}
                </div>
                <div className="text-[10px] text-[var(--text-muted)] truncate">
                  {preview.domain || 'Web link'}
                </div>
              </div>
            </div>
            <ExternalLink className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
          </div>
        )}

        <div className="px-3 pt-2 pb-1.5">
          {preview.title && (
            <div className="text-[12px] font-semibold text-[var(--text-primary)] line-clamp-2 leading-snug">
              {preview.title}
            </div>
          )}
          <div
            className={`text-[11px] truncate ${
              preview.title ? 'text-[var(--text-muted)] mt-0.5' : 'text-[var(--fg-emerald)]'
            }`}
          >
            {preview.domain || url.replace(/^https?:\/\//i, '')}
          </div>
        </div>
      </a>

      {noteText ? (
        <div className="px-3 pb-2 text-[11.5px] text-[var(--text-primary)] whitespace-pre-wrap break-words leading-snug">
          {noteText}
        </div>
      ) : null}

      {(onChangeMeta || projectName || onDelete) && (
        <div className="px-2.5 py-1.5 border-t border-[var(--border-subtle)] space-y-1.5">
          <div className="flex items-center justify-between gap-1.5 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              {onChangeMeta && (
                <button
                  type="button"
                  onClick={() => setTagMenuOpen((v) => !v)}
                  style={{
                    backgroundColor: activeTag ? activeTag.bg : 'var(--bg-hover)',
                    borderColor: activeTag ? activeTag.color : 'var(--border-subtle)',
                    color: activeTag ? activeTag.color : 'var(--text-secondary)',
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold cursor-pointer"
                >
                  <Tag className="w-2.5 h-2.5" />
                  <span>{activeTag ? activeTag.label : 'Tag'}</span>
                </button>
              )}

              {editingPrice ? (
                <input
                  type="text"
                  value={priceDraft}
                  onChange={(e) => setPriceDraft(e.target.value)}
                  onBlur={commitPrice}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitPrice();
                    if (e.key === 'Escape') {
                      setPriceDraft(meta?.price || '');
                      setEditingPrice(false);
                    }
                  }}
                  placeholder="₹999"
                  autoFocus
                  className="w-20 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--bg-input-field)] border border-emerald-500 text-[var(--text-primary)] outline-none"
                />
              ) : onChangeMeta ? (
                <button
                  type="button"
                  onClick={() => setEditingPrice(true)}
                  className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold cursor-pointer ${
                    meta?.price
                      ? 'border-emerald-500/45 bg-emerald-500/15 text-[var(--fg-emerald)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-hover)] text-[var(--text-muted)]'
                  }`}
                >
                  {meta?.price || '+ Price'}
                </button>
              ) : (
                meta?.price && (
                  <span className="text-[10px] font-bold text-[var(--fg-emerald)]">{meta.price}</span>
                )
              )}
            </div>

            <div className="flex items-center gap-1.5 ml-auto shrink-0">
              {projectName && (
                <button
                  type="button"
                  onClick={onOpenProject}
                  className="text-[10px] font-semibold text-[var(--text-muted)] hover:text-[var(--fg-emerald)] truncate cursor-pointer"
                >
                  {projectName} ›
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  onClick={onDelete}
                  title="Remove saved item"
                  aria-label="Remove saved item"
                  className="p-1 rounded-full text-[var(--text-muted)] hover:text-[var(--fg-rose)] hover:bg-rose-500/15 cursor-pointer transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {tagMenuOpen && onChangeMeta && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
              {BOOKMARK_TAGS.map((t) => {
                const selected = meta?.tag === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTagMenuOpen(false);
                      onChangeMeta({ ...meta, tag: selected ? undefined : t.id });
                    }}
                    style={{
                      backgroundColor: selected ? t.color : t.bg,
                      borderColor: t.color,
                      color: selected ? '#0e1511' : t.color,
                    }}
                    className="shrink-0 px-2.5 py-1 rounded-full border text-[10px] font-bold cursor-pointer"
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
