# 🎨 Skribbl Clone — Multiplayer Drawing & Guessing Game

A full-stack, real-time Pictionary-style game built with React + TypeScript (frontend) and Node.js + Socket.IO (backend).

---

## 🚀 Quick Start (Local Development)

### Prerequisites
Make sure you have **Node.js 18+** installed:
```bash
node --version   # should print v18.x.x or higher
```

---

### Step 1 — Install Backend Dependencies
```bash
cd skribbl-clone/backend
npm install
```

### Step 2 — Install Frontend Dependencies
```bash
cd ../frontend
npm install
```

---

### Step 3 — Run Both Servers

**Terminal 1 — Start the backend:**
```bash
cd skribbl-clone/backend
npm run dev
# Server starts on http://localhost:3001
```

**Terminal 2 — Start the frontend:**
```bash
cd skribbl-clone/frontend
npm run dev
# App opens on http://localhost:5173
```

Then open **http://localhost:5173** in your browser.  
To test multiplayer, open the same URL in a second browser tab or window.

---

## 📁 Project Structure

```
skribbl-clone/
├── backend/
│   ├── package.json
│   └── src/
│       ├── server.js              ← Express + Socket.IO entry point
│       ├── classes/
│       │   ├── Player.js          ← OOP: single player state
│       │   ├── Game.js            ← OOP: rounds, scoring, word logic
│       │   └── Room.js            ← OOP: room lifecycle + broadcasting
│       └── data/
│           └── words.js           ← Word bank
│
└── frontend/
    ├── index.html
    ├── vite.config.ts
    ├── .env                       ← VITE_BACKEND_URL
    └── src/
        ├── main.tsx
        ├── App.tsx                ← Root; all socket listeners live here
        ├── App.css                ← All styles
        ├── index.css              ← Resets + CSS variables
        ├── types/index.ts         ← TypeScript interfaces
        ├── utils/socket.ts        ← Socket.IO singleton
        └── components/
            ├── HomeScreen.tsx     ← Create / Join room
            ├── LobbyScreen.tsx    ← Waiting room
            ├── GameScreen.tsx     ← Main game layout
            ├── Canvas.tsx         ← Drawing canvas + toolbar
            ├── Chat.tsx           ← Chat / guessing panel
            └── GameOverScreen.tsx ← Leaderboard + winner
```

---

## 🏗️ Architecture Overview

### How Drawing Sync Works

```
Drawer mouse event
     │
     ▼
getCanvasPos()         ← converts screen coords → canvas coords
     │                   (accounts for CSS scaling via getBoundingClientRect)
     ▼
draw on local canvas   ← immediate feedback for drawer
     │
     ▼
socket.emit('draw_start' / 'draw_move' / 'draw_end')
     │
     ▼  [Server]
Room.broadcastExcept(drawerId, 'draw_data', ...)
     │
     ▼  [All other clients]
socket.on('draw_data') → startStroke() / continueStroke()
```

Each `draw_start` includes `{ x, y, color, size, tool }`.  
Each `draw_move` includes just `{ x, y }` — very lightweight for real-time performance.  
The server stores all strokes in `room.canvasHistory` so late-joiners or undo can replay them.

### How Word Matching Works

```javascript
// In Game.js — checkGuess()
const normalizedGuess = text.trim().toLowerCase();
const normalizedWord  = this.currentWord.trim().toLowerCase();
return normalizedGuess === normalizedWord;

// Examples:
// "Elephant" → "elephant" ✅
// " elephant " → "elephant" ✅ (trim)
// "ELEPHANT" → "elephant" ✅ (toLowerCase)
// "elefant" → "elephant" ❌ (wrong spelling)
```

### OOP Class Hierarchy

```
Room
 ├── holds Map<socketId, Player>
 ├── holds Game instance (when playing)
 └── has io reference for broadcasting

Game
 ├── manages round/turn progression
 ├── picks word options from words.js
 ├── validates guesses
 └── calculates points (200–500 based on time remaining)

Player
 └── tracks id, name, score, guessedCorrectly, isHost
```

### WebSocket Event Flow

```
CLIENT                          SERVER
  │                               │
  │── create_room ───────────────▶│ creates Room + Player, joins socket room
  │◀─ room_created ───────────────│
  │                               │
  │── start_game ────────────────▶│ calls room.startGame(), startNewRound()
  │◀─ round_start ────────────────│ drawer gets wordOptions; others get []
  │                               │
  │── word_chosen ───────────────▶│ sets currentWord, starts timer
  │◀─ word_confirmed ─────────────│ (drawer only)
  │◀─ word_hint ──────────────────│ (guessers only — blanks)
  │                               │
  │── draw_start ────────────────▶│ saved to canvasHistory
  │◀─ draw_data (others) ─────────│
  │── draw_move ─────────────────▶│ (many per stroke)
  │◀─ draw_data (others) ─────────│
  │                               │
  │── guess ─────────────────────▶│ checkGuess() → award points
  │◀─ guess_result ───────────────│ correct/incorrect + points
  │◀─ chat_message ───────────────│ wrong guesses shown as chat
  │                               │
  │◀─ round_end ──────────────────│ reveals word, shows scores
  │◀─ game_over ──────────────────│ winner + leaderboard
```

---

## 🌐 Deployment

### Deploy Backend to Render.com (Free)

1. Push your code to GitHub
2. Go to [render.com](https://render.com) → New → Web Service
3. Connect your repo, set:
   - **Root directory:** `backend`
   - **Build command:** `npm install`
   - **Start command:** `node src/server.js`
4. Get your URL: `https://your-app.onrender.com`

### Deploy Frontend to Vercel (Free)

1. Go to [vercel.com](https://vercel.com) → New Project
2. Connect your repo, set:
   - **Root directory:** `frontend`
   - **Framework:** Vite
3. Add environment variable:
   - `VITE_BACKEND_URL` = `https://your-app.onrender.com`
4. Deploy!

**Live URL:** `https://your-app.vercel.app`

---

## 🎮 How to Play

1. **Open the app** — enter your name
2. **Create a Room** — configure settings (rounds, draw time, etc.) and click Create
3. **Share the Room Code** with friends — they enter your code on the Join tab
4. **Host clicks Start Game** — game begins!
5. **Drawer picks a word** from 3 choices (15 seconds to pick, or auto-picks)
6. **Drawer draws** — guessers type in chat
7. **Correct guess** = guesser gets 200–500 points (more for faster guesses), drawer gets 50 pts
8. After all rounds, **winner is announced** on the leaderboard

---

## 💡 Scoring System

| Event | Points |
|---|---|
| Correct guess (instantly) | 500 |
| Correct guess (half time used) | ~350 |
| Correct guess (last second) | 200 |
| Drawer bonus per guesser | 50 |

---

## 🔧 Customization

**Add more words:** Edit `backend/src/data/words.js`

**Change scoring:** Edit `Game.calculatePoints()` in `backend/src/classes/Game.js`

**Change colors/theme:** Edit CSS variables in `frontend/src/index.css`
