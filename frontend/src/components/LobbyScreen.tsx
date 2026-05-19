// components/LobbyScreen.tsx
// Waiting room: shows players, room code to share, host can start game.

import socket from '../utils/socket';
import { Room } from '../types';

interface Props {
  room: Room;
  myPlayerId: string;
}

export default function LobbyScreen({ room, myPlayerId }: Props) {
  const isHost = room.hostId === myPlayerId;
  const canStart = room.players.length >= 2;
  const shareLink = `${window.location.origin}?room=${room.id}`;

  const handleStart = () => {
    socket.emit('start_game');
  };

  const copyCode = () => {
    navigator.clipboard.writeText(room.id);
    alert('Room code copied!');
  };

  return (
    <div className="lobby-screen">
      <div className="lobby-header">
        <h1 className="logo">🎨 skribbl</h1>
        <div className="room-code-box" onClick={copyCode} title="Click to copy">
          <span className="room-code-label">Room Code</span>
          <span className="room-code">{room.id}</span>
          <span className="copy-hint">📋 Click to copy</span>
        </div>
      </div>

      <div className="lobby-main">
        <div className="lobby-left">
          <h2>Players ({room.players.length}/{room.settings.maxPlayers})</h2>
          <ul className="player-list">
            {room.players.map(player => (
              <li key={player.id} className={`player-item ${player.id === myPlayerId ? 'me' : ''}`}>
                <span className="player-avatar">
                  {player.name.charAt(0).toUpperCase()}
                </span>
                <span className="player-name">{player.name}</span>
                {player.isHost && <span className="host-badge">👑 Host</span>}
                {player.id === myPlayerId && <span className="you-badge">You</span>}
              </li>
            ))}
          </ul>
        </div>

        <div className="lobby-right">
          <div className="settings-preview">
            <h2>Game Settings</h2>
            <div className="settings-list">
              <SettingRow label="Rounds" value={room.settings.rounds} />
              <SettingRow label="Draw Time" value={`${room.settings.drawTime}s`} />
              <SettingRow label="Max Players" value={room.settings.maxPlayers} />
              <SettingRow label="Word Choices" value={room.settings.wordCount} />
            </div>
          </div>

          <div className="invite-box">
            <p>Share this link to invite friends:</p>
            <input className="share-link-input" readOnly value={shareLink} onClick={e => (e.target as HTMLInputElement).select()} />
          </div>

          {isHost ? (
            <button
              className={`btn-primary btn-big start-btn ${!canStart ? 'disabled' : ''}`}
              onClick={handleStart}
              disabled={!canStart}
            >
              {canStart ? '🎮 Start Game!' : '⏳ Waiting for players...'}
            </button>
          ) : (
            <div className="waiting-msg">
              <div className="spinner" />
              Waiting for the host to start...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SettingRow({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="setting-row">
      <span className="setting-key">{label}</span>
      <span className="setting-val">{value}</span>
    </div>
  );
}
