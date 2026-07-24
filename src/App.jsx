import React, { useEffect, useRef, useState } from 'react';
import io from 'socket.io-client';
import './App.css';

const SERVER_URL = 'http://localhost:3001';

// Наряды и товары в магазине
const PADDLE_SKINS = [
  { id: 'p_cyan', name: 'Неоновый Голубой', color: '#00f3ff', price: 0 },
  { id: 'p_green', name: 'Лаймовый Зеленый', color: '#00ff66', price: 100 },
  { id: 'p_purple', name: 'Ультра Фиолетовый', color: '#b000ff', price: 200 },
  { id: 'p_gold', name: 'Золотой VIP', color: '#ffd700', price: 350 },
];

const PUCK_SKINS = [
  { id: 'u_white', name: 'Классический Белый', color: '#ffffff', price: 0 },
  { id: 'u_red', name: 'Огненно-Красный', color: '#ff2200', price: 120 },
  { id: 'u_yellow', name: 'Электрик Неон', color: '#ffff00', price: 250 },
];

function App() {
  const canvasRef = useRef(null);
  const socketRef = useRef(null);

  // Пользователь / Авторизация
  const [currentUser, setCurrentUser] = useState(null); // null = не вошел
  const [usernameInput, setUsernameInput] = useState('');
  const [coins, setCoins] = useState(200);
  const [rating, setRating] = useState(1000);

  // Инвентарь и экупировка
  const [ownedSkins, setOwnedSkins] = useState(['p_cyan', 'u_white']);
  const [equippedPaddle, setEquippedPaddle] = useState('p_cyan');
  const [equippedPuck, setEquippedPuck] = useState('u_white');

  // Состояния экранов
  const [screen, setScreen] = useState('lobby'); // 'lobby', 'game'
  const [gameMode, setGameMode] = useState('bot'); // 'bot', 'online'
  const [modal, setModal] = useState(null); // 'shop', 'leaderboard'

  // Игра
  const [score, setScore] = useState({ player: 0, opponent: 0 });
  const [timeLeft, setTimeLeft] = useState(60);
  const [isOvertime, setIsOvertime] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [winnerMessage, setWinnerMessage] = useState('');

  // Сеть
  const [isConnected, setIsConnected] = useState(false);
  const [playerRole, setPlayerRole] = useState(null);
  const [isGameReady, setIsGameReady] = useState(false);

  // Авторизация
  const handleLogin = (e) => {
    e.preventDefault();
    if (!usernameInput.trim()) return;
    setCurrentUser(usernameInput.trim());
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setUsernameInput('');
  };

  // Покупка скина
  const buySkin = (item) => {
    if (coins >= item.price && !ownedSkins.includes(item.id)) {
      setCoins((c) => c - item.price);
      setOwnedSkins((prev) => [...prev, item.id]);
    }
  };

  // Старт игры с БОТОМ
  const startBotGame = () => {
    setGameMode('bot');
    resetGameStats();
    setScreen('game');
  };

  // Старт ОНЛАЙН матча
  const startOnlineGame = () => {
    if (!currentUser) {
      alert('Сначала авторизуйтесь, чтобы играть в рейтинговый онлайн-режим!');
      return;
    }
    setGameMode('online');
    resetGameStats();
    setIsGameReady(false);
    setScreen('game');

    if (!socketRef.current?.connected) {
      socketRef.current = io(SERVER_URL, { transports: ['websocket'] });
    }
    const socket = socketRef.current;

    socket.on('connect', () => setIsConnected(true));
    socket.on('disconnect', () => {
      setIsConnected(false);
      setIsGameReady(false);
    });

    socket.on('init', (data) => setPlayerRole(data.role));
    socket.on('gameReady', () => setIsGameReady(true));
  };

  const resetGameStats = () => {
    setScore({ player: 0, opponent: 0 });
    setTimeLeft(60);
    setIsOvertime(false);
    setGameOver(false);
  };

  const leaveToLobby = () => {
    if (socketRef.current) socketRef.current.disconnect();
    setScreen('lobby');
  };

  // ТАЙМЕР
  useEffect(() => {
    if (screen !== 'game' || gameOver) return;
    if (gameMode === 'online' && !isGameReady) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, [screen, gameOver, gameMode, isGameReady]);

  // Завершение времени
  useEffect(() => {
    if (screen !== 'game' || gameOver) return;

    if (timeLeft === 0) {
      if (score.player === score.opponent && !isOvertime) {
        setIsOvertime(true);
        setTimeLeft(10); // +10 сек добавочного времени
      } else {
        finishGame();
      }
    }
  }, [timeLeft, score, isOvertime, screen, gameOver]);

  // Окончание матча (ПОЛИТИКА НАЧИСЛЕНИЯ РЕЙТИНГА)
  const finishGame = () => {
    setGameOver(true);

    if (score.player > score.opponent) {
      setWinnerMessage('ПОБЕДА!');
      setCoins((c) => c + 30);

      // ⚠️ РЕЙТИНГ (MMR) ДАЕТСЯ ТОЛЬКО В ОНЛАЙН РЕЖИМЕ!
      if (gameMode === 'online') {
        setRating((r) => r + 25);
      }
    } else if (score.player < score.opponent) {
      setWinnerMessage('ПОРАЖЕНИЕ');
      if (gameMode === 'online') {
        setRating((r) => Math.max(0, r - 15));
      }
    } else {
      setWinnerMessage('НИЧЬЯ!');
      setCoins((c) => c + 10);
    }
  };

  // ФИЗИКА И КАНВАС
  useEffect(() => {
    if (screen !== 'game' || gameOver) return;
    if (gameMode === 'online' && !isGameReady) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const WIDTH = canvas.width;
    const HEIGHT = canvas.height;
    const GOAL_WIDTH = 160;

    // Цвета из инвентаря
    const activePaddleColor = PADDLE_SKINS.find((s) => s.id === equippedPaddle)?.color || '#00f3ff';
    const activePuckColor = PUCK_SKINS.find((s) => s.id === equippedPuck)?.color || '#ffffff';

    const player = { x: WIDTH / 2, y: HEIGHT - 80, radius: 28, color: activePaddleColor };
    const opponent = { x: WIDTH / 2, y: 80, radius: 28, color: '#ff007f', speed: 4.5 };
    const puck = {
      x: WIDTH / 2,
      y: HEIGHT / 2,
      radius: 14,
      vx: (Math.random() - 0.5) * 6,
      vy: (Math.random() > 0.5 ? 1 : -1) * 5,
      color: activePuckColor,
    };

    const handleMouseMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      player.x = Math.max(player.radius, Math.min(WIDTH - player.radius, e.clientX - rect.left));
      player.y = Math.max(HEIGHT / 2 + player.radius, Math.min(HEIGHT - player.radius, e.clientY - rect.top));

      if (gameMode === 'online' && socketRef.current) {
        socketRef.current.emit('playerMove', { x: player.x, y: player.y, role: playerRole });
      }
    };

    canvas.addEventListener('mousemove', handleMouseMove);

    if (gameMode === 'online' && socketRef.current) {
      socketRef.current.on('gameStateUpdate', (data) => {
        if (playerRole === 'player1') {
          opponent.x = data.p2.x;
          opponent.y = data.p2.y;
        } else {
          opponent.x = data.p1.x;
          opponent.y = data.p1.y;
        }
      });
    }

    const resetPuck = (towardsPlayer) => {
      puck.x = WIDTH / 2;
      puck.y = HEIGHT / 2;
      puck.vx = (Math.random() - 0.5) * 4;
      puck.vy = towardsPlayer ? 4 : -4;
    };

    let animationId;

    const gameLoop = () => {
      if (gameMode === 'bot') {
        const targetX = puck.x;
        if (opponent.x < targetX) opponent.x += Math.min(opponent.speed, targetX - opponent.x);
        if (opponent.x > targetX) opponent.x -= Math.min(opponent.speed, opponent.x - targetX);
        opponent.x = Math.max(opponent.radius, Math.min(WIDTH - opponent.radius, opponent.x));
      }

      puck.x += puck.vx;
      puck.y += puck.vy;
      puck.vx *= 0.992;
      puck.vy *= 0.992;

      if (puck.x - puck.radius <= 0) { puck.x = puck.radius; puck.vx *= -1; }
      if (puck.x + puck.radius >= WIDTH) { puck.x = WIDTH - puck.radius; puck.vx *= -1; }

      const inGoalArea = puck.x > (WIDTH - GOAL_WIDTH) / 2 && puck.x < (WIDTH + GOAL_WIDTH) / 2;

      if (puck.y - puck.radius <= 0) {
        if (inGoalArea) {
          setScore((s) => ({ ...s, player: s.player + 1 }));
          resetPuck(true);
        } else {
          puck.y = puck.radius;
          puck.vy *= -1;
        }
      }

      if (puck.y + puck.radius >= HEIGHT) {
        if (inGoalArea) {
          setScore((s) => ({ ...s, opponent: s.opponent + 1 }));
          resetPuck(false);
        } else {
          puck.y = HEIGHT - puck.radius;
          puck.vy *= -1;
        }
      }

      [player, opponent].forEach((p) => {
        const dx = puck.x - p.x;
        const dy = puck.y - p.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < puck.radius + p.radius) {
          const angle = Math.atan2(dy, dx);
          const force = 10;
          puck.vx = Math.cos(angle) * force;
          puck.vy = Math.sin(angle) * force;
        }
      });

      ctx.clearRect(0, 0, WIDTH, HEIGHT);

      ctx.beginPath();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.setLineDash([10, 10]);
      ctx.moveTo(0, HEIGHT / 2);
      ctx.lineTo(WIDTH, HEIGHT / 2);
      ctx.stroke();
      ctx.setLineDash([]);

      const goalLeft = (WIDTH - GOAL_WIDTH) / 2;
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#ff007f';
      ctx.shadowBlur = 15;
      ctx.shadowColor = '#ff007f';
      ctx.strokeRect(goalLeft, 0, GOAL_WIDTH, 8);

      ctx.strokeStyle = activePaddleColor;
      ctx.shadowColor = activePaddleColor;
      ctx.strokeRect(goalLeft, HEIGHT - 8, GOAL_WIDTH, 8);

      const drawNeonCircle = (obj) => {
        ctx.beginPath();
        ctx.arc(obj.x, obj.y, obj.radius, 0, Math.PI * 2);
        ctx.fillStyle = obj.color;
        ctx.shadowBlur = 18;
        ctx.shadowColor = obj.color;
        ctx.fill();
        ctx.closePath();
      };

      drawNeonCircle(opponent);
      drawNeonCircle(player);
      drawNeonCircle(puck);

      animationId = requestAnimationFrame(gameLoop);
    };

    gameLoop();

    return () => {
      canvas.removeEventListener('mousemove', handleMouseMove);
      cancelAnimationFrame(animationId);
      socketRef.current?.off('gameStateUpdate');
    };
  }, [screen, gameOver, gameMode, isGameReady, playerRole, equippedPaddle, equippedPuck]);

  return (
    <div className="app-container">
      {/* 1. ЛОББИ С АВТОРИЗАЦИЕЙ */}
      {screen === 'lobby' && (
        <div className="lobby-card">
          <h1 className="game-title">НЕОН АЭРОХОККЕЙ</h1>

          {!currentUser ? (
            <form className="auth-box" onSubmit={handleLogin}>
              <input
                type="text"
                className="auth-input"
                placeholder="Введите имя для рейтинга..."
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
              />
              <button className="btn-neon" type="submit">Войти в аккаунт</button>
            </form>
          ) : (
            <div style={{ marginBottom: '15px' }}>
              <span style={{ color: '#00f3ff', fontWeight: 'bold' }}>👤 {currentUser}</span>{' '}
              <button className="btn-secondary" style={{ padding: '2px 8px', fontSize: '11px' }} onClick={handleLogout}>
                Выйти
              </button>
            </div>
          )}

          <div className="user-profile">
            <div className="stat-item">
              <span className="stat-label">Монеты</span>
              <span className="stat-value">🪙 {coins}</span>
            </div>
            <div className="stat-item">
              <span className="stat-label">Рейтинг (MMR)</span>
              <span className="stat-value mmr">🏆 {rating}</span>
            </div>
          </div>

          <div className="menu-buttons">
            <button className="btn-neon" onClick={startBotGame}>
              🤖 Играть с Ботом (Без MMR)
            </button>

            <button className="btn-neon btn-primary" onClick={startOnlineGame}>
              🌐 Онлайн Игра (PvP Рейтинг)
            </button>

            <button className="btn-neon" onClick={() => setModal('shop')}>
              🛒 Магазин Скинов
            </button>

            <button className="btn-neon" onClick={() => setModal('leaderboard')}>
              📊 Топ Игроков
            </button>
          </div>
        </div>
      )}

      {/* 2. ИГРОВОЙ ЭКРАН */}
      {screen === 'game' && (
        <div>
          <div className="game-header">
            <button className="btn-secondary" onClick={leaveToLobby}>
              ← Меню
            </button>
            <div className="scoreboard">
              <span className="score-p1">Вы: {score.player}</span>
              <span className="score-p2">
                {gameMode === 'bot' ? 'Бот' : 'Соперник'}: {score.opponent}
              </span>
            </div>
            <div className={`timer-box ${isOvertime ? 'overtime' : ''}`}>
              {isOvertime ? `Овертайм: ${timeLeft}s` : `${timeLeft}s`}
            </div>
          </div>

          <div style={{ position: 'relative' }}>
            {gameMode === 'online' && !isGameReady && (
              <div className="waiting-overlay">Поиск соперника...</div>
            )}

            <canvas ref={canvasRef} width={420} height={650} className="neon-canvas" />

            {gameOver && (
              <div className="game-over-modal">
                <h2 className="game-over-title">{winnerMessage}</h2>
                <div style={{ fontSize: '18px' }}>
                  Счет: {score.player} - {score.opponent}
                </div>
                {gameMode === 'bot' && (
                  <div style={{ color: '#888', fontSize: '12px' }}>Матч с ботом не меняет MMR</div>
                )}
                <button
                  className="btn-neon btn-primary"
                  onClick={gameMode === 'bot' ? startBotGame : startOnlineGame}
                >
                  Играть снова
                </button>
                <button className="btn-secondary" onClick={leaveToLobby}>
                  В главное меню
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. МОДАЛЬНОЕ ОКНО: МАГАЗИН С ВЕЩАМИ И ЦВЕТАМИ */}
      {modal === 'shop' && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h2 className="modal-title">Магазин Скинов</h2>

            {/* БИТЫ */}
            <div className="shop-section-title">Цвета Бит (Кружков)</div>
            {PADDLE_SKINS.map((item) => {
              const isOwned = ownedSkins.includes(item.id);
              const isEquipped = equippedPaddle === item.id;
              return (
                <div className="shop-item" key={item.id}>
                  <span>
                    <span className="color-preview" style={{ background: item.color }} />
                    {item.name}
                  </span>
                  {isEquipped ? (
                    <button className="btn-secondary" disabled>Надето</button>
                  ) : isOwned ? (
                    <button className="btn-neon" style={{ padding: '4px 8px', fontSize: '11px' }} onClick={() => setEquippedPaddle(item.id)}>
                      Надеть
                    </button>
                  ) : (
                    <button
                      className="btn-neon"
                      style={{ padding: '4px 8px', fontSize: '11px' }}
                      onClick={() => buySkin(item)}
                      disabled={coins < item.price}
                    >
                      {item.price} 🪙
                    </button>
                  )}
                </div>
              );
            })}

            {/* ШАЙБЫ */}
            <div className="shop-section-title">Стили Шайбы</div>
            {PUCK_SKINS.map((item) => {
              const isOwned = ownedSkins.includes(item.id);
              const isEquipped = equippedPuck === item.id;
              return (
                <div className="shop-item" key={item.id}>
                  <span>
                    <span className="color-preview" style={{ background: item.color }} />
                    {item.name}
                  </span>
                  {isEquipped ? (
                    <button className="btn-secondary" disabled>Надето</button>
                  ) : isOwned ? (
                    <button className="btn-neon" style={{ padding: '4px 8px', fontSize: '11px' }} onClick={() => setEquippedPuck(item.id)}>
                      Надеть
                    </button>
                  ) : (
                    <button
                      className="btn-neon"
                      style={{ padding: '4px 8px', fontSize: '11px' }}
                      onClick={() => buySkin(item)}
                      disabled={coins < item.price}
                    >
                      {item.price} 🪙
                    </button>
                  )}
                </div>
              );
            })}

            <button className="btn-secondary" style={{ width: '100%', marginTop: '15px' }} onClick={() => setModal(null)}>
              Закрыть
            </button>
          </div>
        </div>
      )}

      {/* 4. ТОП ИГРОКОВ (ТОЛЬКО РЕАЛЬНЫЕ ИГРОКИ, БЕЗ БОТОВ) */}
      {modal === 'leaderboard' && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h2 className="modal-title">Топ Мирового Рейтинга</h2>
            <div style={{ fontSize: '12px', color: '#888', marginBottom: '10px', textAlign: 'center' }}>
              (Боты исключены из списка)
            </div>

            <div className="leaderboard-item">
              <span>1. 🥇 NeonGod</span>
              <span style={{ color: '#ff007f', fontWeight: 'bold' }}>2100 MMR</span>
            </div>
            <div className="leaderboard-item">
              <span>2. 🥈 CyberAce</span>
              <span style={{ color: '#ff007f', fontWeight: 'bold' }}>1850 MMR</span>
            </div>
            <div className="leaderboard-item">
              <span>3. 🥉 Player_X</span>
              <span style={{ color: '#ff007f', fontWeight: 'bold' }}>1420 MMR</span>
            </div>

            {/* Пользователь если авторизован */}
            <div className="leaderboard-item" style={{ border: '1px solid #00f3ff' }}>
              <span>Вы ({currentUser || 'Гость'})</span>
              <span style={{ color: '#00f3ff', fontWeight: 'bold' }}>{rating} MMR</span>
            </div>

            <button className="btn-secondary" style={{ width: '100%', marginTop: '15px' }} onClick={() => setModal(null)}>
              Закрыть
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;