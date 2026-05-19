// components/GameScreen.tsx
// The main game view: canvas, chat, scoreboard, word display, timer.

import { useState } from 'react';
import socket from '../utils/socket';
import { Room, GameState, ChatMessage } from '../types';
import Canvas from './Canvas';
import Chat from './Chat';

interface Props {
  room: Room;
  gameState: GameState;
  myPlayerId: string;
  messages: ChatMessage[];
  currentWord: string;
  wordHint: string;
  wordOptions: string[];
}

export default function GameScreen({
  room, gameState, myPlayerId, messages, currentWord, wordHint, wordOptions,
}: Props) {
  const isDrawer = gameState.drawerId === myPlayerId;
  const myPlayer = gameState.players.find(p => p.id === myPlayerId);
  const hasGuessedCorrectly = myPlayer?.hasGuessedCorrectly ?? false;

  const timerPercent = Math.round((gameState.timeLeft / room.settings.drawTime) * 100);
  const timerColor = timerPercent > 50 ? '#22c55e' : timerPercent > 25 ? '#f59e0b' : '#ef4444';

  const handleWordChoice = (word: string) => {
    socket.emit('word_chosen', { word });
  };

  return (
    <div className="game-screen">
      {/* ── Top Bar ── */}
      <div className="game-topbar">
        <div className="round-info">
          Round <strong>{gameState.round}</strong> / {gameState.totalRounds}
        </div>

        {/* Word display */}
        <div className="word-display">
          {isDrawer && currentWord ? (
            <span className="word-reveal drawer-word">✏️ Draw: <strong>{currentWord}</strong></span>
          ) : currentWord ? (
            // Round ended — reveal word to guessers
            <span className="word-reveal revealed">The word was: <strong>{currentWord}</strong></span>
          ) : wordHint ? (
            <span className="word-hint">{wordHint}</span>
          ) : isDrawer ? (
            <span className="word-hint muted">Pick a word below...</span>
          ) : (
            <span className="word-hint muted">Waiting for drawer...</span>
          )}
        </div>

        {/* Timer */}
        <div className="timer-box">
          <div className="timer-circle" style={{ '--color': timerColor } as React.CSSProperties}>
            <span className="timer-value">{gameState.timeLeft}</span>
          </div>
        </div>
      </div>

      {/* ── Word Selection Overlay (drawer only) ── */}
      {isDrawer && wordOptions.length > 0 && !currentWord && (
        <div className="word-overlay">
          <div className="word-picker">
            <h2>Choose your word!</h2>
            <div className="word-options">
              {wordOptions.map(word => (
                <button
                  key={word}
                  className="word-option-btn"
                  onClick={() => handleWordChoice(word)}
                >
                  {word}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Main Game Area ── */}
      <div className="game-main">
        {/* Left: Scoreboard */}
        <div className="scoreboard-panel">
          <h3>Players</h3>
          <ul className="score-list">
            {[...gameState.players]
              .sort((a, b) => b.score - a.score)
              .map(p => (
                <li
                  key={p.id}
                  className={`score-item ${p.id === myPlayerId ? 'me' : ''} ${p.hasGuessedCorrectly ? 'guessed' : ''} ${p.id === gameState.drawerId ? 'drawing' : ''}`}
                >
                  <span className="score-avatar">{p.name.charAt(0).toUpperCase()}</span>
                  <div className="score-info">
                    <span className="score-name">
                      {p.name}
                      {p.id === gameState.drawerId && ' ✏️'}
                      {p.hasGuessedCorrectly && ' ✅'}
                    </span>
                    <span className="score-pts">{p.score} pts</span>
                  </div>
                </li>
              ))}
          </ul>
        </div>

        {/* Center: Canvas */}
        <div className="canvas-area">
          <div className="drawer-label">
            {isDrawer ? '🎨 You are drawing!' : `🎨 ${gameState.drawerName} is drawing`}
          </div>
          <Canvas isDrawer={isDrawer} />
        </div>

        {/* Right: Chat */}
        <Chat
          messages={messages}
          myPlayerId={myPlayerId}
          isDrawer={isDrawer}
          gamePhase={gameState.phase}
          hasGuessedCorrectly={hasGuessedCorrectly}
        />
      </div>
    </div>
  );
}
