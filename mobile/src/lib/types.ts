export type TaskStatus =
  | 'pending'
  | 'working'
  | 'done'
  | 'due'
  | 'later'
  | 'not_happened'
  | 'note';

export type RemindType = 'in_app' | 'notification' | 'alarm';
export type ThemeMode = 'dark' | 'light';
export type SmartViewType = 'pending' | 'reminders' | 'starred' | 'voice';

export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
  sort_order: number;
  created_at: string;
}

export interface LastMessagePreview {
  id: string;
  type: 'text' | 'voice' | 'file';
  content: string;
  duration_ms: number;
  status: TaskStatus;
  attachment_name: string | null;
  created_at: string;
}

export interface Project {
  id: string;
  category_id: string | null;
  name: string;
  description: string;
  icon: string;
  color: string;
  is_pinned: boolean;
  is_archived: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
  total_tasks?: number;
  message_count?: number;
  done_count?: number;
  pending_count?: number;
  due_count?: number;
  voice_count?: number;
  last_message?: LastMessagePreview | null;
}

export interface Sticker {
  id: string;
  emoji: string;
  label: string;
  color: string;
  is_builtin: boolean;
  created_at?: string;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface ReplyPreview {
  id: string;
  project_id: string;
  type: 'text' | 'voice' | 'file';
  content: string;
  duration_ms?: number;
  status?: TaskStatus;
  attachment_name?: string | null;
}

export interface Message {
  id: string;
  project_id: string;
  type: 'text' | 'voice' | 'file';
  content: string;
  audio_storage_key?: string | null;
  audio_mime?: string | null;
  audio_url?: string | null;
  duration_ms: number;
  waveform_json?: string;
  waveform?: number[];
  attachment_storage_key?: string | null;
  attachment_name?: string | null;
  attachment_mime?: string | null;
  attachment_url?: string | null;
  status: TaskStatus;
  due_at?: string | null;
  remind_at?: string | null;
  reminded_at?: string | null;
  is_pinned: boolean;
  is_starred: boolean;
  reply_to_id?: string | null;
  reply_to?: ReplyPreview | null;
  checklist_json?: string;
  checklist?: ChecklistItem[];
  reaction_ids?: string[];
  reactions?: Sticker[];
  edited_at?: string | null;
  created_at: string;
  updated_at?: string;
  project_name?: string;
  project_icon?: string;
  project_color?: string;
  // Transient client state
  __pending?: boolean;
  __pendingLabel?: string;
  __failed?: boolean;
  __error?: string;
  __queuedOffline?: boolean;
  __payload?: CreateMessagePayload;
}

export interface CreateMessagePayload {
  id?: string;
  content?: string;
  status?: TaskStatus;
  due_at?: string | null;
  remind_at?: string | null;
  remind_type?: RemindType | null;
  reply_to_id?: string | null;
  reply_to_preview?: ReplyPreview | null;
  duration_ms?: number;
  waveform?: number[];
  checklist?: ChecklistItem[];
  audioUri?: string | null;
  audioMime?: string | null;
  audioSize?: number;
  attachmentUri?: string | null;
  attachmentName?: string | null;
  attachmentMime?: string | null;
  attachmentSize?: number;
}

export interface AppAuthRecord {
  id?: string;
  username: string;
  password_hash: string;
  hint?: string;
  enc_salt?: string;
  created_at?: string;
  updated_at?: string;
  __offlineAuthPlaceholder?: boolean;
}

export interface WallpaperPrefs {
  theme: ThemeMode;
  kind: 'default' | 'preset' | 'custom';
  presetId: string;
  storageKey: string | null;
  customUrl: string | null;
  dim: number;
  hiddenCategoryIds: string[];
  hiddenProjectIds: string[];
  folderProjectIds: string[];
  linkMeta?: Record<string, { tag?: 'to_buy' | 'to_watch' | 'bought' | 'watched'; price?: string }>;
  expenses?: Array<{
    id: string;
    type?: 'expense' | 'income' | 'transfer';
    title: string;
    amount: number;
    currency: '₹' | '$' | '€';
    category: string;
    subcategory?: string;
    tags?: string[];
    note?: string;
    emiAccountId?: string;
    accountId?: string;
    toAccountId?: string;
    date: string;
    time?: string;
    createdAt: string;
  }>;
  moneyAccounts?: Array<{
    id: string;
    name: string;
    icon: string;
    color: string;
    type: 'bank' | 'cash' | 'wallet' | 'debit_card' | 'card' | 'emi' | 'investment' | 'other';
    groupId?: string;
    openingBalance: number;
    creditLimit?: number;
    cardBilling?: {
      statementDay?: number;
      dueDay?: number;
    };
    emi?: {
      totalAmount: number;
      monthlyEmi: number;
      tenureMonths: number;
      initialPaidMonths?: number;
      dueDay?: number;
      startMonth?: string;
      linkedAccountId?: string;
    };
  }>;
  moneyAccountGroups?: Array<{
    id: string;
    name: string;
    icon: string;
    color: string;
    isDefault?: boolean;
  }>;
  customMoneyCategories?: Array<{
    id: string;
    label: string;
    emoji: string;
    color: string;
    kind: 'expense' | 'income';
  }>;
  moneySubcategories?: Record<string, string[]>;
  moneyTags?: string[];
  spendDailyNotes?: Array<{
    id: string;
    date: string;
    title: string;
    body: string;
    color?: 'default' | 'emerald' | 'sky' | 'amber' | 'rose';
    pinned?: boolean;
    updatedAt: string;
  }>;
  defaultCurrency?: '₹' | '$' | '€';
  hubTabOrder?: Array<'chats' | 'saves' | 'spend'>;
  hubTabColors?: {
    chats: 'emerald' | 'purple' | 'sky' | 'amber' | 'rose' | 'teal';
    saves: 'emerald' | 'purple' | 'sky' | 'amber' | 'rose' | 'teal';
    spend: 'emerald' | 'purple' | 'sky' | 'amber' | 'rose' | 'teal';
  };
  defaultHubTab?: 'auto' | 'chats' | 'saves' | 'spend';
  updatedAt: string;
}

export interface CloudConfig {
  url: string;
  anonKey: string;
  bucket: string;
}

export interface OutboxItem {
  id: string;
  clientMessageId: string;
  project_id: string;
  type: 'text' | 'voice' | 'file';
  content: string;
  status: TaskStatus;
  due_at?: string | null;
  remind_at?: string | null;
  remind_type?: RemindType | null;
  reply_to_id?: string | null;
  reply_to_preview?: ReplyPreview | null;
  duration_ms: number;
  waveform: number[];
  audioUri?: string | null;
  audioMime?: string | null;
  audioSize?: number;
  attachmentUri?: string | null;
  attachmentName?: string | null;
  attachmentMime?: string | null;
  attachmentSize?: number;
  created_at: string;
}

export interface StorageReportItem {
  messageId: string;
  projectId: string;
  projectName: string;
  projectIcon: string;
  categoryId: string;
  type: 'voice' | 'file';
  content: string;
  attachmentName: string | null;
  attachmentMime: string | null;
  durationMs: number;
  status: TaskStatus;
  createdAt: string;
  storageKey: string;
  sizeBytes: number;
  audioUrl: string | null;
  attachmentUrl: string | null;
}

export interface StorageReport {
  totalBytes: number;
  voiceBytes: number;
  fileBytes: number;
  voiceCount: number;
  fileCount: number;
  byCategory: Array<{
    id: string;
    name: string;
    icon: string;
    color: string;
    totalBytes: number;
    voiceBytes: number;
    fileBytes: number;
    itemCount: number;
    projectCount: number;
  }>;
  byProject: Array<{
    id: string;
    name: string;
    icon: string;
    color: string;
    category_id: string | null;
    totalBytes: number;
    voiceBytes: number;
    fileBytes: number;
    itemCount: number;
    doneMediaCount: number;
  }>;
  items: StorageReportItem[];
}

export interface WorkspaceSnapshot {
  categories: Category[];
  projects: Project[];
  stickers: Sticker[];
  allMessages: Message[];
  savedAt?: string;
}

export interface SharedFileMeta {
  id: string;
  name: string;
  mime: string;
  size: number;
}

export interface SharedPayload {
  subject: string;
  text: string;
  files: SharedFileMeta[];
}

export interface TaskChatStore {
  mode: 'local' | 'supabase';
  getWorkspaceSnapshot: () => Promise<WorkspaceSnapshot>;
  getCategories: () => Promise<Category[]>;
  createCategory: (payload: { name: string; icon?: string; color?: string }) => Promise<Category>;
  updateCategory: (
    id: string,
    patch: { name?: string; icon?: string; color?: string; sort_order?: number }
  ) => Promise<Category>;
  deleteCategory: (id: string) => Promise<void>;
  getProjects: (includeArchived?: boolean) => Promise<Project[]>;
  createProject: (payload: {
    name: string;
    description?: string;
    category_id?: string | null;
    icon?: string;
    color?: string;
    is_pinned?: boolean;
  }) => Promise<Project>;
  updateProject: (
    id: string,
    patch: Partial<
      Pick<
        Project,
        'name' | 'description' | 'category_id' | 'icon' | 'color' | 'is_pinned' | 'is_archived' | 'sort_order'
      >
    >
  ) => Promise<Project>;
  deleteProject: (id: string) => Promise<void>;
  clearProjectMessages: (projectId: string, opts?: { onlyDone?: boolean }) => Promise<void>;
  getProjectMessages: (
    projectId: string,
    params?: { status?: string; type?: string; pinned?: boolean; q?: string }
  ) => Promise<Message[]>;
  getSmartMessages: (view: string, q?: string) => Promise<Message[]>;
  getAllMessages: () => Promise<Message[]>;
  createMessage: (projectId: string, payload: CreateMessagePayload) => Promise<Message>;
  updateMessage: (id: string, patch: Record<string, any>) => Promise<Message>;
  toggleReaction: (id: string, stickerId: string) => Promise<{ id: string; stickerId: string; active: boolean }>;
  moveMessage: (id: string, targetProjectId: string) => Promise<void>;
  deleteMessage: (id: string) => Promise<void>;
  deleteMessagesBulk: (ids: string[]) => Promise<void>;
  updateMessagesStatusBulk: (ids: string[], status: TaskStatus) => Promise<Message[]>;
  getStickers: () => Promise<Sticker[]>;
  createSticker: (payload: { emoji: string; label: string; color?: string }) => Promise<Sticker>;
  deleteSticker: (id: string) => Promise<void>;
  getAuthRecord: () => Promise<AppAuthRecord | null>;
  setAuthRecord: (rec: {
    username?: string;
    password_hash: string;
    hint?: string;
    enc_salt?: string;
  }) => Promise<AppAuthRecord>;
  clearAuthRecord: () => Promise<void>;
  getAppPrefs: () => Promise<WallpaperPrefs | null>;
  saveAppPrefs: (prefs: WallpaperPrefs) => Promise<WallpaperPrefs | null>;
  uploadWallpaperFile: (file: { uri: string; name?: string; mime?: string; size?: number }) => Promise<{
    storageKey: string;
    url: string;
  }>;
  getStorageReport: () => Promise<StorageReport>;
  getRawExportData: () => Promise<Record<string, any>>;
  importRawBackup?: (data: Record<string, any>) => Promise<void>;
  clearAllLocalData?: () => Promise<void>;
  migrateLocalToCloud?: (localStore: TaskChatStore) => Promise<void>;
  subscribeRealtime?: (onChange: (evt: { table: string; payload: any }) => void) => () => void;
}
