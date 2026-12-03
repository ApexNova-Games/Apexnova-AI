# APEXNOVA AI — Intelligence Beyond Limits

Full-stack multimodal AI assistant platform built with **React 19**, **TypeScript**, **Tailwind CSS v4**, **Express**, **Google Gemini API (`@google/genai`)**, and **Firebase Auth + Firestore**.

## Included Features

- **Ultra-Fast Multimodal Chat & 7 Intelligent Modes**: Instant (Turbo), Thinking (Deep Reasoning), Deep Research (Live Google Search grounding & citations), Coding, Study, Creative, and Data Analysis (with interactive charts).
- **Live AI Activity & Reasoning Trace**: Real-time step-by-step progress lines and elapsed timing beneath streaming answers.
- **File Analysis, Vision & Voice**: Upload PDF, DOCX, TXT, CSV, XLSX, and images; Voice-to-Text (`gemini-3.5-transcribe`) and Text-to-Speech (`gemini-3.8-flash-lite-tts`).
- **Visual Studio**: Editorial vector illustration & diagram generation with PNG/SVG export.
- **APEXNOVA Calm Planner**: Mental energy check-in, cognitive overload & burnout detection, breathing-space protection, consent-driven AI advisor ("Asks, Never Forces"), AI Day Builder, Focus & 60s Breathing Reset timer, and 1-click "Work with AI" handoff.
- **APEXNOVA Shop & Direct Creator Payouts**: Subscriptions, Passes, Credit Packs, Services, order tracking, and Owner Revenue Console.
- **Direct Feedback & Owner Inbox**: Built-in user feedback submission and owner triage console.
- **Google Sign-In, Terms & Conditions & Copyright**: Cloud sync via Firebase Auth + Firestore with mandatory Terms & Conditions agreement.

---

## Quick Start (Run Locally)

1. **Install dependencies** (Node.js 20+ recommended):
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env` and add your Gemini API key:
   ```bash
   cp .env.example .env
   ```
   Edit `.env`:
   ```env
   GEMINI_API_KEY="your_real_gemini_api_key_here"
   PORT=3000
   ```

3. **Run in development mode**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

---

## Uploading & Deploying to a Hosting Provider

You can upload this project folder directly to **GitHub**, **Render**, **Railway**, **Fly.io**, **Google Cloud Run**, or any Node.js VPS:

1. **Build Command**:
   ```bash
   npm install && npm run build
   ```
2. **Start Command**:
   ```bash
   NODE_ENV=production npx tsx server.ts
   ```
3. **Required Environment Variables on your host**:
   - `GEMINI_API_KEY` — Your Google Gemini API key (required for all AI features).
   - `PORT` — Automatically provided by most hosts (defaults to `3000`).
   - `NODE_ENV` — Set to `production`.
   - *(Optional)* `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` — To enable additional external models.

4. **Firebase Auth Domain Setup**:
   When hosting on your own custom domain (e.g. `apexnova.ai` or `yourapp.onrender.com`), add that domain under **Firebase Console → Authentication → Settings → Authorized domains** so Google Sign-In works seamlessly on your new URL.

---

© 2026 APEXNOVA AI. All rights reserved.
