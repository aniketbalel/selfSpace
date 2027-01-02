# SelfSpace (formerly TaskChat) — Project Rules & Engineering Guidelines

## 1. Mandatory Web ↔ Android App Parity
- **Every feature, bug fix, UX improvement, data field, or sync change made on Web (`src/`) MUST also be implemented on the React Native + Expo Android App (`mobile/`), and vice versa.**
- **All-child-apps default:** When the user requests a UI/space/design change **without** naming a specific child app, apply it consistently across **ALL child apps (`Notes`, `Saves`, and `Spend`)** on both Web and Android.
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

## 6. Known Pitfalls & Anti-Regression Rules (NEVER Repeat)
Every mistake below actually broke the app in production or on-device testing. **Check this list before writing or modifying any UI, modal, or native code.**

### 6.1 Blank Space Between Android Keyboard & App/Modal (Double Keyboard Padding)
- **Why it happened:** `KeyboardAvoidingView` had `behavior="height"` (or unconditional `behavior="padding"`) on Android. Because Android (`softwareKeyboardLayoutMode: "resize"` / `adjustResize` + edge-to-edge) **already resizes the window** when the keyboard opens, `KeyboardAvoidingView` shrunk/padded the container a **second time**, creating a giant ~280–340px blank dark gap above the keyboard and pushing modal headers off-screen.
- **Rule / How to avoid:**
  - Keep `"softwareKeyboardLayoutMode": "resize"` explicitly in `mobile/app.json` under `android`.
  - **Every** `<KeyboardAvoidingView>` in `mobile/` MUST use:
    `behavior={Platform.OS === 'ios' ? 'padding' : undefined}`
  - **NEVER** use `behavior="height"` or unconditional `behavior="padding"` on Android.
  - **Form-heavy modals with multiple `TextInput`s (like Add/Edit Transaction):** Use a **full-screen `Modal` (`transparent={false}`, `flex: 1`, `SafeAreaView`)** — **NOT** a floating `transparent` `rounded-t-3xl max-h-[92%]` sheet — because Android transparent modals collapse `<ScrollView style={{ flexShrink: 1 }}>` and push the header off-screen when the keyboard opens.
  - **Date & Time inputs on Android:** Always use tappable picker buttons opening `CalendarDatePickerModal` / `TimePickerModal` (`mobile/src/components/DateTimePickerModal.tsx`) — never raw `YYYY-MM-DD` / `HH:mm` `TextInput`s.

### 6.2 `Pressable` `style={({ pressed }) => ({ ... })}` Silently Drops Styles
- **Why it happened:** With **NativeWind v4.2.7 + React Native 0.88.2**, passing a style function `style={({ pressed }) => ...}` to `<Pressable>` silently drops layout/background/border styles (`flex: 1`, `height`, `backgroundColor`, `borderRadius`, `position: 'absolute'`). This made **all 3 floating `+` FABs disappear**, broke the entire **`AmountKeypad`** grid, and broke the **`Unlock SelfSpace`** / ActionSheet buttons.
- **Rule / How to avoid:**
  - **NEVER** use `style={({ pressed }) => ...}` anywhere in `mobile/`.
  - Always use **static plain style objects** (`style={{ ... }}` or `StyleSheet.create`), or `<TouchableOpacity activeOpacity={0.75} style={...}>` for pressed opacity feedback.

### 6.3 `flex-1` Inside Heightless Bottom Sheets Collapses Content to `0px`
- **Why it happened:** `ThemedBottomSheet` uses `max-h-[90%]` / `max-h-[92%]` with **no explicit `height`**. In React Native Yoga, placing `flex-1` (`flexBasis: 0`) on a direct child inside a `maxHeight`-only parent collapses the child to **`0px` height** (this hid the entire `ShareTargetModal` `"Added to SelfSpace"` body so only the header bar showed).
- **Rule / How to avoid:**
  - Inside `ThemedBottomSheet` or any `max-h-[...]` modal without an explicit `height`, use **`style={{ flexShrink: 1 }}`** on inner wrappers/`ScrollView`s — **NEVER `flex-1`**.

### 6.4 Invisible FABs on Android Fabric (`position: 'absolute'` + `transform` + `elevation`)
- **Why it happened:** Combining `position: 'absolute'`, `transform`, and `elevation` on the same native node triggers Android Fabric / OEM RenderNode clipping.
- **Rule / How to avoid:**
  - Always reuse **`mobile/src/components/FloatingActionButton.tsx`** (outer `<View collapsable={false} pointerEvents="box-none">` for positioning/zIndex, inner `<TouchableOpacity>` with solid `backgroundColor`, `elevation`, and zero `transform`).
  - Render the FAB as the **last painted child** in its screen container so Android always draws it on top.
  - Keep FABs visible on all primary creation screens (`Notes`, `Saves`, and `Spend` except the `More` settings form).

### 6.5 Never Auto-Save Before Explicit User Confirmation
- **Why it happened:** `ShareTargetModal` auto-saved transactions & auto-created categories on arrival, so tapping `Cancel`, `X`, or leaving the sheet still saved unwanted entries.
- **Rule / How to avoid:**
  - In **Share-to-Spend** (and all review/preview sheets), hold parsed data and any `suggestedCategory` **only in draft state/ref**. Write to `expenses` / `customMoneyCategories` **only** when the user explicitly taps **`Save`**.

### 6.6 Keep Desktop Web Truly Desktop (Never a Narrow Mobile Column)
- **Why it happened:** `Spend` and `Saves` rendered a narrow centered mobile column with a full-width mobile bottom tab bar on desktop screens.
- **Rule / How to avoid:**
  - On desktop (`md+`), `Spend` uses a **2-pane left navigation rail** (`md:flex-row`) and hides the mobile bottom bar & mobile FAB (`md:hidden`).
  - On desktop (`md+`), `Saves` uses a responsive multi-column grid (`md:grid-cols-2 xl:grid-cols-3`).
  - On Android modals/sheets, keep responsive `width: '100%', maxWidth: 520–560, alignSelf: 'center'` so tablets and foldables look crisp too.

### 6.7 Android Manifest Merger Conflict (`com.google.mlkit.vision.DEPENDENCIES`)
- **Why it happened:** `expo-camera` defines `barcode_ui` and our OCR defines `ocr` on the same meta-data key, failing Gradle `:app:processReleaseMainManifest`.
- **Rule / How to avoid:**
  - In `mobile/plugins/withTaskChatAndroid.js`, always ensure `xmlns:tools` is set on `<manifest>` and merge ML Kit dependencies as **`barcode_ui,ocr`** with **`tools:replace="android:value"`**.

### 6.8 Calendar-Month Clamping for Billing & EMI Due Dates
- **Rule / How to avoid:** Always use `daysInMonth`, `clampDayToMonth`, and `buildClampedDateKey` so day `31` automatically adjusts to `28` (Feb non-leap), `29` (Feb leap), `30` (Apr/Jun/Sep/Nov), and `31` (Jan/Mar/May/Jul/Aug/Oct/Dec).
