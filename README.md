# BolKhata — Voice-First Udhaar Ledger for Kirana Shopkeepers

**BolKhata** (बोलखाता / বলখাতা) is a mobile-first, offline-capable, voice-first credit (*udhaar*) ledger built for small *kirana* shopkeepers in India. Shopkeepers can speak naturally in **Hindi, Bengali, or Hinglish** (e.g. *"Ramesh ne 200 ka udhaar liya"* or *"রহিম মিয়া ৩০০ টাকা বাকি নিল"*), and the app extracts the customer name, amount, and transaction type, reads it back aloud for confirmation, and saves only after **"Haan"** or a tap.

## Key Features

- **Zero-Key Offline-First Architecture**: Runs 100% locally in the browser using Web Speech API (`hi-IN`, `bn-IN`, `en-IN`), Web Speech Synthesis, a deterministic multilingual NLP parser, and `localStorage` — no API keys or `.env` required to run.
- **Multilingual Number & Intent Parsing**: Understands digits, Devanagari/Bengali numerals (`२००`, `৫০০`), and spoken number words (`dedh sau`, `dhai sau`, `do sau pachaas`, `eksho`, etc.).
- **Fuzzy Customer Matching & Safety-First Confirmation**: Matches slightly misheard names (e.g. *Vikash* → *Bikash*) via phonetic normalization + Levenshtein distance, highlights uncertainties, and **never guesses silently** — always asks for confirmation before saving.
- **Noisy Shop Fallback**: Includes a quick-entry keypad and text input, plus one-tap sample voice chips for instant testing.
- **WhatsApp / SMS Reminders & Spoken EOD Summary**: One-tap polite payment reminders in the selected language and a spoken End-of-Day summary (*Aaj kul kitna udhaar diya aur kitna jama hua*).

## Run with Docker (One Command)

```bash
docker compose up --build
```

Open [http://localhost:3000](http://localhost:3000).

## Run Locally

```bash
npm install
npm run build
npm start
```

Or for development:

```bash
npm run dev
```

## Run Tests

```bash
npm test
```
