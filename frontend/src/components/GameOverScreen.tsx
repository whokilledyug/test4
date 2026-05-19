// components/GameOverScreen.tsx
// Shown at the end of all rounds — displays winner and final leaderboard.

import { Player } from '../types';

interface Props {
  winner: Player | null;
  leaderboard: Player[];
  onPlayAgain: () => void;
}

const MEDALS = ['🥇', '🥈', '🥉'];

export default function GameOverScreen({ winner, leaderboard, onPlayAgain }: Props) {
  return (
    <div className="gameover-screen">
      <div className="gameover-card">
        <div className="confetti-area">🎊 🎉 🎊</div>

        <h1 className="gameover-title">Game Over!</h1>

        {winner && (
          <div className="winner-box">
            <div className="winner-avatar">{winner.name.charAt(0).toUpperCase()}</div>
            <div className="winner-info">
              <span className="winner-label">🏆 Winner</span>
              <span className="winner-name">{winner.name}</span>
              <span className="winner-score">{winner.score} points</span>
            </div>
          </div>
        )}

        <div className="final-leaderboard">
          <h2>Final Scores</h2>
          <ul className="leaderboard-list">
            {leaderboard.map((player, index) => (
              <li key={player.id} className={`lb-item rank-${index + 1}`}>
                <span className="lb-rank">{MEDALS[index] || `#${index + 1}`}</span>
                <span className="lb-avatar">{player.name.charAt(0).toUpperCase()}</span>
                <span className="lb-name">{player.name}</span>
                <span className="lb-score">{player.score} pts</span>
              </li>
            ))}
          </ul>
        </div>

        <button className="btn-primary btn-big" onClick={onPlayAgain}>
          🔄 Play Again
        </button>
      </div>
    </div>
  );
}
