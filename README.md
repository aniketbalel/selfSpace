# TaskChat — Vercel-Ready Personal Task, Voice Note & Reminder App

A personal WhatsApp-style task list, voice-note recorder, sticker-reaction board, and reminder hub — built as a **100% static Vercel-ready PWA** with zero host database costs.

---

## How Storage Works (Option A: Local Default + Personal Free Cloud)

1. **Instant Start (Local Browser `IndexedDB`)**:
   - Every user gets their own private database inside their browser automatically (`categories`, `projects`, `messages`, `stickers`, and binary voice/file blobs).
   - No login or server setup required. Export/import JSON backups anytime in **Settings**.
2. **Optional Personal Free Cloud Sync (BYO Supabase)**:
   - Want to sync your tasks & voice notes across **Mobile + Tablet + Windows Desktop**?
   - Click the **Cloud (`Local`)** pill in the sidebar (or follow the first-time / daily prompt) to connect **your own free Supabase project** (`500 MB` PostgreSQL + `1 GB` Voice Storage ≈ 18,000 voice notes):
     1. Create a free project at **https://supabase.com**.
     2. Click **1-Click Copy Setup SQL** in TaskChat and run it in **Supabase → SQL Editor**.
     3. Paste your **Project URL** & **Anon Key** → click **Test & Connect Cloud**.
   - **Pair Phone in 2 Seconds**: Once connected on desktop, scan the generated **Phone Pairing QR Code** inside the Cloud popup to link your phone immediately.
   - **View Your Data Anytime**: Inspect tables in **Supabase → Table Editor** and listen to stored voice recordings in **Supabase → Storage → `taskchat-media`**.

---

## Deploy Free to Vercel (2 Minutes)
1. Push this folder to GitHub (or run `npx vercel`).
2. Import the repository in **Vercel** (`vercel.json` is already configured for SPA routing).
3. Deploy — Vite builds automatically and gives you an instant `https://` URL where mobile live mic recording works everywhere!

## Prisma ORM Base Schema (Database-Level Management)
TaskChat includes a complete PostgreSQL schema at [`prisma/schema.prisma`](prisma/schema.prisma) matching all 6 tables (`app_auth`, `categories`, `projects`, `stickers`, `messages`, `message_reactions`):
- Copy `.env.example` to `.env` and set your Supabase `DATABASE_URL` if you want to manage your database with Prisma CLI:
```bash
npm run db:validate   # Validate prisma/schema.prisma
npm run db:push       # Push schema changes directly to Supabase PostgreSQL
npm run db:studio     # Open visual Prisma Studio DB browser
```
*(Vercel static deployment does not require `.env` or running Prisma at runtime.)*

## Database-Level Login & Change Password
Open **Settings → Database Login & Password** to enable a salted PBKDF2-SHA256 login password stored in the `app_auth` table (both Local IndexedDB and Supabase PostgreSQL):
- **Enable Login Password** with username, password, and optional hint.
- **Change Password** anytime (requires current password; automatically signs out other devices).
- **Lock Now** from the top sidebar lock icon or Settings.

## Local Development & Testing
```bash
npm install
npm test        # Unit tests for stores, Prisma schema, password crypto, reminders & QR pairing
npm run db:validate
npm run build   # Production build into dist/
npm run preview # Preview built site on http://localhost:4050
```
