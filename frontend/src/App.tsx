// App.tsx – Root component; controls which screen is shown
import { useState, useEffect } from 'react';
import socket from './utils/socket';
import { Room, GameState, Player, AppScreen, ChatMessage } from './types';
import HomeScreen from './components/HomeScreen';
import LobbyScreen from './components/LobbyScreen';
import GameScreen from './components/GameScreen';
import GameOverScreen from './components/GameOverScreen';
import './App.css';

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('home');
  const [room, setRoom] = useState<Room | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<string>('');
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [currentWord, setCurrentWord] = useState<string>('');
  const [wordHint, setWordHint] = useState<string>('');
  const [wordOptions, setWordOptions] = useState<string[]>([]);
  const [leaderboard, setLeaderboard] = useState<Player[]>([]);
  const [winner, setWinner] = useState<Player | null>(null);

  const addMessage = (msg: Omit<ChatMessage, 'id'>) => {
    setMessages(prev => [...prev, { ...msg, id: Date.now().toString() + Math.random() }]);
  };

  useEffect(() => {
    // Connect the socket when the app mounts
    socket.connect();

    // ── Room Events ────────────────────────────────────────────
    socket.on('room_created', ({ room, playerId }) => {
      setRoom(room);
      setMyPlayerId(playerId);
      setScreen('lobby');
    });

    socket.on('room_joined', ({ room, playerId }) => {
      setRoom(room);
      setMyPlayerId(playerId);
      setScreen('lobby');
    });

    socket.on('player_joined', ({ players }) => {
      setRoom(prev => prev ? { ...prev, players } : prev);
      addMessage({ playerId: 'system', playerName: '', text: 'A new player joined!', isSystem: true });
    });

    socket.on('player_left', ({ playerName, players }) => {
      setRoom(prev => prev ? { ...prev, players } : prev);
      addMessage({ playerId: 'system', playerName: '', text: `${playerName} left the game.`, isSystem: true });
    });

    socket.on('host_changed', ({ newHostId }) => {
      setRoom(prev => prev ? { ...prev, hostId: newHostId } : prev);
    });

    // ── Game State ────────────────────────────────────────────
    socket.on('game_state', (state: GameState) => {
      setGameState(state);
      if (screen !== 'game') setScreen('game');
    });

    socket.on('round_start', ({ round, totalRounds, drawerId, wordOptions, drawTime }) => {
      setWordOptions(wordOptions); // Only populated for the drawer
      setCurrentWord('');
      setWordHint('');
      setMessages([]); // Clear chat for new round
      setScreen('game');
      addMessage({
        playerId: 'system',
        playerName: '',
        text: `Round ${round} of ${totalRounds} — Get ready!`,
        isSystem: true,
      });
    });

    socket.on('word_confirmed', ({ word }) => {
      // I am the drawer and the server confirmed my word choice
      setCurrentWord(word);
      setWordOptions([]);
    });

    socket.on('word_hint', ({ hint }) => {
      // I am a guesser, server sent blanks display
      setWordHint(hint);
    });

    socket.on('hint_update', ({ hint }) => {
      setWordHint(hint);
    });

    socket.on('timer_tick', ({ timeLeft }) => {
      setGameState(prev => prev ? { ...prev, timeLeft } : prev);
    });

    socket.on('round_end', ({ word, scores }) => {
      setCurrentWord(word); // Reveal the word to everyone
      setWordHint('');
      setWordOptions([]);
      addMessage({
        playerId: 'system',
        playerName: '',
        text: `⏱ The word was: "${word}"`,
        isSystem: true,
      });
      // Update scores
      setGameState(prev => prev ? { ...prev, players: scores, phase: 'round_end' } : prev);
    });

    socket.on('game_over', ({ winner, leaderboard }) => {
      setWinner(winner);
      setLeaderboard(leaderboard);
      setScreen('gameover');
    });

    // ── Chat & Guessing ───────────────────────────────────────
    socket.on('guess_result', ({ correct, playerName, points }) => {
      if (correct) {
        addMessage({
          playerId: 'system',
          playerName: '',
          text: `✅ ${playerName} guessed correctly! (+${points} pts)`,
          isSystem: true,
          isCorrect: true,
        });
        // Update player score in game state
        setGameState(prev => {
          if (!prev) return prev;
          return {
            ...prev,
            players: prev.players.map(p =>
              p.name === playerName ? { ...p, hasGuessedCorrectly: true } : p
            ),
          };
        });
      }
    });

    socket.on('chat_message', (msg) => {
      addMessage({ ...msg, isSystem: false });
    });

    // ── Error ─────────────────────────────────────────────────
    socket.on('error', ({ message }) => {
      alert(`Error: ${message}`);
    });

    return () => {
      socket.off('room_created');
      socket.off('room_joined');
      socket.off('player_joined');
      socket.off('player_left');
      socket.off('host_changed');
      socket.off('game_state');
      socket.off('round_start');
      socket.off('word_confirmed');
      socket.off('word_hint');
      socket.off('hint_update');
      socket.off('timer_tick');
      socket.off('round_end');
      socket.off('game_over');
      socket.off('guess_result');
      socket.off('chat_message');
      socket.off('error');
    };
  }, []);

  const handlePlayAgain = () => {
    setScreen('lobby');
    setGameState(null);
    setMessages([]);
    setCurrentWord('');
    setWordHint('');
    setLeaderboard([]);
    setWinner(null);
  };

  return (
    <div className="app">
      {screen === 'home' && <HomeScreen />}
      {screen === 'lobby' && room && (
        <LobbyScreen
          room={room}
          myPlayerId={myPlayerId}
        />
      )}
      {screen === 'game' && room && gameState && (
        <GameScreen
          room={room}
          gameState={gameState}
          myPlayerId={myPlayerId}
          messages={messages}
          currentWord={currentWord}
          wordHint={wordHint}
          wordOptions={wordOptions}
        />
      )}
      {screen === 'gameover' && (
        <GameOverScreen
          winner={winner}
          leaderboard={leaderboard}
          onPlayAgain={handlePlayAgain}
        />
      )}
    </div>
  );
}
