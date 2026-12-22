# Pulse & Shift — Hybrid Command Center & Voice-to-Task PWA

A fast, offline-capable, **mobile-first Progressive Web App (PWA)** designed for phones (`390px–430px` screens) that brings together clinic/office operations, daily commute/fuel tracking, personal errands, and one-tap **Voice-to-Task** capture — with zero backend cost.

## Features

- **Persistent Voice-to-Task Dock**
  - One-tap pulsing microphone using the browser's native Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) defaulting to `en-IN` (switchable to `en-US` in Settings).
  - Manual text input fallback for offline or quiet environments.
  - Automatic keyword routing into **Office**, **Vehicle**, or **Personal**, with live `[Office]`, `[Personal]`, `[Vehicle]` override chips before saving.
  - Smart extraction of distances (`120 km`), fuel amounts (`7.5 kg CNG`, `3.1 L petrol`), costs (`₹680`), priority (`urgent`/`critical`), and due dates (`today`/`tomorrow`).
- **Tab 1: Office Command Center**
  - **Staff & Duty Status Board:** Add/edit staff and tap to cycle `On Duty` → `Field Work` → `On Leave`.
  - **Facility & Stock RYG Tracker:** Track critical items (Lab Reagents, Oxygen Supply, X-Ray/USG, Power Backup, ILR Cold Chain) with one-tap cycling `OK` → `Low` → `Critical` and live timestamps.
  - **Office Action Checklist:** Prioritized checklist with due-date tags, completion toggles, and undoable deletes.
- **Tab 2: Personal & Commute**
  - **Commute & Fuel Summary:** Running monthly km, fuel spend (`₹`), average cost/km, and Car vs. Scooter split.
  - **Quick-Entry Controls:** One-tap `+ 120 km Trip` (configurable in Settings), custom distance log, and Fuel/CNG refill bottom sheet.
  - **Personal & Family Errands:** Household reminders and recurring **Monthly Bills** filter.
- **Tab 3: Daily Summary & Backup**
  - **End-of-Day Digest:** Snapshot of completed tasks, critical/low stock alerts, and daily/monthly commute stats.
  - **Copy WhatsApp Summary:** One-tap formatted daily clinic status message ready to paste into WhatsApp.
  - **Export CSV Report & Backup/Restore JSON:** Full local portability with zero cloud database required.
  - **Dark/Light Mode**, **Clear Sample Data**, and **Reload Sample** controls.

## Project Structure

```text
├── index.html          # Mobile-first shell, tabs, voice dock & bottom sheets
├── styles.css          # High-contrast theme tokens, animations & offline fallbacks
├── voice-parser.js     # Web Speech API controller & smart keyword auto-router
├── app.js              # LocalStorage state engine, CRUD, CSV/JSON & WhatsApp export
├── manifest.json       # PWA manifest for Android / iOS home-screen install
├── sw.js               # Offline-first service worker (cache-first app shell)
├── icons/              # icon.svg, icon-192.png, icon-512.png
└── README.md
```

## Deploy to GitHub Pages (Free)

1. Push this folder to a GitHub repository (e.g., `pulse-and-shift`).
2. Open the repository on GitHub and go to **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **Deploy from a branch**.
4. Select branch **`main`** and folder **`/ (root)`**, then click **Save**.
5. After ~1 minute, your live HTTPS URL will appear at:
   `https://<your-username>.github.io/<repo-name>/`

> **Note:** Microphone access (`SpeechRecognition`) and Service Worker offline caching require HTTPS (provided automatically by GitHub Pages) or `localhost`.

## Install on Your Phone ("Add to Home Screen")

- **Android (Chrome / Edge):** Open your GitHub Pages URL → tap the **⋮ menu** → **Add to Home screen** / **Install app**.
- **iOS (Safari):** Open your GitHub Pages URL → tap the **Share** icon → **Add to Home Screen**.

## Local Testing

Run any static HTTP server inside this directory:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080` in a mobile viewport (`390px × 844px`).

## Data Privacy

All data lives strictly inside your browser's `localStorage` on your device. No servers, trackers, or paid databases are used. Use **Summary → Backup JSON** regularly to keep a copy of your logs.
