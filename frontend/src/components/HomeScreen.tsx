// components/HomeScreen.tsx
// The landing page: enter name, create a room, or join one with a code.

import { useState } from 'react';
import socket from '../utils/socket';
import { RoomSettings } from '../types';

export default function HomeScreen() {
  const [playerName, setPlayerName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [tab, setTab] = useState<'create' | 'join'>('create');
  const [settings, setSettings] = useState<RoomSettings>({
    maxPlayers: 8,
    rounds: 3,
    drawTime: 80,
    wordCount: 3,
  });

  const handleCreate = () => {
    if (!playerName.trim()) return alert('Please enter your name!');
    // Emit create_room to the server with host's name and chosen settings
    socket.emit('create_room', { playerName: playerName.trim(), settings });
  };

  const handleJoin = () => {
    if (!playerName.trim()) return alert('Please enter your name!');
    if (!joinCode.trim()) return alert('Please enter a room code!');
    // Emit join_room with the room code (converted to uppercase to match server)
    socket.emit('join_room', { roomId: joinCode.trim().toUpperCase(), playerName: playerName.trim() });
  };

  return (
    <div className="home-screen">
      <div className="home-hero">
        <h1 className="logo">🎨 skribbl</h1>
        <p className="tagline">Draw, Guess, Laugh — with friends!</p>
      </div>

      <div className="home-card">
        {/* Name input — always visible */}
        <div className="form-group">
          <label>Your Name</label>
          <input
            className="input"
            type="text"
            placeholder="Enter your nickname..."
            maxLength={20}
            value={playerName}
            onChange={e => setPlayerName(e.target.value)}
          />
        </div>

        {/* Tab switcher */}
        <div className="tab-row">
          <button
            className={`tab-btn ${tab === 'create' ? 'active' : ''}`}
            onClick={() => setTab('create')}
          >
            Create Room
          </button>
          <button
            className={`tab-btn ${tab === 'join' ? 'active' : ''}`}
            onClick={() => setTab('join')}
          >
            Join Room
          </button>
        </div>

        {/* CREATE tab */}
        {tab === 'create' && (
          <div className="settings-form">
            <div className="settings-grid">
              <SettingSlider
                label="Max Players"
                value={settings.maxPlayers}
                min={2} max={20}
                onChange={v => setSettings(s => ({ ...s, maxPlayers: v }))}
              />
              <SettingSlider
                label="Rounds"
                value={settings.rounds}
                min={2} max={10}
                onChange={v => setSettings(s => ({ ...s, rounds: v }))}
              />
              <SettingSlider
                label="Draw Time (s)"
                value={settings.drawTime}
                min={15} max={240} step={5}
                onChange={v => setSettings(s => ({ ...s, drawTime: v }))}
              />
              <SettingSlider
                label="Word Choices"
                value={settings.wordCount}
                min={1} max={5}
                onChange={v => setSettings(s => ({ ...s, wordCount: v }))}
              />
            </div>
            <button className="btn-primary btn-big" onClick={handleCreate}>
              🚀 Create Room
            </button>
          </div>
        )}

        {/* JOIN tab */}
        {tab === 'join' && (
          <div className="join-form">
            <div className="form-group">
              <label>Room Code</label>
              <input
                className="input input-code"
                type="text"
                placeholder="e.g. A3F9BC"
                maxLength={6}
                value={joinCode}
                onChange={e => setJoinCode(e.target.value.toUpperCase())}
              />
            </div>
            <button className="btn-primary btn-big" onClick={handleJoin}>
              🎮 Join Room
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// Reusable slider component for room settings
function SettingSlider({
  label, value, min, max, step = 1, onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="setting-item">
      <div className="setting-label">
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={e => onChange(Number(e.target.value))}
        className="slider"
      />
    </div>
  );
}
