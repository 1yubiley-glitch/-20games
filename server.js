import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import crypto from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 3000;
const SECRET = 'akbars_champion_ultra_secret_2026';

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Автономное хранилище (Без падений и внешних пулов)
const DATA_FILE = path.join(__dirname, 'arena_data.json');

const DEFAULT_CARDS = [
  { id: 'radulov', name: 'Александр Радулов', club: 'Ак Барс', position: 'Капитан / Нападающий', tier: 'legend', rating: 93, photo: '🐯', attack: 95, def: 84 },
  { id: 'jaskin', name: 'Дмитрий Яшкин', club: 'Ак Барс', position: 'Силовой Форвард', tier: 'diamond', rating: 89, photo: '⚡', attack: 91, def: 82 },
  { id: 'bilyalov', name: 'Тимур Билялов', club: 'Ак Барс', position: 'Основной Вратарь', tier: 'diamond', rating: 88, photo: '🛡️', attack: 40, def: 94 },
  { id: 'shipachyov', name: 'Вадим Шипачёв', club: 'КХЛ Звезда', position: 'Центрфорвард', tier: 'legend', rating: 91, photo: '🏒', attack: 94, def: 78 },
  { id: 'semenov', name: 'Кирилл Семёнов', club: 'Ак Барс', position: 'Ударный Форвард', tier: 'gold', rating: 85, photo: '🚀', attack: 86, def: 80 }
];

let db = {
  users: [],
  chat: [
    { id: 1, username: 'Легенда_20', avatar: '🐯', message: 'Добро пожаловать на обновлённую Татнефть Арену! Только Ак Барс, только победа!', time: '10:00' }
  ],
  predictions: [
    { id: 1, match: 'Ак Барс vs Салават Юлаев', date: 'Зелёное Дерби', votes1: 42, votes2: 12 },
    { id: 2, match: 'Ак Барс vs СКА', date: 'Битва Лидеров', votes1: 38, votes2: 15 }
  ]
};

if (fs.existsSync(DATA_FILE)) {
  try {
    db = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
  } catch (e) {}
}

function saveDB() {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), 'utf-8');
  } catch (e) {}
}

function hashPassword(pass) {
  const salt = crypto.randomBytes(12).toString('hex');
  const hash = crypto.scryptSync(pass, salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

function checkPassword(pass, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, key] = stored.split(':');
  const buf = Buffer.from(key, 'hex');
  const derived = crypto.scryptSync(pass, salt, 32);
  return crypto.timingSafeEqual(buf, derived);
}

function makeToken(user) {
  const payload = { id: user.id, username: user.username, exp: Date.now() + 14 * 86400000 };
  const str = JSON.stringify(payload);
  const sig = crypto.createHmac('sha256', SECRET).update(str).digest('hex');
  return Buffer.from(str).toString('base64') + '.' + sig;
}

function parseToken(token) {
  try {
    if (!token) return null;
    const [b64, sig] = token.split('.');
    const str = Buffer.from(b64, 'base64').toString('utf-8');
    if (crypto.createHmac('sha256', SECRET).update(str).digest('hex') !== sig) return null;
    const data = JSON.parse(str);
    if (data.exp < Date.now()) return null;
    return data;
  } catch (e) {
    return null;
  }
}

function auth(req, res, next) {
  const header = req.headers.authorization;
  if (!header) return res.status(401).json({ error: 'Нужна авторизация' });
  const token = header.replace('Bearer ', '').trim();
  const payload = parseToken(token);
  if (!payload) return res.status(401).json({ error: 'Сессия истекла' });
  const user = db.users.find(u => u.id === payload.id);
  if (!user) return res.status(401).json({ error: 'Игрок не найден' });
  req.user = user;
  next();
}

function getRank(pts) {
  if (pts >= 250) return 'Легенда Ак Барса 🏆';
  if (pts >= 150) return 'Капитан Клуба ⭐️';
  if (pts >= 80) return 'Мастер Атаки 🏒';
  if (pts >= 30) return 'Опытный Форвард ⚡️';
  return 'Новичок Лиги 🟢';
}

function userDTO(u) {
  return {
    id: u.id,
    username: u.username,
    points: u.points || 0,
    level: u.level || 1,
    xp: u.xp || 0,
    nextXp: (u.level || 1) * 100,
    rank: getRank(u.points || 0),
    avatar: u.avatar || '🏒',
    club: u.club || 'Ак Барс',
    won: u.won || 0,
    total: u.total || 0
  };
}

// ================= API РОУТЫ =================

// Регистрация
app.post('/api/auth/register', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Заполните поля' });
  const nick = username.trim();
  if (nick.length < 2 || nick.length > 20) return res.status(400).json({ error: 'Ник от 2 до 20 символов' });

  if (db.users.some(u => u.username.toLowerCase() === nick.toLowerCase())) {
    return res.status(400).json({ error: 'Этот никнейм уже занят!' });
  }

  const user = {
    id: Date.now().toString(),
    username: nick,
    password: hashPassword(password),
    points: 0,
    level: 1,
    xp: 0,
    avatar: '🏒',
    club: 'Ак Барс',
    won: 0,
    total: 0
  };

  db.users.push(user);
  saveDB();

  res.json({ token: makeToken(user), user: userDTO(user) });
});

// Вход
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  const user = db.users.find(u => u.username.toLowerCase() === (username || '').trim().toLowerCase());
  if (!user || !checkPassword(password, user.password)) {
    return res.status(400).json({ error: 'Неверный ник или пароль' });
  }
  res.json({ token: makeToken(user), user: userDTO(user) });
});

// Быстрый сброс пароля
app.post('/api/auth/reset', (req, res) => {
  const { username, newPassword } = req.body;
  const user = db.users.find(u => u.username.toLowerCase() === (username || '').trim().toLowerCase());
  if (!user) return res.status(404).json({ error: 'Игрок с таким ником не найден' });
  user.password = hashPassword(newPassword);
  saveDB();
  res.json({ success: true, token: makeToken(user), user: userDTO(user) });
});

// Профиль
app.get('/api/user/me', auth, (req, res) => {
  res.json({ user: userDTO(req.user) });
});

app.post('/api/user/profile', auth, (req, res) => {
  if (req.body.avatar) req.user.avatar = req.body.avatar;
  if (req.body.club) req.user.club = req.body.club;
  saveDB();
  res.json({ success: true, user: userDTO(req.user) });
});

// Лидерборд
app.get('/api/leaderboard', (req, res) => {
  const top = [...db.users]
    .sort((a, b) => (b.points || 0) - (a.points || 0))
    .slice(0, 50)
    .map((u, i) => ({
      pos: i + 1,
      username: u.username,
      points: u.points || 0,
      level: u.level || 1,
      rank: getRank(u.points || 0),
      avatar: u.avatar || '🏒',
      club: u.club || 'Ак Барс'
    }));
  res.json({ leaderboard: top });
});

// Результат матча
app.post('/api/game/match', auth, (req, res) => {
  const { userScore, botScore, isWin } = req.body;
  const u = req.user;

  let delta = 0;
  let xpGain = 10;

  if (isWin) {
    if (botScore === 0) { delta = 3; xpGain = 35; }
    else if (botScore === 1) { delta = 2; xpGain = 25; }
    else { delta = 1; xpGain = 18; }
    u.won = (u.won || 0) + 1;
  } else {
    if (userScore === 0) { delta = -3; xpGain = 4; }
    else if (userScore === 1) { delta = -2; xpGain = 6; }
    else { delta = -1; xpGain = 9; }
  }

  u.points = Math.max(0, (u.points || 0) + delta);
  u.total = (u.total || 0) + 1;
  u.xp = (u.xp || 0) + xpGain;

  let needed = (u.level || 1) * 100;
  while (u.xp >= needed) {
    u.xp -= needed;
    u.level = (u.level || 1) + 1;
    needed = u.level * 100;
  }

  saveDB();
  res.json({ delta, xpGain, user: userDTO(u) });
});

// Карточки
app.get('/api/cards', (req, res) => res.json({ cards: DEFAULT_CARDS }));

// Прогнозы
app.get('/api/predictions', (req, res) => res.json({ predictions: db.predictions }));
app.post('/api/predictions/vote', auth, (req, res) => {
  const { id, team } = req.body;
  const p = db.predictions.find(x => x.id === id);
  if (p) {
    if (team === 1) p.votes1++;
    if (team === 2) p.votes2++;
    saveDB();
  }
  res.json({ success: true, predictions: db.predictions });
});

// Чат
app.get('/api/chat', (req, res) => res.json({ messages: db.chat.slice(-40) }));
app.post('/api/chat', auth, (req, res) => {
  const msg = (req.body.message || '').trim().slice(0, 120);
  if (!msg) return res.status(400).json({ error: 'Пусто' });
  const item = {
    id: Date.now(),
    username: req.user.username,
    avatar: req.user.avatar || '🏒',
    message: msg,
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  };
  db.chat.push(item);
  if (db.chat.length > 50) db.chat.shift();
  saveDB();
  res.json({ message: item });
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`АК БАРС 3.0 запущен на порту ${PORT}`);
});
