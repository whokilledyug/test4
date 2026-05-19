// types/index.ts – All shared TypeScript types for the frontend

export interface Player {
  id: string;
  name: string;
  score: number;
  isHost: boolean;
  hasGuessedCorrectly: boolean;
}

export interface RoomSettings {
  maxPlayers: number;
  rounds: number;
  drawTime: number;
  wordCount: number;
}

export interface Room {
  id: string;
  hostId: string;
  settings: RoomSettings;
  players: Player[];
  status: 'lobby' | 'playing';
}

export interface GameState {
  phase: 'lobby' | 'word_select' | 'drawing' | 'round_end' | 'game_over';
  round: number;
  totalRounds: number;
  drawerId: string;
  drawerName: string;
  timeLeft: number;
  players: Player[];
}

export interface ChatMessage {
  id: string;
  playerId: string;
  playerName: string;
  text: string;
  isGuess?: boolean;
  isSystem?: boolean;
  isCorrect?: boolean;
}

// Drawing stroke data passed via Socket.IO
export interface DrawData {
  type: 'start' | 'move' | 'end';
  x?: number;
  y?: number;
  color?: string;
  size?: number;
  tool?: 'brush' | 'eraser';
}

// App-level "screen" state
export type AppScreen = 'home' | 'lobby' | 'game' | 'gameover';
