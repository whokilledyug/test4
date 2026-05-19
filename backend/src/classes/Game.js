// =============================================================
// Game.js – Manages all game logic for a single room session
// Handles: rounds, turn order, word selection, scoring, timers
// =============================================================

const WORDS = require('../data/words');

class Game {
  /**
   * @param {object} settings - Room settings from the host
   * @param {Player[]} players - Array of Player instances
   */
  constructor(settings, players) {
    this.settings = settings;   // { maxPlayers, rounds, drawTime, wordCount }
    this.players = [...players]; // Copy of players at game start

    this.currentRound = 0;          // Which round we're on (1-indexed)
    this.totalRounds = settings.rounds;
    this.currentDrawerIndex = 0;    // Index into this.players for who draws
    this.currentWord = null;        // The actual word being drawn this turn
    this.wordOptions = [];           // Words the drawer can choose from
    this.phase = 'lobby';           // lobby | word_select | drawing | round_end | game_over
    this.timer = null;              // Stores the setInterval reference
    this.timeLeft = settings.drawTime;
    this.hintsRevealed = 0;         // How many letters have been revealed
    this.hintInterval = null;

    // Track which words we've already used to avoid repeats
    this._usedWords = new Set();
  }

  // ── Word Helpers ─────────────────────────────────────────────

  // Pick N random words from the word list, avoiding repeats
  getWordOptions() {
    const count = this.settings.wordCount || 3;
    const available = WORDS.filter(w => !this._usedWords.has(w));

    // If we've used them all, reset the used set
    if (available.length < count) this._usedWords.clear();

    const shuffled = available.sort(() => Math.random() - 0.5);
    this.wordOptions = shuffled.slice(0, count);
    return this.wordOptions;
  }

  // Called when drawer picks a word
  setChosenWord(word) {
    this.currentWord = word;
    this._usedWords.add(word);
    this.hintsRevealed = 0;
    this.phase = 'drawing';
  }

  // Build the hint string: reveal some letters, hide rest with underscores
  // e.g. "elephant" with 2 hints → "_ _ _ p _ _ n _"
  getHintString(revealCount = 0) {
    if (!this.currentWord) return '';

    const letters = this.currentWord.split('');
    // Always reveal spaces; choose random indices to reveal
    const revealableIndices = letters
      .map((l, i) => (l !== ' ' ? i : null))
      .filter(i => i !== null);

    // Deterministically pick which indices are revealed (first N of a seeded shuffle)
    const toReveal = new Set(revealableIndices.slice(0, revealCount));

    return letters
      .map((l, i) => {
        if (l === ' ') return '  '; // preserve spaces
        if (toReveal.has(i)) return l;
        return '_';
      })
      .join(' ');
  }

  // ── Guess Validation ─────────────────────────────────────────

  /**
   * Check if a player's guess matches the current word.
   * - Case-insensitive
   * - Leading/trailing whitespace trimmed
   * - Returns true/false
   */
  checkGuess(text) {
    if (!this.currentWord) return false;
    const normalizedGuess = text.trim().toLowerCase();
    const normalizedWord  = this.currentWord.trim().toLowerCase();
    return normalizedGuess === normalizedWord;
  }

  /**
   * Calculate points awarded for a correct guess.
   * Earlier guesses (more time left) earn more points.
   * Base: 500 pts. Bonus proportional to time remaining.
   */
  calculatePoints() {
    const timeRatio = this.timeLeft / this.settings.drawTime;
    return Math.round(200 + 300 * timeRatio); // Range: 200–500
  }

  // Points given to the drawer when someone guesses correctly
  getDrawerPoints() {
    return 50;
  }

  // ── Turn & Round Management ───────────────────────────────────

  // Get the Player object for the current drawer
  getCurrentDrawer() {
    return this.players[this.currentDrawerIndex];
  }

  // Move to the next drawer; wrap around when we hit the end of players
  // Returns true if a new round started, false if game is over
  advanceTurn() {
    this.currentDrawerIndex++;

    // If we've gone through all players, that was one full round
    if (this.currentDrawerIndex >= this.players.length) {
      this.currentDrawerIndex = 0;
      this.currentRound++;
    }

    // Check if all rounds are complete
    if (this.currentRound > this.totalRounds) {
      this.phase = 'game_over';
      return false; // Game is over
    }

    return true; // More turns left
  }

  // Reset per-round state for all players
  resetPlayersForRound() {
    this.players.forEach(p => p.resetRoundState());
  }

  // Count how many non-drawer players have guessed correctly
  countCorrectGuesses() {
    const drawer = this.getCurrentDrawer();
    return this.players.filter(
      p => p.id !== drawer.id && p.hasGuessedCorrectly
    ).length;
  }

  // Check if everyone (except drawer) has guessed correctly
  allPlayersGuessed() {
    const drawer = this.getCurrentDrawer();
    const guessers = this.players.filter(p => p.id !== drawer.id);
    return guessers.length > 0 && guessers.every(p => p.hasGuessedCorrectly);
  }

  // ── Leaderboard ───────────────────────────────────────────────

  // Returns players sorted by score, highest first
  getLeaderboard() {
    return [...this.players]
      .sort((a, b) => b.score - a.score)
      .map(p => p.toJSON());
  }

  // The player with the highest score
  getWinner() {
    return this.getLeaderboard()[0];
  }
}

module.exports = Game;
