// components/Canvas.tsx
// The main drawing canvas. Handles mouse/touch input, emits draw events,
// and receives draw events from other players to render them.

import { useRef, useEffect, useState, useCallback } from 'react';
import socket from '../utils/socket';
import { DrawData } from '../types';

interface Props {
  isDrawer: boolean; // Only the drawer can draw
}

// Available colors palette
const COLORS = [
  '#000000', '#ffffff', '#ef4444', '#f97316', '#eab308',
  '#22c55e', '#3b82f6', '#8b5cf6', '#ec4899', '#06b6d4',
  '#84cc16', '#f59e0b', '#6366f1', '#14b8a6', '#a855f7',
  '#78716c',
];

const BRUSH_SIZES = [2, 5, 10, 20, 35];

export default function Canvas({ isDrawer }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef(false);  // Track if mouse button is held
  const lastPosRef = useRef<{ x: number; y: number } | null>(null);

  const [color, setColor] = useState('#000000');
  const [brushSize, setBrushSize] = useState(5);
  const [tool, setTool] = useState<'brush' | 'eraser'>('brush');

  // Get canvas 2D context
  const getCtx = () => canvasRef.current?.getContext('2d') ?? null;

  // ── Drawing Functions ─────────────────────────────────────────

  // Begin a new stroke at (x, y)
  const startStroke = useCallback((x: number, y: number, c: string, size: number, t: string) => {
    const ctx = getCtx();
    if (!ctx) return;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.strokeStyle = t === 'eraser' ? '#ffffff' : c;
    ctx.lineWidth = t === 'eraser' ? size * 3 : size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    lastPosRef.current = { x, y };
  }, []);

  // Continue stroke to (x, y)
  const continueStroke = useCallback((x: number, y: number) => {
    const ctx = getCtx();
    if (!ctx || !lastPosRef.current) return;
    ctx.lineTo(x, y);
    ctx.stroke();
    lastPosRef.current = { x, y };
  }, []);

  // ── Coordinate Helper ─────────────────────────────────────────
  // Convert mouse/touch event position to canvas-local coordinates.
  // The canvas may be CSS-scaled, so we must account for that with
  // getBoundingClientRect() and divide by the scale factor.
  const getCanvasPos = (e: MouseEvent | Touch) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  // ── Mouse Event Handlers ──────────────────────────────────────
  const handleMouseDown = (e: React.MouseEvent) => {
    if (!isDrawer) return;
    const { x, y } = getCanvasPos(e.nativeEvent);
    isDrawingRef.current = true;

    startStroke(x, y, color, brushSize, tool);

    // Tell the server a new stroke has started.
    // We include color/size/tool so the server can replay it for late-joiners.
    socket.emit('draw_start', { x, y, color, size: brushSize, tool });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDrawer || !isDrawingRef.current) return;
    const { x, y } = getCanvasPos(e.nativeEvent);

    continueStroke(x, y);

    // Send position updates frequently; the server forwards these to all other clients.
    socket.emit('draw_move', { x, y });
  };

  const handleMouseUp = () => {
    if (!isDrawer || !isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastPosRef.current = null;
    socket.emit('draw_end');
  };

  // ── Toolbar Actions ───────────────────────────────────────────
  const handleClear = () => {
    const ctx = getCtx();
    if (!ctx || !canvasRef.current) return;
    ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    socket.emit('canvas_clear');
  };

  const handleUndo = () => {
    socket.emit('draw_undo');
    // The server will broadcast canvas_replay with remaining history
  };

  // ── Replaying History (for canvas_replay and late-joiners) ─────
  const replayHistory = useCallback((history: DrawData[]) => {
    const ctx = getCtx();
    const canvas = canvasRef.current;
    if (!ctx || !canvas) return;

    // Wipe canvas first
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Replay all strokes in order
    history.forEach(event => {
      if (event.type === 'start' && event.x !== undefined && event.y !== undefined) {
        startStroke(event.x, event.y, event.color || '#000', event.size || 5, event.tool || 'brush');
      } else if (event.type === 'move' && event.x !== undefined && event.y !== undefined) {
        continueStroke(event.x, event.y);
      }
    });
  }, [startStroke, continueStroke]);

  // ── Socket Event Listeners ────────────────────────────────────
  useEffect(() => {
    // Initialize white canvas on mount
    const canvas = canvasRef.current;
    const ctx = getCtx();
    if (canvas && ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    // Receive draw events from OTHER players
    // The server broadcasts draw_data to everyone except the original sender
    socket.on('draw_data', (data: DrawData) => {
      if (data.type === 'start' && data.x !== undefined && data.y !== undefined) {
        startStroke(data.x, data.y, data.color || '#000', data.size || 5, data.tool || 'brush');
      } else if (data.type === 'move' && data.x !== undefined && data.y !== undefined) {
        continueStroke(data.x, data.y);
      } else if (data.type === 'end') {
        lastPosRef.current = null;
      }
    });

    // Wipe the canvas clean
    socket.on('canvas_cleared', () => {
      const ctx = getCtx();
      const canvas = canvasRef.current;
      if (ctx && canvas) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
    });

    // Server sends full stroke history so we can repaint after undo
    socket.on('canvas_replay', ({ history }: { history: DrawData[] }) => {
      replayHistory(history);
    });

    return () => {
      socket.off('draw_data');
      socket.off('canvas_cleared');
      socket.off('canvas_replay');
    };
  }, [startStroke, continueStroke, replayHistory]);

  return (
    <div className="canvas-container">
      <canvas
        ref={canvasRef}
        width={800}
        height={500}
        className={`drawing-canvas ${isDrawer ? 'can-draw' : ''}`}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      />

      {/* Drawing toolbar — only visible to the drawer */}
      {isDrawer && (
        <div className="toolbar">
          {/* Color palette */}
          <div className="color-palette">
            {COLORS.map(c => (
              <button
                key={c}
                className={`color-swatch ${color === c && tool === 'brush' ? 'selected' : ''}`}
                style={{ backgroundColor: c }}
                onClick={() => { setColor(c); setTool('brush'); }}
                title={c}
              />
            ))}
          </div>

          {/* Brush sizes */}
          <div className="brush-sizes">
            {BRUSH_SIZES.map(s => (
              <button
                key={s}
                className={`size-btn ${brushSize === s && tool === 'brush' ? 'selected' : ''}`}
                onClick={() => { setBrushSize(s); setTool('brush'); }}
                title={`${s}px`}
              >
                <div className="size-preview" style={{
                  width: Math.min(s * 2, 28),
                  height: Math.min(s * 2, 28),
                  borderRadius: '50%',
                  backgroundColor: '#333',
                }} />
              </button>
            ))}
          </div>

          {/* Tool buttons */}
          <div className="tool-btns">
            <button
              className={`tool-btn ${tool === 'brush' ? 'active' : ''}`}
              onClick={() => setTool('brush')}
              title="Brush"
            >✏️</button>
            <button
              className={`tool-btn ${tool === 'eraser' ? 'active' : ''}`}
              onClick={() => setTool('eraser')}
              title="Eraser"
            >🧹</button>
            <button className="tool-btn" onClick={handleUndo} title="Undo">↩️</button>
            <button className="tool-btn danger" onClick={handleClear} title="Clear Canvas">🗑️</button>
          </div>
        </div>
      )}
    </div>
  );
}
