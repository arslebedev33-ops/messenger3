const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const fs = require('fs');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

const DATA_FILE = __dirname + '/dialogs.json';
let dialogs = {};
try {
  if (fs.existsSync(DATA_FILE)) dialogs = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
} catch (e) { dialogs = {}; }
function saveData() {
  try { fs.writeFileSync(DATA_FILE, JSON.stringify(dialogs)); } catch (e) {}
}

let globalHistory = [];
try {
  if (fs.existsSync(__dirname + '/global.json')) {
    globalHistory = JSON.parse(fs.readFileSync(__dirname + '/global.json', 'utf8'));
  }
} catch (e) { globalHistory = []; }
function saveGlobal() {
  try { fs.writeFileSync(__dirname + '/global.json', JSON.stringify(globalHistory.slice(-200))); } catch (e) {}
}

const ADMIN_NAME = 'print';
const ADMIN_PASS = process.env.ADMIN_PASS || 'ars3636';
const users = new Map();
const knownUsers = new Set();
const bannedUsers = new Set();

function dialogKey(a, b) {
  return [a, b].sort().join('__');
}

app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="manifest" href="/manifest.json">
<title>Mini Messenger</title>
<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #1a1a1a; color: #fff; min-height: 100vh; display: flex; justify-content: center; align-items: center; padding: 16px; }
.card { background: #121212; border-radius: 16px; width: 100%; max-width: 480px; height: 90vh; max-height: 700px; display: flex; flex-direction: column; box-shadow: 0 20px 60px rgba(0,0,0,.5); overflow: hidden; }
.header { padding: 14px 18px; background: #4f46e5; display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.header h1 { font-size: 17px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.header-btns { display: flex; gap: 6px; flex-shrink: 0; }
.icon-btn { background: rgba(255,255,255,.15); border: none; color: #fff; border-radius: 10px; width: 36px; height: 36px; font-size: 18px; cursor: pointer; display: flex; align-items: center; justify-content: center; }
.icon-btn:hover { background: rgba(255,255,255,.28); }
.screen { flex: 1; display: flex; flex-direction: column; overflow: hidden; }
.center { flex: 1; display: flex; flex-direction: column; justify-content: center; align-items: center; padding: 24px; gap: 12px; }
input[type="text"], input[type="password"] { width: 100%; padding: 12px 16px; border: 1px solid #333; border-radius: 12px; background: #1f1f1f; color: #fff; font-size: 15px; outline: none; }
input:focus { border-color: #4f46e5; }
.btn { background: #4f46e5; color: #fff; border: none; border-radius: 12px; padding: 12px 20px; font-size: 15px; cursor: pointer; font-weight: 600; width: 100%; }
.btn:hover { background: #4338ca; }
.btn-sm { width: auto; padding: 8px 14px; font-size: 14px; }
.messages { flex: 1; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 8px; background: #2b2b2b; }
.msg { max-width: 78%; padding: 9px 13px; border-radius: 14px; font-size: 14px; word-break: break-word; position: relative; }
.msg.own { align-self: flex-end; background: #4f46e5; }
.msg.other { align-self: flex-start; background: #3d3d3d; }
.msg.gift { font-size: 40px; text-align: center; padding: 12px 18px; }
.msg img { max-width: 100%; border-radius: 8px; display: block; margin-top: 4px; cursor: pointer; }
.msg .author { font-size: 11px; opacity: .7; margin-bottom: 3px; }
.msg .time { font-size: 10px; opacity: .6; margin-top: 4px; text-align: right; }
.msg .del-btn { position: absolute; top: 4px; right: 4px; background: rgba(0,0,0,.5); border: none; color: #ff6b6b; border-radius: 6px; width: 24px; height: 24px; cursor: pointer; font-size: 14px; display: none; }
.msg:hover .del-btn { display: block; }
.system { align-self: center; font-size: 12px; color: #bbb; background: #3d3d3d; padding: 3px 10px; border-radius: 10px; }
.input-row { display: flex; padding: 10px; background: #0a0a0a; gap: 6px; align-items: center; }
.input-row input { flex: 1; min-width: 0; }
.typing { font-size: 12px; color: #aaa; padding: 0 14px 6px; height: 18px; }
.user-list { flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 8px; }
.user-item { padding: 14px; background: #1f1f1f; border-radius: 12px; cursor: pointer; display: flex; justify-content: space-between; align-items: center; gap: 10px; }
.user-item:hover { background: #2a2a2a; }
.user-item .status { font-size: 11px; color: #4ade80; flex-shrink: 0; }
.user-item .status.off { color: #888; }
.settings-item { padding: 14px; background: #1f1f1f; border-radius: 12px; margin-bottom: 8px; }
.gift-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; padding: 16px; }
.gift-btn { font-size: 36px; background: #1f1f1f; border: 2px solid transparent; border-radius: 12px; padding: 10px; cursor: pointer; }
.gift-btn:hover { border-color: #4f46e5; }
.emoji-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 4px; padding: 8px 14px; background: #0a0a0a; }
.emoji-btn { font-size: 24px; background: none; border: none; cursor: pointer; padding: 4px; border-radius: 6px; }
.emoji-btn:hover { background: #1f1f1f; }
.hidden { display: none !important; }
.note { font-size: 12px; color: #888; text-align: center; padding: 8px; }
</style>
</head>
<body>
<div class="card">
  <div class="header">
    <h1 id="chatTitle">💬 Общий чат</h1>
    <div class="header-btns">
      <button class="icon-btn hidden" id="settingsBtn" title="Настройки">⚙️</button>
      <button class="icon-btn hidden" id="adminBtn" title="Админ-панель">🔐</button>
      <button class="icon-btn" id="searchBtn" title="Поиск людей">🔍</button>
      <button class="icon-btn hidden" id="backBtn" title="Назад">←</button>
    </div>
  </div>

  <div class="screen center" id="screenLogin">
    <h2>Вход</h2>
    <input type="text" id="usernameInput" placeholder="Твоё имя (латиницей)" maxlength="20" />
    <button class="btn" id="loginBtn">Войти</button>
    <div class="note">Имя сохранится на этом устройстве</div>
  </div>

  <div class="screen hidden" id="screenChat">
    <div class="messages" id="messages"></div>
    <div class="typing" id="typingIndicator"></div>
    <div class="emoji-grid hidden" id="emojiGrid">
      <button class="emoji-btn">😀</button><button class="emoji-btn">😂</button><button class="emoji-btn">❤️</button><button class="emoji-btn">👍</button><button class="emoji-btn">🔥</button><button class="emoji-btn">🎉</button>
      <button class="emoji-btn">😎</button><button class="emoji-btn">😢</button><button class="emoji-btn">😡</button><button class="emoji-btn">🤔</button><button class="emoji-btn">👏</button><button class="emoji-btn">🙏</button>
    </div>
    <div class="input-row">
      <button class="icon-btn" id="emojiBtn" title="Эмодзи">😀</button>
      <button class="icon-btn" id="giftBtn" title="Подарки">🎁</button>
      <button class="icon-btn" id="imgBtn" title="Картинка">🖼️</button>
      <input type="file" id="fileInput" accept="image/*" style="display:none" />
      <input type="text" id="msgInput" placeholder="Напиши сообщение..." />
      <button class="btn btn-sm" id="sendBtn">→</button>
    </div>
  </div>

  <div class="screen hidden" id="screenUsers">
    <div style="padding:14px">
      <input type="text" id="userSearchInput" placeholder="Поиск по имени..." />
    </div>
    <div class="user-list" id="usersList"></div>
  </div>

  <div class="screen hidden" id="screenSettings">
    <div class="user-list">
      <div class="settings-item">
        <div class="note">Сменить имя</div>
        <input type="text" id="newNameInput" placeholder="Новое имя" maxlength="20" />
        <button class="btn btn-sm" id="changeNameBtn" style="margin-top:8px">Сохранить</button>
      </div>
      <div class="settings-item">
        <div class="note">Текущее имя: <span id="currentNameLabel"></span></div>
      </div>
      <div class="settings-item">
        <div class="note">Уведомления</div>
        <button class="btn btn-sm" id="notifyBtn">Включить уведомления</button>
      </div>
    </div>
  </div>

  <div class="screen hidden" id="screenGifts">
    <div class="note">Выбери подарок</div>
    <div class="gift-grid" id="giftGrid">
      <button class="gift-btn" data-gift="🎂">🎂</button>
      <button class="gift-btn" data-gift="🎉">🎉</button>
      <button class="gift-btn" data-gift="❤️">❤️</button>
      <button class="gift-btn" data-gift="🌹">🌹</button>
      <button class="gift-btn" data-gift="🍕">🍕</button>
      <button class="gift-btn" data-gift="🎁">🎁</button>
    </div>
  </div>

  <div class="screen hidden" id="screenAdmin">
    <div class="center" id="adminPassScreen">
      <h2>Админ-вход</h2>
      <input type="password" id="adminPassInput" placeholder="Пароль" />
      <button class="btn" id="adminLoginBtn">Войти</button>
    </div>
    <div class="user-list hidden" id="adminList"></div>
    <div class="messages hidden" id="adminMessages"></div>
  </div>
</div>

<script src="/socket.io/socket.io.js"></script>
<script>
const socket = io();
let myName = localStorage.getItem('username') || '';
let currentMode = 'global';
let currentPartner = null;
let adminAuthed = false;
let typingTimer = null;

const ADMIN_NAME = 'print';
const $ = (id) => document.getElementById(id);

function show(screenId) {
  ['screenLogin','screenChat','screenUsers','screenSettings','screenGifts','screenAdmin'].forEach(id => {
    $(id).classList.toggle('hidden', id !== screenId);
  });
  $('backBtn').classList.toggle('hidden', screenId === 'screenLogin' || screenId === 'screenChat');
  $('searchBtn').classList.toggle('hidden', screenId !== 'screenChat');
  $('settingsBtn').classList.toggle('hidden', screenId === 'screenLogin' || screenId === 'screenAdmin');
  $('adminBtn').classList.toggle('hidden', myName !== ADMIN_NAME || screenId === 'screenLogin' || screenId === 'screenAdmin');
}

function formatTime(ts) {
  return new Date(ts).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

function playNotification() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 800;
    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  } catch (e) {}
  if (navigator.vibrate) navigator.vibrate(100);
}

function addMessage(msg, own) {
  const el = document.createElement('div');
  el.className = 'msg ' + (msg.gift ? 'gift ' : '') + (own ? 'own' : 'other');
  el.dataset.msgId = msg.id || '';
  if (!own) {
    const a = document.createElement('div');
    a.className = 'author';
    a.textContent = msg.user;
    el.appendChild(a);
  }
  if (msg.image) {
    const img = document.createElement('img');
    img.src = msg.image;
    img.onclick = () => window.open(msg.image, '_blank');
    el.appendChild(img);
  } else {
    const t = document.createElement('div');
    t.textContent = msg.text;
    if (msg.gift) t.style.fontSize = '40px';
    el.appendChild(t);
  }
  const time = document.createElement('div');
  time.className = 'time';
  time.textContent = formatTime(msg.time);
  el.appendChild(time);
  if (myName === ADMIN_NAME) {
    const del = document.createElement('button');
    del.className = 'del-btn';
    del.textContent = '🗑️';
    del.addEventListener('click', () => {
      socket.emit('delete_message', { id: msg.id, mode: currentMode, key: currentMode === 'global' ? 'global' : dialogKey(myName, currentPartner) });
    });
    el.appendChild(del);
  }
  $('messages').appendChild(el);
  $('messages').scrollTop = $('messages').scrollHeight;
  if (!own) {
    playNotification();
  }
}

function addSystem(text) {
  const el = document.createElement('div');
  el.className = 'system';
  el.textContent = text;
  $('messages').appendChild(el);
  $('messages').scrollTop = $('messages').scrollHeight;
}

function joinGlobal() {
  currentMode = 'global';
  currentPartner = null;
  $('chatTitle').textContent = '💬 Общий чат';
  $('messages').innerHTML = '';
  socket.emit('join_global', myName);
  show('screenChat');
}

function openPrivate(partner) {
  currentMode = 'private';
  currentPartner = partner;
  $('chatTitle').textContent = '💬 ' + partner;
  $('messages').innerHTML = '';
  socket.emit('open_private', { a: myName, b: partner });
  show('screenChat');
}

$('loginBtn').addEventListener('click', () => {
  const name = $('usernameInput').value.trim().toLowerCase();
  if (!name) return;
  myName = name;
  localStorage.setItem('username', myName);
  socket.emit('register', myName);
  joinGlobal();
});

$('sendBtn').addEventListener('click', sendMessage);
$('msgInput').addEventListener('keydown', e => {
  if (e.key === 'Enter') sendMessage();
});

$('msgInput').addEventListener('input', () => {
  if (!myName) return;
  if (currentMode === 'global') {
    socket.emit('typing', { user: myName, target: 'global' });
  } else {
    socket.emit('typing', { user: myName, target: 'private', partner: currentPartner });
  }
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => {
    socket.emit('stop_typing', { user: myName });
  }, 1500);
});

function sendMessage() {
  const text = $('msgInput').value.trim();
  if (!text) return;
  if (currentMode === 'global') {
    socket.emit('global_message', { user: myName, text, gift: false });
  } else {
    socket.emit('private_message', { a: myName, b: currentPartner, text, gift: false });
  }
  $('msgInput').value = '';
  socket.emit('stop_typing', { user: myName });
}

$('emojiBtn').addEventListener('click', () => {
  $('emojiGrid').classList.toggle('hidden');
});

document.querySelectorAll('.emoji-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    $('msgInput').value += btn.textContent;
    $('msgInput').focus();
  });
});

$('giftBtn').addEventListener('click', () => {
  show('screenGifts');
});

document.querySelectorAll('.gift-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const gift = btn.dataset.gift;
    if (currentMode === 'global') {
      socket.emit('global_message', { user: myName, text: gift, gift: true });
    } else {
      socket.emit('private_message', { a: myName, b: currentPartner, text: gift, gift: true });
    }
    show('screenChat');
  });
});

$('imgBtn').addEventListener('click', () => $('fileInput').click());
$('fileInput').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > 500 * 1024) {
    alert('Картинка слишком большая (макс. 500 КБ)');
    e.target.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    if (currentMode === 'global') {
      socket.emit('global_image', { user: myName, image: reader.result });
    } else {
      socket.emit('private_image', { a: myName, b: currentPartner, image: reader.result });
    }
    e.target.value = '';
  };
  reader.readAsDataURL(file);
});

$('searchBtn').addEventListener('click', () => {
  socket.emit('get_users');
  show('screenUsers');
});

$('settingsBtn').addEventListener('click', () => {
  $('currentNameLabel').textContent = myName;
  $('newNameInput').value = myName;
  show('screenSettings');
});

$('changeNameBtn').addEventListener('click', () => {
  const newName = $('newNameInput').value.trim().toLowerCase();
  if (!newName || newName === myName) return;
  const oldName = myName;
  myName = newName;
  localStorage.setItem('username', myName);
  socket.emit('change_name', { oldName, newName });
  $('currentNameLabel').textContent = myName;
  alert('Имя изменено на ' + myName);
  show('screenChat');
});

$('notifyBtn').addEventListener('click', () => {
  if ('Notification' in window) {
    Notification.requestPermission().then(p => {
      if (p === 'granted') alert('Уведомления включены!');
      else alert('Уведомления не разрешены');
    });
  } else {
    alert('Браузер не поддерживает уведомления');
  }
});

$('backBtn').addEventListener('click', () => {
  joinGlobal();
});

$('userSearchInput').addEventListener('input', (e) => {
  const q = e.target.value.toLowerCase();
  document.querySelectorAll('.user-item').forEach(el => {
    el.style.display = el.dataset.name.includes(q) ? '' : 'none';
  });
});

$('adminBtn').addEventListener('click', () => {
  if (adminAuthed) {
    socket.emit('admin_list');
    show('screenAdmin');
    $('adminPassScreen').classList.add('hidden');
    $('adminList').classList.remove('hidden');
    $('adminMessages').classList.add('hidden');
    return;
  }
  show('screenAdmin');
  $('adminPassScreen').classList.remove('hidden');
  $('adminList').classList.add('hidden');
  $('adminMessages').classList.add('hidden');
});

$('adminLoginBtn').addEventListener('click', () => {
  const pass = $('adminPassInput').value;
  socket.emit('admin_login', pass);
});

$('adminPassInput').addEventListener('keydown', e => {
  if (e.key === 'Enter') $('adminLoginBtn').click();
});

socket.on('global_history', (list) => {
  $('messages').innerHTML = '';
  list.forEach(m => addMessage(m, m.user === myName));
});

socket.on('global_message', (m) => {
  if (currentMode === 'global') addMessage(m, m.user === myName);
});

socket.on('global_image', (m) => {
  if (currentMode === 'global') addMessage(m, m.user === myName);
});

socket.on('private_history', (list) => {
  $('messages').innerHTML = '';
  list.forEach(m => addMessage({ id: m.id, user: m.from, text: m.text, time: m.time, gift: m.gift, image: m.image }, m.from === myName));
});

socket.on('private_message', (m) => {
  if (currentMode === 'private') {
    addMessage({ id: m.id, user: m.from, text: m.text, time: m.time, gift: m.gift, image: m.image }, m.from === myName);
  }
});

socket.on('users_list', (list) => {
  const el = $('usersList');
  el.innerHTML = '';
  list.forEach(u => {
    const div = document.createElement('div');
    div.className = 'user-item';
    div.dataset.name = u.name;
    div.innerHTML = '<span>' + u.name + '</span><span class="status ' + (u.online ? '' : 'off') + '">' + (u.online ? 'онлайн' : 'был(а)') + '</span>';
    div.addEventListener('click', () => openPrivate(u.name));
    el.appendChild(div);
  });
});

socket.on('typing', ({ user, target }) => {
  if (user === myName) return;
  if (currentMode === 'global' && target === 'global') {
    $('typingIndicator').textContent = user + ' печатает...';
  } else if (currentMode === 'private') {
    $('typingIndicator').textContent = 'печатает...';
  }
});

socket.on('stop_typing', () => {
  $('typingIndicator').textContent = '';
});

socket.on('admin_ok', () => {
  adminAuthed = true;
  socket.emit('admin_list');
  $('adminPassScreen').classList.add('hidden');
  $('adminList').classList.remove('hidden');
  $('adminMessages').classList.add('hidden');
});

socket.on('admin_dialogs', (list) => {
  const el = $('adminList');
  el.innerHTML = '<div class="note">Все диалоги</div>';
  list.forEach(item => {
    const div = document.createElement('div');
    div.className = 'user-item';
    div.innerHTML = '<span>' + item.title + '</span><span class="status">' + item.count + '</span>';
    div.addEventListener('click', () => socket.emit('admin_read', item.key));
    el.appendChild(div);
  });
  const back = document.createElement('button');
  back.className = 'btn btn-sm';
  back.textContent = '← Назад';
  back.style.margin = '8px 16px';
  back.addEventListener('click', () => {
    $('adminList').classList.add('hidden');
    $('adminMessages').classList.add('hidden');
    $('adminPassScreen').classList.remove('hidden');
    adminAuthed = false;
    joinGlobal();
  });
  el.appendChild(back);
});

socket.on('admin_dialog_content', ({ title, messages }) => {
  const el = $('adminMessages');
  el.innerHTML = '<div class="note">' + title + '</div>';
  el.classList.remove('hidden');
  $('adminList').classList.add('hidden');
  messages.forEach(msg => {
    const div = document.createElement('div');
    div.className = 'msg ' + (msg.user === ADMIN_NAME || msg.from === ADMIN_NAME ? 'own' : 'other');
    const a = document.createElement('div');
    a.className = 'author';
    a.textContent = msg.user || msg.from;
    div.appendChild(a);
    const t = document.createElement('div');
    t.textContent = msg.text;
    div.appendChild(t);
    const time = document.createElement('div');
    time.className = 'time';
    time.textContent = formatTime(msg.time);
    div.appendChild(time);
    el.appendChild(div);
  });
  const back = document.createElement('button');
  back.className = 'btn btn-sm';
  back.textContent = '← К списку';
  back.style.margin = '8px 16px';
  back.addEventListener('click', () => {
    $('adminMessages').classList.add('hidden');
    $('adminList').classList.remove('hidden');
  });
  el.appendChild(back);
  el.scrollTop = el.scrollHeight;
});

socket.on('message_deleted', ({ mode, key, id }) => {
  document.querySelectorAll('.msg').forEach(el => {
    if (el.dataset.msgId === String(id)) el.remove();
  });
});

socket.on('system', addSystem);
socket.on('error_msg', (t) => alert(t));

if (myName) $('usernameInput').value = myName;
</script>
</body>
</html>`);
});

app.get('/sw.js', (req, res) => res.sendFile(__dirname + '/sw.js'));
app.get('/manifest.json', (req, res) => res.sendFile(__dirname + '/manifest.json'));

function dialogKey(a, b) { return [a, b].sort().join('__'); }

io.on('connection', (socket) => {
  let currentUser = null;

  socket.on('register', (name) => {
    if (!name) return;
    currentUser = name;
    users.set(socket.id, name);
    knownUsers.add(name);
    socket.join('user:' + name);
  });

  socket.on('change_name', ({ oldName, newName }) => {
    if (!oldName || !newName) return;
    knownUsers.add(newName);
    currentUser = newName;
    users.set(socket.id, newName);
    socket.leave('user:' + oldName);
    socket.join('user:' + newName);
  });

  socket.on('join_global', (name) => {
    currentUser = name;
    socket.join('global');
    socket.emit('global_history', globalHistory);
  });

  socket.on('global_message', ({ user, text, gift }) => {
    if (!user || !text || !text.trim()) return;
    const id = Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    const msg = { id, user, text: text.trim().slice(0, 2000), time: Date.now(), gift: !!gift };
    globalHistory.push(msg);
    if (globalHistory.length > 200) globalHistory.shift();
    saveGlobal();
    io.to('global').emit('global_message', msg);
  });

  socket.on('global_image', ({ user, image }) => {
    if (!user || !image || !image.startsWith('data:image/')) return;
    const id = Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    const msg = { id, user, image, time: Date.now() };
    globalHistory.push(msg);
    if (globalHistory.length > 100) globalHistory.shift();
    saveGlobal();
    io.to('global').emit('global_image', msg);
  });

  socket.on('open_private', ({ a, b }) => {
    const key = dialogKey(a, b);
    socket.join('private:' + key);
    socket.emit('private_history', dialogs[key] || []);
  });

  socket.on('private_message', ({ a, b, text, gift }) => {
    if (!a || !b || !text || !text.trim()) return;
    const key = dialogKey(a, b);
    if (!dialogs[key]) dialogs[key] = [];
    const id = Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    const msg = { id, from: a, text: text.trim().slice(0, 2000), time: Date.now(), gift: !!gift };
    dialogs[key].push(msg);
    if (dialogs[key].length > 500) dialogs[key].shift();
    saveData();
    io.to('private:' + key).emit('private_message', msg);
  });

  socket.on('private_image', ({ a, b, image }) => {
    if (!a || !b || !image || !image.startsWith('data:image/')) return;
    const key = dialogKey(a, b);
    if (!dialogs[key]) dialogs[key] = [];
    const id = Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    const msg = { id, from: a, image, time: Date.now() };
    dialogs[key].push(msg);
    if (dialogs[key].length > 200) dialogs[key].shift();
    saveData();
    io.to('private:' + key).emit('private_message', msg);
  });

  socket.on('typing', ({ user, target, partner }) => {
    if (!user) return;
    if (target === 'global') {
      socket.to('global').emit('typing', { user, target: 'global' });
    } else if (target === 'private' && partner) {
      const key = dialogKey(user, partner);
      socket.to('private:' + key).emit('typing', { user, target: 'private' });
    }
  });

  socket.on('stop_typing', () => {
    socket.emit('stop_typing');
    io.emit('stop_typing');
  });

  socket.on('get_users', () => {
    const onlineNames = new Set(Array.from(users.values()));
    const all = Array.from(knownUsers).map(name => ({
      name,
      online: onlineNames.has(name)
    }));
    socket.emit('users_list', all);
  });

  socket.on('delete_message', ({ id, mode, key }) => {
    if (currentUser !== ADMIN_NAME) return;
    if (mode === 'global') {
      const idx = globalHistory.findIndex(m => m.id === id);
      if (idx !== -1) {
        globalHistory.splice(idx, 1);
        saveGlobal();
        io.to('global').emit('message_deleted', { mode: 'global', key: 'global', id });
      }
    } else if (key) {
      if (dialogs[key]) {
        const idx = dialogs[key].findIndex(m => m.id === id);
        if (idx !== -1) {
          dialogs[key].splice(idx, 1);
          saveData();
          io.to('private:' + key).emit('message_deleted', { mode: 'private', key, id });
        }
      }
    }
  });

  socket.on('admin_login', (pass) => {
    if (currentUser === ADMIN_NAME && pass === ADMIN_PASS) {
      socket.emit('admin_ok');
    } else {
      socket.emit('error_msg', 'Неверный пароль');
    }
  });

  socket.on('admin_list', () => {
    const list = [];
    list.push({ key: 'global', title: 'Общий чат', count: globalHistory.length });
    Object.keys(dialogs).forEach(key => {
      const [a, b] = key.split('__');
      list.push({ key, title: a + ' ↔ ' + b, count: dialogs[key].length });
    });
    socket.emit('admin_dialogs', list);
  });

  socket.on('admin_read', (key) => {
    if (key === 'global') {
      socket.emit('admin_dialog_content', { title: 'Общий чат', messages: globalHistory });
    } else {
      const [a, b] = key.split('__');
      socket.emit('admin_dialog_content', { title: a + ' ↔ ' + b, messages: dialogs[key] || [] });
    }
  });

  socket.on('disconnect', () => {
    users.delete(socket.id);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('http://localhost:' + PORT));
server.listen(PORT, () => console.log('http://localhost:' + PORT));
