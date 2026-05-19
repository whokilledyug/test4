// utils/socket.ts
// Creates a single shared Socket.IO connection for the whole app.
// Importing this file from multiple components always returns
// the same socket instance (singleton pattern).

import { io, Socket } from 'socket.io-client';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001';

// Create the socket once. autoConnect: false means it won't
// connect until we explicitly call socket.connect()
const socket: Socket = io(BACKEND_URL, {
  autoConnect: false,
  transports: ['websocket'],
});

export default socket;
