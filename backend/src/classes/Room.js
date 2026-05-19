// =============================================================
// Room.js – Manages a single game room
// Handles: player management, game lifecycle, broadcasting
// =============================================================

const { v4: uuidv4 } = require('uuid');
const Game = require('./Game');

class Room {
  /**
   * @param {string} hostId   - Socket ID of the host
   * @param {object} settings - Game settings chosen by the host
   * @param {SocketIO.Server} io - The Socket.IO server instance (for broadcasting)
   */
  constructor(hostId, settings, io) {
    this.id = uuidv4().slice(0, 6).toUpperCase(); // Short room code e.g. "A3F9BC"
    this.hostId = hostId;
    this.io = io;         // We store the io instance so Room can broadcast itself
    this.settings = {
      maxPlayers: settings.maxPlayers || 8,
      rounds: settings.rounds || 3,
      drawTime: settings.drawTime || 80,
      wordCount: settings.wordCount || 3,
    };

    this.players = new Map();  // Map<socketId, Player>
    this.game = null;           // Set when game starts
    this.status = 'lobby';      // 'lobby' | 'playing'

    // Store canvas strokes so late-joiners can see the current drawing
    this.canvasHistory = [];
  }

  // ── Player Management ─────────────────────────────────────────

  addPlayer(player) {
    this.players.set(player.id, player);
  }

  removePlayer(socketId) {
    this.players.delete(socketId);
  }

  getPlayer(socketId) {
    return this.players.get(socketId);
  }

  getPlayersArray() {
    return Array.from(this.players.values());
  }

  getPlayerCount() {
    return this.players.size;
  }

  isFull() {
    return this.players.size >= this.settings.maxPlayers;
  }

  // ── Broadcasting Helpers ──────────────────────────────────────

  // Send an event to everyone in this room
  broadcast(event, data) {
    this.io.to(this.id).emit(event, data);
  }

  // Send an event to everyone EXCEPT one socket
  broadcastExcept(excludeSocketId, event, data) {
    this.io.to(this.id).except(excludeSocketId).emit(event, data);
  }

  // Send an event to a single socket
  sendTo(socketId, event, data) {
    this.io.to(socketId).emit(event, data);
  }

  // ── Game Lifecycle ────────────────────────────────────────────

  startGame() {
    this.status = 'playing';
    this.canvasHistory = []; // Clear canvas for new game
    this.game = new Game(this.settings, this.getPlayersArray());
    this.game.currentRound = 1;
    this.game.phase = 'playing';
  }

  // Clear stored canvas strokes (on clear canvas or new round)
  clearCanvasHistory() {
    this.canvasHistory = [];
  }

  // Undo the last stroke (remove all segments of the last draw_start..draw_end group)
  undoLastStroke() {
    // Find the last 'start' event index
    let lastStartIdx = -1;
    for (let i = this.canvasHistory.length - 1; i >= 0; i--) {
      if (this.canvasHistory[i].type === 'start') {
        lastStartIdx = i;
        break;
      }
    }
    if (lastStartIdx !== -1) {
      this.canvasHistory = this.canvasHistory.slice(0, lastStartIdx);
    }
  }

  // Serialize room for client consumption
  toJSON() {
    return {
      id: this.id,
      hostId: this.hostId,
      settings: this.settings,
      players: this.getPlayersArray().map(p => p.toJSON()),
      status: this.status,
    };
  }
}

module.exports = Room;
