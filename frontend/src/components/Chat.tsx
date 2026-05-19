// components/Chat.tsx
// Displays chat messages and the guess/chat input box.
// When a player types a message during the drawing phase,
// it's sent as a 'guess' event. Otherwise it's a 'chat'.

import { useState, useRef, useEffect } from 'react';
import socket from '../utils/socket';
import { ChatMessage } from '../types';

interface Props {
  messages: ChatMessage[];
  myPlayerId: string;
  isDrawer: boolean;
  gamePhase: string;
  hasGuessedCorrectly: boolean;
}

export default function Chat({ messages, myPlayerId, isDrawer, gamePhase, hasGuessedCorrectly }: Props) {
  const [inputText, setInputText] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to the bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = () => {
    const text = inputText.trim();
    if (!text) return;

    // During the drawing phase, non-drawers send a 'guess' event.
    // The server checks it against the current word.
    // During other phases (or for drawers), send a plain 'chat'.
    if (gamePhase === 'drawing' && !isDrawer && !hasGuessedCorrectly) {
      socket.emit('guess', { text });
    } else {
      socket.emit('chat', { text });
    }

    setInputText('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSend();
  };

  const inputDisabled = isDrawer || hasGuessedCorrectly;

  return (
    <div className="chat-panel">
      <div className="chat-header">
        💬 Chat & Guesses
      </div>

      <div className="chat-messages">
        {messages.map(msg => (
          <ChatLine key={msg.id} msg={msg} myPlayerId={myPlayerId} />
        ))}
        <div ref={messagesEndRef} />
      </div>

      <div className="chat-input-row">
        <input
          className="chat-input"
          type="text"
          placeholder={
            isDrawer ? "You are drawing..." :
            hasGuessedCorrectly ? "You guessed it! 🎉" :
            "Type your guess..."
          }
          value={inputText}
          onChange={e => setInputText(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={inputDisabled}
          maxLength={60}
        />
        <button
          className="chat-send-btn"
          onClick={handleSend}
          disabled={inputDisabled}
        >
          ➤
        </button>
      </div>
    </div>
  );
}

function ChatLine({ msg, myPlayerId }: { msg: ChatMessage; myPlayerId: string }) {
  if (msg.isSystem) {
    return (
      <div className={`chat-line system ${msg.isCorrect ? 'correct' : ''}`}>
        {msg.text}
      </div>
    );
  }

  const isMe = msg.playerId === myPlayerId;

  return (
    <div className={`chat-line ${isMe ? 'mine' : ''}`}>
      <span className="chat-author">{isMe ? 'You' : msg.playerName}:</span>
      <span className="chat-text">{msg.text}</span>
    </div>
  );
}
