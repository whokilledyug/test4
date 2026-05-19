// =============================================================
// Player.js – Represents a single connected player
// Each socket connection gets its own Player instance
// =============================================================

class Player {
  /**
   * @param {string} id       - Socket ID (unique per connection)
   * @param {string} name     - Display name chosen by the user
   * @param {string} roomId   - The room this player belongs to
   */
  constructor(id, name, roomId) {
    this.id = id;           // Unique socket ID
    this.name = name;       // Player's display name
    this.roomId = roomId;   // Which room they're in
    this.score = 0;         // Total accumulated score
    this.isHost = false;    // True if this player created the room
    this.hasGuessedCorrectly = false; // Resets each round
    this.isConnected = true;
  }

  // Award points to this player for a correct guess
  addPoints(points) {
    this.score += points;
  }

  // Reset guess status at the start of each round
  resetRoundState() {
    this.hasGuessedCorrectly = false;
  }

  // Serialize to a plain object for sending over the socket
  toJSON() {
    return {
      id: this.id,
      name: this.name,
      score: this.score,
      isHost: this.isHost,
      hasGuessedCorrectly: this.hasGuessedCorrectly,
    };
  }
}

module.exports = Player;
