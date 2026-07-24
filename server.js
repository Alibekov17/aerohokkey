import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: '*' }
});

let waitingPlayer = null;

io.on('connection', (socket) => {
  console.log('Игрок подключился:', socket.id);

  if (!waitingPlayer) {
    waitingPlayer = socket;
    socket.emit('init', { role: 'player1' });
  } else {
    socket.emit('init', { role: 'player2' });

    // Уведомляем обоих, что игра началась
    waitingPlayer.emit('gameReady');
    socket.emit('gameReady');
    waitingPlayer = null;
  }

  socket.on('playerMove', (data) => {
    // Пересылаем позиции сопернику
    socket.broadcast.emit('gameStateUpdate', {
      p1: data.role === 'player1' ? { x: data.x, y: data.y, radius: 30 } : { x: 225, y: 640, radius: 30 },
      p2: data.role === 'player2' ? { x: data.x, y: data.y, radius: 30 } : { x: 225, y: 60, radius: 30 },
      puck: { x: 225, y: 350, radius: 15 },
      score: { p1: 0, p2: 0 }
    });
  });

  socket.on('disconnect', () => {
    if (waitingPlayer === socket) waitingPlayer = null;
  });
});

httpServer.listen(3001, () => {
  console.log('Сервер игры запущен на http://localhost:3001');
});