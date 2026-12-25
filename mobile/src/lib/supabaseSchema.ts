export const PERSONAL_SUPABASE_SQL = `-- TaskChat Personal BYO-Supabase Schema (run once in Supabase SQL Editor)

CREATE TABLE IF NOT EXISTS app_auth (
  id TEXT PRIMARY KEY DEFAULT 'default',
  username TEXT NOT NULL DEFAULT 'owner',
  password_hash TEXT NOT NULL,
  hint TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS categories (
  id UUID PRIMARY KEY,
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT '📂',
  color TEXT NOT NULL DEFAULT '#10b981',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY,
  category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  icon TEXT NOT NULL DEFAULT '📁',
  color TEXT NOT NULL DEFAULT '#10b981',
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stickers (
  id TEXT PRIMARY KEY,
  emoji TEXT NOT NULL,
  label TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#64748b',
  is_builtin BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'text',
  content TEXT NOT NULL DEFAULT '',
  audio_storage_key TEXT,
  audio_mime TEXT,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  waveform_json TEXT NOT NULL DEFAULT '[]',
  attachment_storage_key TEXT,
  attachment_name TEXT,
  attachment_mime TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  due_at TEXT,
  remind_at TIMESTAMPTZ,
  reminded_at TIMESTAMPTZ,
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  is_starred BOOLEAN NOT NULL DEFAULT FALSE,
  reply_to_id UUID REFERENCES messages(id) ON DELETE SET NULL,
  checklist_json TEXT NOT NULL DEFAULT '[]',
  edited_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS message_reactions (
  message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  sticker_id TEXT NOT NULL REFERENCES stickers(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (message_id, sticker_id)
);

CREATE INDEX IF NOT EXISTS idx_tc_projects_cat ON projects(category_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_tc_messages_proj ON messages(project_id, created_at);
CREATE INDEX IF NOT EXISTS idx_tc_messages_status ON messages(status);
CREATE INDEX IF NOT EXISTS idx_tc_messages_remind ON messages(remind_at);

-- Personal BYO-Supabase mode: disable RLS and grant anon access so browser works without email-auth friction
ALTER TABLE app_auth DISABLE ROW LEVEL SECURITY;
ALTER TABLE categories DISABLE ROW LEVEL SECURITY;
ALTER TABLE projects DISABLE ROW LEVEL SECURITY;
ALTER TABLE stickers DISABLE ROW LEVEL SECURITY;
ALTER TABLE messages DISABLE ROW LEVEL SECURITY;
ALTER TABLE message_reactions DISABLE ROW LEVEL SECURITY;

GRANT ALL ON app_auth, categories, projects, stickers, messages, message_reactions TO anon, authenticated;

-- Seed 9 built-in stickers
INSERT INTO stickers (id, emoji, label, color, is_builtin) VALUES
  ('priority', '🔥', 'Priority', '#ef4444', TRUE),
  ('important', '⭐', 'Important', '#f59e0b', TRUE),
  ('bug', '🐛', 'Bug', '#ec4899', TRUE),
  ('idea', '💡', 'Idea', '#eab308', TRUE),
  ('call', '📞', 'Follow-up', '#06b6d4', TRUE),
  ('review', '👀', 'Review', '#8b5cf6', TRUE),
  ('goal', '🎯', 'Goal', '#10b981', TRUE),
  ('thumbsup', '👍', 'Approved', '#3b82f6', TRUE),
  ('shipped', '🎉', 'Shipped', '#22c55e', TRUE)
ON CONFLICT (id) DO NOTHING;

-- Storage bucket for voice notes & attachments
INSERT INTO storage.buckets (id, name, public)
VALUES ('taskchat-media', 'taskchat-media', TRUE)
ON CONFLICT (id) DO UPDATE SET public = TRUE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'taskchat_media_all'
  ) THEN
    CREATE POLICY taskchat_media_all ON storage.objects
      FOR ALL TO anon, authenticated
      USING (bucket_id = 'taskchat-media')
      WITH CHECK (bucket_id = 'taskchat-media');
  END IF;
END $$;

-- Enable Supabase Realtime for live sync across your devices
DO $$
BEGIN
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE app_auth; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE categories; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE projects; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE messages; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE stickers; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE message_reactions; EXCEPTION WHEN duplicate_object THEN NULL; END;
END $$;
`;
