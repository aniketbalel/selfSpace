# SelfSpace (formerly TaskChat) — Project Rules & Engineering Guidelines

## 1. Mandatory Web ↔ Android App Parity
- **Every feature, bug fix, UX improvement, data field, or sync change made on Web (`src/`) MUST also be implemented on the React Native + Expo Android App (`mobile/`), and vice versa.**
- **Only exception:** Native hardware-only capabilities that browsers cannot perform reliably (for example: Android fingerprint/face biometric unlock via `expo-local-authentication`, native lock-screen `AlarmManager` full-screen alarms, Android Share Sheet intent receiver).
- **Mobile Web UX parity:** The mobile viewport (`< md`) of the website should match the Android app's UX structure, spacing, pills, cards, floating `+` button, and **`Notes | Saves | Spend`** movable top mode switcher (internal ID `'chats' | 'saves' | 'spend'`). Desktop (`md+`) stays optimized for a clean WhatsApp Web layout.

## 2. Database & Storage Discipline
- **Do NOT modify `supabase/personal-schema.sql`** unless explicitly requested. Both Web and Android share the exact same 6 tables (`app_auth`, `categories`, `projects`, `stickers`, `messages`, `message_reactions`) and `taskchat-media` bucket.
- **Keep Supabase Storage lean:** Do NOT upload link-preview thumbnails or fetched metadata into Supabase Storage. Cache link preview thumbnails/titles locally on-device (`localStorage` on Web, `AsyncStorage` on Android).
- **Lightweight synced preferences:** Store portable flags and small structured lists (`hiddenCategoryIds`, `hiddenProjectIds`, `folderProjectIds`, `linkMeta`, `expenses`, `hubTabOrder`, `defaultHubTab`, theme, wallpaper) inside the existing `app_prefs` row (`app_auth.id = 'wallpaper_prefs'`), mirrored between `src/lib/wallpapers.js` and `mobile/src/lib/wallpapers.ts`.

## 3. Offline-First Bidirectional Settings & Data Sync
- Every setting change must **save locally immediately** (works 100% offline with zero error/delay).
- If cloud-connected and offline or upload fails, set the dirty flag (`taskchat_prefs_pending_sync_v1`).
- On reconnect/foreground/sync, **push dirty local settings UP to cloud before pulling**, and compare `updatedAt` timestamps so stale cloud data never overwrites newer local changes.

## 4. Theming & UI Standards
- Follow the active Material-Sage Emerald dark/light palette on both Web (`src/index.css`) and Mobile (`mobile/src/lib/constants.ts`).
- **Mobile app:** Never use native Android `Alert.alert(...)` for menus, option sheets, or confirmations — always use `ThemedActionSheet` and `ThemedConfirmModal` (`mobile/src/components/ThemedSheet.tsx`).
- Top mode switcher label stays concise: **`Notes` | `Saves` | `Spend`** (internal IDs `'chats' | 'saves' | 'spend'`; `Notes` for task/voice-note/reminder projects, `Saves` for folders & save-for-later links/notes, `Spend` for Expense / Income / Transfer ledger & Accounts). Users can reorder tabs via `hubTabOrder` and choose the startup view via `defaultHubTab` (`'auto'` opens the 1st tab).
- Top-right **`•••`** menu is contextual: shows the active section's settings (`Notes Options` / `Saves Options` / `Spend Settings`), **`Reorder Tabs & Startup`**, plus **`Global Settings`** (Storage Manager, Cloud Sync, Theme & Security).
- Both **Create/Edit Category** and **Create/Edit Project/Folder** must always keep the **"Show in 'All' tab"** toggle working and prevent modal `useEffect` resets while typing.

## 5. Deployment & Verification Rules
- **Never commit, push, or deploy** unless the user explicitly asks.
- **Web-only deploys:** `.github/workflows/android-apk.yml` is scoped to `paths: ['mobile/**']`, so web-only pushes deploy Vercel without triggering an APK build.
- **CSP check:** Whenever adding external domains for thumbnails or metadata fetches on Web, update the `Content-Security-Policy` header in `vercel.json`.
- **Verification before reporting done:**
  - Web: `npm test` and `npm run build`
  - Mobile: `npx tsc --noEmit` (and `npx expo export --platform android` when modifying mobile code)
