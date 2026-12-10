# FINDLY AI

> **Lost it? Let AI find it.**

Findly AI is a proactive, explainable campus lost-and-found recovery platform. Instead of forcing people to manually browse hundreds of listings, Findly AI analyzes submitted reports, generates structured item fingerprints, proactively discovers and explains potential matches, protects private ownership clues, and coordinates verifiable handovers.

## Tech Stack

- **Frontend:** React + Vite + TypeScript + Tailwind CSS
- **Backend API:** Vercel Serverless Functions (`/api/*`)
- **Database, Auth & Storage (Stage 2+):** Supabase PostgreSQL (`pgvector` + Row Level Security) & Private Storage
- **AI Intelligence (Stage 4+):** Google Gemini API (server-side only)

## Brand Logo Placement

Place the approved Findly AI logo files in `public/brand/`:
- Primary lockup: `public/brand/findly-logo.png` (or `.jpg`, `.jpeg`, `.webp`, `.svg`)
- Optional compact square icon: `public/brand/findly-icon.png` (or `.jpg`, `.jpeg`, `.webp`, `.svg`)

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` when configuring backend keys in Stage 2+.
3. Run the frontend dev server:
   ```bash
   npm run dev
   ```
4. To test frontend + Vercel `/api/*` serverless functions together locally:
   ```bash
   npx vercel dev
   ```
