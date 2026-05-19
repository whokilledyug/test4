// =============================================================
// server.js – Main entry point for the Skribbl.io clone backend
// Sets up Express + Socket.IO and wires all game events
// =============================================================

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const Player = require('./classes/Player');
const Room = require('./classes/Room');

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);

// Create the Socket.IO server, allowing connections from the React dev server
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

// ── In-Memory Store ───────────────────────────────────────────
// rooms: Map<roomId, Room>
const rooms = new Map();

// ── REST API ──────────────────────────────────────────────────
app.get('/health', (req, res) => res.json({ status: 'ok' }));

// Check if a room exists (used before joining)
app.get('/room/:roomId', (req, res) => {
  const room = rooms.get(req.params.roomId.toUpperCase());
  if (!room) return res.status(404).json({ error: 'Room not found' });
  res.json({
    id: room.id,
    playerCount: room.getPlayerCount(),
    maxPlayers: room.settings.maxPlayers,
    status: room.status,
  });
});

// ── Socket.IO Connection Handler ──────────────────────────────
io.on('connection', (socket) => {
  console.log(`[+] Socket connected: ${socket.id}`);

  // ── CREATE ROOM ─────────────────────────────────────────────
  // Fired when a host clicks "Create Room"
  // Payload: { playerName, settings }
  socket.on('create_room', ({ playerName, settings }) => {
    const player = new Player(socket.id, playerName, null);
    player.isHost = true;

    const room = new Room(socket.id, settings, io);
    player.roomId = room.id;

    room.addPlayer(player);
    rooms.set(room.id, room);

    // Join the Socket.IO room (channel) with the room's ID
    socket.join(room.id);

    console.log(`[Room] Created ${room.id} by ${playerName}`);

    // Tell the creator their room info
    socket.emit('room_created', { room: room.toJSON(), playerId: socket.id });
  });

  // ── JOIN ROOM ────────────────────────────────────────────────
  // Fired when a player enters a room code and clicks "Join"
  // Payload: { roomId, playerName }
  socket.on('join_room', ({ roomId, playerName }) => {
    const room = rooms.get(roomId.toUpperCase());

    if (!room) {
      return socket.emit('error', { message: 'Room not found' });
    }
    if (room.isFull()) {
      return socket.emit('error', { message: 'Room is full' });
    }
    if (room.status === 'playing') {
      return socket.emit('error', { message: 'Game already in progress' });
    }

    const player = new Player(socket.id, playerName, room.id);
    room.addPlayer(player);
    socket.join(room.id);

    console.log(`[Room] ${playerName} joined ${room.id}`);

    // Tell the new player the current room state
    socket.emit('room_joined', { room: room.toJSON(), playerId: socket.id });

    // Tell everyone else someone new arrived
    room.broadcastExcept(socket.id, 'player_joined', {
      player: player.toJSON(),
      players: room.getPlayersArray().map(p => p.toJSON()),
    });
  });

  // ── START GAME ───────────────────────────────────────────────
  // Only the host can fire this; payload: {}
  socket.on('start_game', () => {
    const room = findRoomBySocket(socket.id);
    if (!room) return;

    const player = room.getPlayer(socket.id);
    if (!player || !player.isHost) {
      return socket.emit('error', { message: 'Only the host can start the game' });
    }
    if (room.getPlayerCount() < 2) {
      return socket.emit('error', { message: 'Need at least 2 players to start' });
    }

    room.startGame();
    console.log(`[Game] Started in room ${room.id}`);

    // Kick off the first round
    startNewRound(room);
  });

  // ── WORD CHOSEN ──────────────────────────────────────────────
  // Drawer picked one of the word options
  // Payload: { word }
  socket.on('word_chosen', ({ word }) => {
    const room = findRoomBySocket(socket.id);
    if (!room || !room.game) return;

    const game = room.game;
    const drawer = game.getCurrentDrawer();

    // Security check: only the current drawer can choose
    if (drawer.id !== socket.id) return;
    if (!game.wordOptions.includes(word)) return; // Must be one of the offered words

    game.setChosenWord(word);

    // Tell the drawer the full word
    room.sendTo(drawer.id, 'word_confirmed', { word });

    // Tell everyone else the word length as blanks: e.g. "_ _ _ _"
    const hintDisplay = game.getHintString(0);
    room.broadcastExcept(drawer.id, 'word_hint', {
      hint: hintDisplay,
      wordLength: word.length,
    });

    // Broadcast game state so all UIs update
    broadcastGameState(room);

    // Start the draw timer
    startDrawTimer(room);
  });

  // ── DRAWING EVENTS ───────────────────────────────────────────
  // These three events capture the path of a single brush stroke.
  // draw_start → draw_move (many times) → draw_end

  // Payload: { x, y, color, size, tool }
  socket.on('draw_start', (data) => {
    const room = findRoomBySocket(socket.id);
    if (!room || !room.game) return;
    if (room.game.getCurrentDrawer().id !== socket.id) return; // Only drawer can draw

    // Save to history so late-joiners can replay the drawing
    room.canvasHistory.push({ type: 'start', ...data });

    // Forward to all OTHER clients in the room (not back to drawer)
    room.broadcastExcept(socket.id, 'draw_data', { type: 'start', ...data });
  });

  // Payload: { x, y }
  socket.on('draw_move', (data) => {
    const room = findRoomBySocket(socket.id);
    if (!room || !room.game) return;
    if (room.game.getCurrentDrawer().id !== socket.id) return;

    room.canvasHistory.push({ type: 'move', ...data });
    room.broadcastExcept(socket.id, 'draw_data', { type: 'move', ...data });
  });

  // Payload: {}
  socket.on('draw_end', () => {
    const room = findRoomBySocket(socket.id);
    if (!room || !room.game) return;
    if (room.game.getCurrentDrawer().id !== socket.id) return;

    room.canvasHistory.push({ type: 'end' });
    room.broadcastExcept(socket.id, 'draw_data', { type: 'end' });
  });

  // ── CANVAS CLEAR ─────────────────────────────────────────────
  socket.on('canvas_clear', () => {
    const room = findRoomBySocket(socket.id);
    if (!room || !room.game) return;
    if (room.game.getCurrentDrawer().id !== socket.id) return;

    room.clearCanvasHistory();
    room.broadcast('canvas_cleared', {});
  });

  // ── DRAW UNDO ────────────────────────────────────────────────
  socket.on('draw_undo', () => {
    const room = findRoomBySocket(socket.id);
    if (!room || !room.game) return;
    if (room.game.getCurrentDrawer().id !== socket.id) return;

    room.undoLastStroke();
    // Tell all clients to repaint from the remaining history
    room.broadcast('canvas_replay', { history: room.canvasHistory });
  });

  // ── GUESS ────────────────────────────────────────────────────
  // Payload: { text }
  socket.on('guess', ({ text }) => {
    const room = findRoomBySocket(socket.id);
    if (!room || !room.game) return;

    const game = room.game;
    const player = room.getPlayer(socket.id);
    if (!player) return;

    // Drawer cannot guess their own word
    if (game.getCurrentDrawer().id === socket.id) return;

    // Don't let them guess again if already correct
    if (player.hasGuessedCorrectly) return;

    // Only allow guessing during the drawing phase
    if (game.phase !== 'drawing') return;

    // ── Word-Matching Logic ──────────────────────────────────
    // checkGuess() normalizes both strings:
    //   1. trim() removes leading/trailing spaces
    //   2. toLowerCase() makes it case-insensitive
    //   "Elephant", " elephant ", "ELEPHANT" all match "elephant"
    const isCorrect = game.checkGuess(text);

    if (isCorrect) {
      const points = game.calculatePoints();
      player.addPoints(points);
      player.hasGuessedCorrectly = true;

      // Drawer also gets points when someone guesses correctly
      const drawer = game.getCurrentDrawer();
      drawer.addPoints(game.getDrawerPoints());

      // Announce to everyone (but don't reveal the word in the message)
      room.broadcast('guess_result', {
        correct: true,
        playerId: player.id,
        playerName: player.name,
        points,
      });

      // If everyone has guessed, end the round early
      if (game.allPlayersGuessed()) {
        endRound(room);
      }
    } else {
      // Wrong guess — broadcast as a chat message so everyone sees it
      // The guesser sees their message; others see it as a chat
      room.broadcast('chat_message', {
        playerId: player.id,
        playerName: player.name,
        text,
        isGuess: true,
      });
    }
  });

  // ── CHAT ─────────────────────────────────────────────────────
  // General chat (not a guess attempt)
  // Payload: { text }
  socket.on('chat', ({ text }) => {
    const room = findRoomBySocket(socket.id);
    if (!room) return;

    const player = room.getPlayer(socket.id);
    if (!player) return;

    room.broadcast('chat_message', {
      playerId: player.id,
      playerName: player.name,
      text,
      isGuess: false,
    });
  });

  // ── DISCONNECT ───────────────────────────────────────────────
  socket.on('disconnect', () => {
    console.log(`[-] Socket disconnected: ${socket.id}`);

    const room = findRoomBySocket(socket.id);
    if (!room) return;

    const player = room.getPlayer(socket.id);
    room.removePlayer(socket.id);

    room.broadcast('player_left', {
      playerId: socket.id,
      playerName: player?.name,
      players: room.getPlayersArray().map(p => p.toJSON()),
    });

    // Clean up empty rooms
    if (room.getPlayerCount() === 0) {
      if (room.game?.timer) clearInterval(room.game.timer);
      rooms.delete(room.id);
      console.log(`[Room] Deleted empty room ${room.id}`);
      return;
    }

    // If host left, assign a new host
    if (player?.isHost && room.getPlayerCount() > 0) {
      const newHost = room.getPlayersArray()[0];
      newHost.isHost = true;
      room.hostId = newHost.id;
      room.broadcast('host_changed', { newHostId: newHost.id });
    }

    // If the drawer disconnected mid-game, end the round
    if (room.game && room.game.getCurrentDrawer()?.id === socket.id) {
      endRound(room);
    }
  });
});

// ── Helper Functions ──────────────────────────────────────────

// Look up which room a socket belongs to
function findRoomBySocket(socketId) {
  for (const room of rooms.values()) {
    if (room.players.has(socketId)) return room;
  }
  return null;
}

// Broadcast the full game state to all players in a room
function broadcastGameState(room) {
  const game = room.game;
  if (!game) return;

  const drawer = game.getCurrentDrawer();

  room.broadcast('game_state', {
    phase: game.phase,
    round: game.currentRound,
    totalRounds: game.totalRounds,
    drawerId: drawer?.id,
    drawerName: drawer?.name,
    timeLeft: game.timeLeft,
    players: room.getPlayersArray().map(p => p.toJSON()),
  });
}

// Start a new round: pick drawer, send word options
function startNewRound(room) {
  const game = room.game;
  if (!game) return;

  game.phase = 'word_select';
  game.currentWord = null;
  game.timeLeft = room.settings.drawTime;
  game.resetPlayersForRound();
  room.clearCanvasHistory();

  // Tell everyone the canvas is cleared for the new round
  room.broadcast('canvas_cleared', {});

  const drawer = game.getCurrentDrawer();
  const wordOptions = game.getWordOptions();

  // Send word choices ONLY to the drawer
  room.sendTo(drawer.id, 'round_start', {
    round: game.currentRound,
    totalRounds: game.totalRounds,
    drawerId: drawer.id,
    wordOptions,               // Only the drawer sees these
    drawTime: room.settings.drawTime,
  });

  // Tell everyone else who is drawing (but not the word options)
  room.broadcastExcept(drawer.id, 'round_start', {
    round: game.currentRound,
    totalRounds: game.totalRounds,
    drawerId: drawer.id,
    wordOptions: [],           // Hidden from guessers
    drawTime: room.settings.drawTime,
  });

  broadcastGameState(room);

  // Auto-pick a word after 15 seconds if drawer hasn't chosen
  game._wordSelectTimeout = setTimeout(() => {
    if (game.phase === 'word_select') {
      const autoWord = wordOptions[0];
      game.setChosenWord(autoWord);
      room.sendTo(drawer.id, 'word_confirmed', { word: autoWord });
      room.broadcastExcept(drawer.id, 'word_hint', {
        hint: game.getHintString(0),
        wordLength: autoWord.length,
      });
      broadcastGameState(room);
      startDrawTimer(room);
    }
  }, 15000);
}

// Start the countdown timer for the drawing phase
function startDrawTimer(room) {
  const game = room.game;
  if (!game) return;

  game.timeLeft = room.settings.drawTime;

  // How often to reveal a hint letter (spread across draw time)
  const hintInterval = Math.floor(room.settings.drawTime / 4);
  let hintsGiven = 0;

  game.timer = setInterval(() => {
    game.timeLeft--;

    // Reveal a hint letter every hintInterval seconds
    if (game.timeLeft % hintInterval === 0 && hintsGiven < 3 && game.timeLeft > 0) {
      hintsGiven++;
      game.hintsRevealed = hintsGiven;
      const hint = game.getHintString(hintsGiven);
      const drawer = game.getCurrentDrawer();
      room.broadcastExcept(drawer.id, 'hint_update', { hint });
    }

    // Broadcast timer tick to all clients
    room.broadcast('timer_tick', { timeLeft: game.timeLeft });

    // Time's up → end the round
    if (game.timeLeft <= 0) {
      clearInterval(game.timer);
      endRound(room);
    }
  }, 1000);
}

// End the current round and either start the next or end the game
function endRound(room) {
  const game = room.game;
  if (!game) return;

  // Stop any running timers
  clearInterval(game.timer);
  clearTimeout(game._wordSelectTimeout);
  game.phase = 'round_end';

  const drawer = game.getCurrentDrawer();

  // Reveal the word to everyone
  room.broadcast('round_end', {
    word: game.currentWord,
    scores: room.getPlayersArray().map(p => p.toJSON()),
    drawerId: drawer?.id,
  });

  // Wait 4 seconds before moving on (so players can see the scores)
  setTimeout(() => {
    const hasMoreTurns = game.advanceTurn();

    if (!hasMoreTurns) {
      // ── Game Over ──
      room.status = 'lobby';
      room.broadcast('game_over', {
        winner: game.getWinner(),
        leaderboard: game.getLeaderboard(),
      });
    } else {
      // ── Next Round ──
      startNewRound(room);
    }
  }, 4000);
}

// ── Start Server ──────────────────────────────────────────────
const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`🎨 Skribbl clone server running on port ${PORT}`);
});
