let myUser = null;
let myToken = localStorage.getItem('arena_token') || null;
let chatTimer = null;

const userPill = document.getElementById('user-pill');
const guestPill = document.getElementById('guest-pill');
const viewMenu = document.getElementById('view-menu');
const viewAir = document.getElementById('view-air');
const viewShoot = document.getElementById('view-shootout');

// ЗВУК
const actx = new (window.AudioContext || window.webkitAudioContext)();
function beep(type) {
  try {
    if (actx.state === 'suspended') actx.resume();
    const osc = actx.createOscillator();
    const g = actx.createGain();
    osc.connect(g); g.connect(actx.destination);

    if (type === 'hit') {
      osc.frequency.setValueAtTime(300, actx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(100, actx.currentTime + 0.08);
      g.gain.setValueAtTime(0.3, actx.currentTime);
      g.gain.linearRampToValueAtTime(0.01, actx.currentTime + 0.08);
      osc.start(); osc.stop(actx.currentTime + 0.08);
    } else if (type === 'goal') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(200, actx.currentTime);
      osc.frequency.linearRampToValueAtTime(400, actx.currentTime + 0.4);
      g.gain.setValueAtTime(0.4, actx.currentTime);
      g.gain.linearRampToValueAtTime(0.01, actx.currentTime + 0.4);
      osc.start(); osc.stop(actx.currentTime + 0.4);
    }
  } catch(e) {}
}

function popAlert(title, text) {
  document.getElementById('a-title').innerText = title;
  document.getElementById('a-text').innerText = text;
  document.getElementById('app-alert').classList.remove('hidden');
}
document.getElementById('a-close').onclick = () => document.getElementById('app-alert').classList.add('hidden');

// АВТОРИЗАЦИЯ
async function checkAuth() {
  if (!myToken) return;
  try {
    const res = await fetch('/api/user/me', { headers: { 'Authorization': `Bearer ${myToken}` } });
    if (res.ok) {
      const d = await res.json();
      setAuth(d.user);
    } else logout();
  } catch(e) {}
}

function setAuth(user) {
  myUser = user;
  guestPill.classList.add('hidden');
  userPill.classList.remove('hidden');

  document.getElementById('u-name').innerText = user.username;
  document.getElementById('u-avatar').innerText = user.avatar || '🏒';
  document.getElementById('u-pts').innerText = user.points || 0;
  document.getElementById('lvl-view').innerText = `Ур. ${user.level || 1}`;
  
  const xpPct = Math.min(100, Math.round(((user.xp || 0) / (user.nextXp || 100)) * 100));
  document.getElementById('xp-bar').style.width = `${xpPct}%`;

  document.getElementById('hud-my-nick').innerText = user.username;
  document.getElementById('hud-my-avatar').innerText = user.avatar || '🏒';
}

function logout() {
  myUser = null; myToken = null;
  localStorage.removeItem('arena_token');
  userPill.classList.add('hidden');
  guestPill.classList.remove('hidden');
}
document.getElementById('btn-logout').onclick = logout;

// ТАБЫ
document.querySelectorAll('.t-btn').forEach(b => {
  b.onclick = () => {
    document.querySelectorAll('.t-btn').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    const t = b.dataset.t;
    document.getElementById('form-login').classList.toggle('hidden', t !== 'tab-l');
    document.getElementById('form-reg').classList.toggle('hidden', t !== 'tab-r');
    document.getElementById('form-reset').classList.toggle('hidden', t !== 'tab-f');
  };
});

// ФОРМЫ
document.getElementById('form-login').onsubmit = async (e) => {
  e.preventDefault();
  const username = document.getElementById('l-user').value;
  const password = document.getElementById('l-pass').value;
  const res = await fetch('/api/auth/login', {
    method: 'POST', headers: {'Content-Type':'application/json'},
    body: JSON.stringify({ username, password })
  });
  const data = await res.json();
  if (res.ok) {
    myToken = data.token;
    localStorage.setItem('arena_token', myToken);
    setAuth(data.user);
    closeMod('modal-auth');
    popAlert('Успех', `Добро пожаловать, ${data.user.username}!`);
  } else popAlert('Ошибка', data.error);
};

document.getElementById('form-reg').onsubmit = async (e) => {
  e.preventDefault();
  const username = document.getElementById('r-user').value;
  const password = document.getElementById('r-pass').value;
  const res = await fetch('/api/auth/register', {
    method: 'POST', headers: {'Content-Type':'application/json'},
    body: JSON.stringify({ username, password })
  });
  const data = await res.json();
  if (res.ok) {
    myToken = data.token;
    localStorage.setItem('arena_token', myToken);
    setAuth(data.user);
    closeMod('modal-auth');
    popAlert('Отлично!', 'Аккаунт создан! Вы в составе Ак Барса!');
  } else popAlert('Ошибка', data.error);
};

document.getElementById('form-reset').onsubmit = async (e) => {
  e.preventDefault();
  const username = document.getElementById('f-user').value;
  const newPassword = document.getElementById('f-pass').value;
  const res = await fetch('/api/auth/reset', {
    method: 'POST', headers: {'Content-Type':'application/json'},
    body: JSON.stringify({ username, newPassword })
  });
  const data = await res.json();
  if (res.ok) {
    myToken = data.token;
    localStorage.setItem('arena_token', myToken);
    setAuth(data.user);
    closeMod('modal-auth');
    popAlert('Пароль обновлен', 'Вы успешно вошли с новым паролем!');
  } else popAlert('Ошибка', data.error);
};

// МОДАЛКИ
function openMod(id) { document.getElementById(id).classList.remove('hidden'); }
function closeMod(id) { document.getElementById(id).classList.add('hidden'); }
document.querySelectorAll('[data-x]').forEach(b => b.onclick = () => closeMod(b.dataset.x));
document.getElementById('btn-auth').onclick = () => openMod('modal-auth');
document.getElementById('btn-profile').onclick = () => openMod('modal-profile');

// ЛИДЕРБОРД
document.getElementById('btn-open-leads').onclick = async () => {
  openMod('modal-leads');
  const tb = document.getElementById('leads-body');
  tb.innerHTML = '<tr><td colspan="5">Загрузка...</td></tr>';
  const res = await fetch('/api/leaderboard');
  const d = await res.json();
  tb.innerHTML = '';
  d.leaderboard.forEach(r => {
    let m = r.pos;
    if (r.pos === 1) m = '🥇';
    if (r.pos === 2) m = '🥈';
    if (r.pos === 3) m = '🥉';
    const tr = document.createElement('tr');
    tr.innerHTML = `<td><b>${m}</b></td><td>${r.avatar} ${r.username}</td><td>${r.club}</td><td>${r.rank}</td><td><b style="color:var(--mint)">${r.points}</b></td>`;
    tb.appendChild(tr);
  });
};

// КАРТОЧКИ
document.getElementById('btn-open-cards').onclick = async () => {
  openMod('modal-cards');
  const g = document.getElementById('cards-grid');
  g.innerHTML = 'Загрузка...';
  const res = await fetch('/api/cards');
  const d = await res.json();
  g.innerHTML = '';
  d.cards.forEach(c => {
    const el = document.createElement('div');
    el.className = `khl-item tier-${c.tier}`;
    el.innerHTML = `
      <div style="font-size:36px">${c.photo}</div>
      <div style="font-size:20px;font-weight:900;color:var(--gold)">${c.rating}</div>
      <div style="font-size:13px;font-weight:800;margin:4px 0">${c.name}</div>
      <div style="font-size:10px;color:var(--dim)">${c.club} • АТАКА ${c.attack} | ЗАЩ ${c.def}</div>
    `;
    g.appendChild(el);
  });
};

// ЧАТ
async function loadChat() {
  const res = await fetch('/api/chat');
  const d = await res.json();
  const box = document.getElementById('chat-stream');
  box.innerHTML = '';
  d.messages.forEach(m => {
    const div = document.createElement('div');
    div.className = 'c-msg';
    div.innerHTML = `<span class="c-author">${m.avatar} ${m.username}:</span> <span>${m.message}</span>`;
    box.appendChild(div);
  });
  box.scrollTop = box.scrollHeight;
}
document.getElementById('btn-open-chat').onclick = () => {
  openMod('modal-chat');
  loadChat();
  if (chatTimer) clearInterval(chatTimer);
  chatTimer = setInterval(loadChat, 2500);
};
document.getElementById('chat-form').onsubmit = async (e) => {
  e.preventDefault();
  if (!myUser) return popAlert('Вход', 'Войдите, чтобы писать в чат!');
  const input = document.getElementById('chat-msg');
  const msg = input.value.trim();
  if (!msg) return;
  await fetch('/api/chat', {
    method: 'POST', headers: { 'Content-Type':'application/json', 'Authorization': `Bearer ${myToken}` },
    body: JSON.stringify({ message: msg })
  });
  input.value = '';
  loadChat();
};

// ПРОГНОЗЫ
document.getElementById('btn-open-pred').onclick = async () => {
  openMod('modal-pred');
  const list = document.getElementById('pred-list');
  list.innerHTML = 'Загрузка...';
  const res = await fetch('/api/predictions');
  const d = await res.json();
  list.innerHTML = '';
  d.predictions.forEach(p => {
    const b = document.createElement('div');
    b.className = 'pred-box';
    b.innerHTML = `
      <div style="font-size:13px;font-weight:800">${p.match}</div>
      <div style="font-size:11px;color:var(--dim)">${p.date}</div>
      <div class="pred-btns">
        <button class="pred-btn" onclick="votePred(${p.id}, 1)">Победа 1 (${p.votes1})</button>
        <button class="pred-btn" onclick="votePred(${p.id}, 2)">Победа 2 (${p.votes2})</button>
      </div>
    `;
    list.appendChild(b);
  });
};
window.votePred = async (id, team) => {
  if (!myUser) return popAlert('Вход', 'Войдите в аккаунт для голосования!');
  await fetch('/api/predictions/vote', {
    method: 'POST', headers: { 'Content-Type':'application/json', 'Authorization': `Bearer ${myToken}` },
    body: JSON.stringify({ id, team })
  });
  beep('goal');
  document.getElementById('btn-open-pred').click();
};

// ПРОФИЛЬ
let selEmoji = '🏒';
document.querySelectorAll('.e-btn').forEach(b => {
  b.onclick = () => {
    document.querySelectorAll('.e-btn').forEach(x => x.classList.remove('sel'));
    b.classList.add('sel');
    selEmoji = b.dataset.e;
  };
});
document.getElementById('btn-save-prof').onclick = async () => {
  if (!myUser) return;
  const club = document.getElementById('sel-club').value;
  const res = await fetch('/api/user/profile', {
    method: 'POST', headers: { 'Content-Type':'application/json', 'Authorization': `Bearer ${myToken}` },
    body: JSON.stringify({ avatar: selEmoji, club })
  });
  const d = await res.json();
  setAuth(d.user);
  closeMod('modal-profile');
  popAlert('Успех', 'Настройки сохранены!');
};

// ================= АЭРОХОККЕЙ =================
const canvasA = document.getElementById('canvasAir');
const ctxA = canvasA.getContext('2d');
let airOn = false, myScoreA = 0, botScoreA = 0;
const puck = { x: 200, y: 300, vx: 0, vy: 0, r: 14 };
const padP = { x: 200, y: 520, r: 24 };
const padB = { x: 200, y: 80, r: 24, spd: 4.2 };

document.getElementById('mode-air').onclick = () => {
  if (!myUser) return openMod('modal-auth');
  viewMenu.classList.add('hidden');
  viewAir.classList.remove('hidden');
  airOn = true; myScoreA = 0; botScoreA = 0;
  document.getElementById('score-my').innerText = '0';
  document.getElementById('score-bot').innerText = '0';
  puck.x = 200; puck.y = 300; puck.vx = (Math.random()-0.5)*6; puck.vy = 4;
  requestAnimationFrame(loopAir);
};

document.getElementById('btn-exit-air').onclick = () => {
  airOn = false; viewAir.classList.add('hidden'); viewMenu.classList.remove('hidden');
};

canvasA.addEventListener('mousemove', e => {
  if (!airOn) return;
  const rect = canvasA.getBoundingClientRect();
  padP.x = (e.clientX - rect.left) * (400 / rect.width);
  padP.y = Math.max(320, Math.min(570, (e.clientY - rect.top) * (600 / rect.height)));
});

function loopAir() {
  if (!airOn) return;
  puck.x += puck.vx; puck.y += puck.vy;
  puck.vx *= 0.99; puck.vy *= 0.99;

  if (puck.x - puck.r < 0) { puck.x = puck.r; puck.vx *= -1; beep('hit'); }
  if (puck.x + puck.r > 400) { puck.x = 400 - puck.r; puck.vx *= -1; beep('hit'); }

  // Бот
  if (padB.x < puck.x - 4) padB.x += padB.spd;
  else if (padB.x > puck.x + 4) padB.x -= padB.spd;

  // Удары
  function hitCheck(p) {
    const dx = puck.x - p.x, dy = puck.y - p.y;
    if (Math.hypot(dx, dy) < puck.r + p.r) {
      const a = Math.atan2(dy, dx);
      puck.vx = Math.cos(a) * 9; puck.vy = Math.sin(a) * 9;
      beep('hit');
    }
  }
  hitCheck(padP); hitCheck(padB);

  // Голы
  if (puck.y - puck.r < 0) {
    if (puck.x > 120 && puck.x < 280) {
      myScoreA++; beep('goal');
      document.getElementById('score-my').innerText = myScoreA;
      if (myScoreA >= 3) return endMatch(myScoreA, botScoreA, true);
      puck.x = 200; puck.y = 300; puck.vx = 0; puck.vy = 4;
    } else { puck.y = puck.r; puck.vy *= -1; }
  }
  if (puck.y + puck.r > 600) {
    if (puck.x > 120 && puck.x < 280) {
      botScoreA++; beep('goal');
      document.getElementById('score-bot').innerText = botScoreA;
      if (botScoreA >= 3) return endMatch(myScoreA, botScoreA, false);
      puck.x = 200; puck.y = 300; puck.vx = 0; puck.vy = -4;
    } else { puck.y = 600 - puck.r; puck.vy *= -1; }
  }

  // Отрисовка
  ctxA.fillStyle = '#06281f'; ctxA.fillRect(0, 0, 400, 600);
  ctxA.strokeStyle = 'rgba(255, 71, 87, 0.4)'; ctxA.lineWidth = 3;
  ctxA.beginPath(); ctxA.moveTo(0, 300); ctxA.lineTo(400, 300); ctxA.stroke();
  ctxA.strokeStyle = 'rgba(82, 247, 176, 0.3)';
  ctxA.beginPath(); ctxA.arc(200, 300, 50, 0, Math.PI * 2); ctxA.stroke();

  // Ворота
  ctxA.fillStyle = 'rgba(82, 247, 176, 0.3)';
  ctxA.fillRect(120, 0, 160, 6); ctxA.fillRect(120, 594, 160, 6);

  ctxA.fillStyle = '#ff4757';
  ctxA.beginPath(); ctxA.arc(padB.x, padB.y, padB.r, 0, Math.PI*2); ctxA.fill();

  ctxA.fillStyle = '#52f7b0';
  ctxA.beginPath(); ctxA.arc(padP.x, padP.y, padP.r, 0, Math.PI*2); ctxA.fill();

  ctxA.fillStyle = '#ffffff';
  ctxA.beginPath(); ctxA.arc(puck.x, puck.y, puck.r, 0, Math.PI*2); ctxA.fill();

  requestAnimationFrame(loopAir);
}

// ================= БУЛЛИТЫ =================
const canvasS = document.getElementById('canvasShoot');
const ctxS = canvasS.getContext('2d');
let shootOn = false, sRound = 1, sGoals = 0, gX = 220, gVx = 3.5, aX = 220, aY = 160, pShot = null;

document.getElementById('mode-shootout').onclick = () => {
  if (!myUser) return openMod('modal-auth');
  viewMenu.classList.add('hidden');
  viewShoot.classList.remove('hidden');
  shootOn = true; sRound = 1; sGoals = 0; pShot = null;
  document.getElementById('shoot-round').innerText = '1 / 3';
  document.getElementById('shoot-goals').innerText = '0';
  requestAnimationFrame(loopShoot);
};

document.getElementById('btn-exit-shoot').onclick = () => {
  shootOn = false; viewShoot.classList.add('hidden'); viewMenu.classList.remove('hidden');
};

canvasS.addEventListener('mousemove', e => {
  const r = canvasS.getBoundingClientRect();
  aX = (e.clientX - r.left) * (440 / r.width);
  aY = (e.clientY - r.top) * (540 / r.height);
});

canvasS.addEventListener('click', () => {
  if (!shootOn || pShot) return;
  pShot = { x: 220, y: 470, tx: aX, ty: Math.max(90, Math.min(220, aY)), t: 0 };
  beep('hit');
});

function loopShoot() {
  if (!shootOn) return;
  gX += gVx;
  if (gX < 140 || gX > 300) gVx *= -1;

  if (pShot) {
    pShot.t += 0.05;
    pShot.x = 220 + (pShot.tx - 220) * pShot.t;
    pShot.y = 470 + (pShot.ty - 470) * pShot.t;

    if (pShot.t >= 1) {
      const inNet = pShot.tx >= 90 && pShot.tx <= 350 && pShot.ty >= 80 && pShot.ty <= 220;
      const saved = Math.abs(pShot.tx - gX) < 40;
      if (inNet && !saved) {
        beep('goal'); sGoals++;
        document.getElementById('shoot-goals').innerText = sGoals;
      }
      pShot = null; sRound++;
      if (sRound > 3) return endMatch(sGoals, 3 - sGoals, sGoals >= 2);
      document.getElementById('shoot-round').innerText = `${sRound} / 3`;
    }
  }

  ctxS.fillStyle = '#083327'; ctxS.fillRect(0, 0, 440, 540);
  ctxS.strokeStyle = '#ff4757'; ctxS.lineWidth = 6;
  ctxS.strokeRect(80, 80, 280, 150);
  ctxS.fillStyle = 'rgba(255,255,255,0.06)'; ctxS.fillRect(80, 80, 280, 150);

  // Вратарь
  ctxS.fillStyle = '#ffcf40';
  ctxS.beginPath(); ctxS.arc(gX, 155, 26, 0, Math.PI*2); ctxS.fill();
  ctxS.fillStyle = '#022017'; ctxS.font = 'bold 11px Montserrat';
  ctxS.fillText('🛡️ БИЛЯЛОВ', gX - 32, 160);

  // Прицел
  ctxS.strokeStyle = '#52f7b0'; ctxS.lineWidth = 2;
  ctxS.beginPath(); ctxS.arc(aX, Math.max(90, Math.min(220, aY)), 12, 0, Math.PI*2); ctxS.stroke();

  // Шайба
  const px = pShot ? pShot.x : 220, py = pShot ? pShot.y : 470;
  ctxS.fillStyle = '#ffffff';
  ctxS.beginPath(); ctxS.arc(px, py, 11, 0, Math.PI*2); ctxS.fill();

  requestAnimationFrame(loopShoot);
}

// ЗАВЕРШЕНИЕ МАТЧА
async function endMatch(userScore, botScore, isWin) {
  airOn = false; shootOn = false;
  const res = await fetch('/api/game/match', {
    method: 'POST', headers: { 'Content-Type':'application/json', 'Authorization': `Bearer ${myToken}` },
    body: JSON.stringify({ userScore, botScore, isWin })
  });
  const data = await res.json();
  if (res.ok) {
    setAuth(data.user);
    const sign = data.delta >= 0 ? `+${data.delta}` : `${data.delta}`;
    popAlert(isWin ? '🎉 ПОБЕДА!' : 'ПОРАЖЕНИЕ', `Счёт: ${userScore}:${botScore}\nРейтинг: ${sign} PTS | Опыт: +${data.xpGain} XP`);
  }
  viewAir.classList.add('hidden');
  viewShoot.classList.add('hidden');
  viewMenu.classList.remove('hidden');
}

checkAuth();
