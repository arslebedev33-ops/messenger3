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

const users = new Map();
const knownUsers = new Set();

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
.header h1 { font-size: 17px; white-space: nowrap; }
.header-btns { display: flex; gap: 6px; }
.icon-btn { background: rgba(255,255,255,.15); border: none; color: #fff; border-radius: 10px; width: 36px; height: 36px; font-size: 18px; cursor: pointer; display: flex; align-items: center; justify-content: center; }
.icon-btn:hover { background: rgba(255,255,255,.28); }
.screen { flex: 1; display: flex; flex-direction: column; overflow: hidden; }
.center { flex: 1; display: flex; flex-direction: column; justify-content: center; align-items: center; padding: 24px; gap: 12px; }
input[type="text"] { width: 100%; padding: 12px 16px; border: 1px solid #333; border-radius: 12px; background: #1f1f1f; color: #fff; font-size: 15px; outline: none; }
input:focus { border-color: #4f46e5; }
.btn { background: #4f46e5; color: #fff; border: none; border-radius: 12px; padding: 12px 20px; font-size: 15px; cursor: pointer; font-weight: 600; width: 100%; }
.btn:hover { background: #4338ca; }
.btn-sm { width: auto; padding: 8px 14px; font-size: 14px; }
.messages { flex: 1; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 8px; background: #2b2b2b; }
.msg { max-width: 78%; padding: 9px 13px; border-radius: 14px; font-size: 14px; word-break: break-word; }
.msg.own { align-self: flex-end; background: #4f46e5; }
.msg.other { align-self: flex-start; background: #3d3d3d; }
.msg .author { font-size: 11px; opacity: .7; margin-bottom: 3px; }
.msg .time { font-size: 10px; opacity: .6; margin-top: 4px; text-align: right; }
.system { align-self: center; font-size: 12px; color: #bbb; background: #3d3d3d; padding: 3px 10px; border-radius: 10px; }
.input-row { display: flex; padding: 10px; background: #0a0a0a; gap: 6px; align-items: center; }
.input-row input { flex: 1; min-width: 0; }
.user-list { flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 8px; }
.user-item { padding: 14px; background: #1f1f1f; border-radius: 12px; cursor: pointer; display: flex; justify-content: space-between; align-items: center; }
.user-item:hover { background: #2a2a2a; }
.user-item .status { font-size: 11px; color: #4ade80; }
.user-item .status.off { color: #888; }
.hidden { display: none !important; }
.note { font-size: 12px; color: #888; text-align: center; padding: 8px; }
</style>
</head>
<body>
<div class="card">
  <div class="header">
    <h1 id="chatTitle">💬 Общий чат</h1>
    <div class="header-btns">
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
    <div class="input-row">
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
</div>

<script src="/socket.io/socket.io.js"></script>
<script>
const socket = io();
let myName = localStorage.getItem('username') || '';
let currentMode = 'global';
let currentPartner = null;

const $ = (id) => document.getElementById(id);

function show(screenId) {
  ['screenLogin','screenChat','screenUsers'].forEach(id => {
    $(id).classList.toggle('hidden', id !== screenId);
  });
  $('backBtn').classList.toggle('hidden', screenId !== 'screenUsers');
  $('searchBtn').classList.toggle('hidden', screenId !== 'screenChat');
}

function formatTime(ts) {
  return new Date(ts).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

function addMessage(msg, own) {
  const el = document.createElement('div');
  el.className = 'msg ' + (own ? 'own' : 'other');
  if (!own) {
    const a = document.createElement('div');
    a.className = 'author';
    a.textContent = msg.user;
    el.appendChild(a);
  }
  const t = document.createElement('div');
  t.textContent = msg.text;
  el.appendChild(t);
  const time = document.createElement('div');
  time.className = 'time';
  time.textContent = formatTime(msg.time);
  el.appendChild(time);
  $('messages').appendChild(el);
  $('messages').scrollTop = $('messages').scrollHeight;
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
$('msgInput').addEventListener('keydown', e => { if (e.key === 'Enter') sendMessage(); });

function sendMessage() {
  const text = $('msgInput').value.trim();
  if (!text) return;
  if (currentMode === 'global') {
    socket.emit('global_message', { user: myName, text });
  } else {
    socket.emit('private_message', { a: myName, b: currentPartner, text });
  }
  $('msgInput').value = '';
}

$('searchBtn').addEventListener('click', () => {
  socket.emit('get_users');
  show('screenUsers');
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

socket.on('global_history', (list) => {
  $('messages').innerHTML = '';
  list.forEach(m => addMessage(m, m.user === myName));
});

socket.on('global_message', (m) => {
  if (currentMode === 'global') addMessage(m, m.user === myName);
});

socket.on('private_history', (list) => {
  $('messages').innerHTML = '';
  list.forEach(m => addMessage({ user: m.from, text: m.text, time: m.time }, m.from === myName));
});

socket.on('private_message', (m) => {
  if (currentMode === 'private') {
    addMessage({ user: m.from, text: m.text, time: m.time }, m.from === myName);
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

  socket.on('join_global', (name) => {
    currentUser = name;
    socket.leave('private');
    socket.join('global');
    socket.emit('global_history', globalHistory);
  });

  socket.on('global_message', ({ user, text }) => {
    if (!user || !text || !text.trim()) return;
    const msg = { user, text: text.trim().slice(0, 2000), time: Date.now() };
    globalHistory.push(msg);
    if (globalHistory.length > 200) globalHistory.shift();
    saveGlobal();
    io.to('global').emit('global_message', msg);
  });

  socket.on('open_private', ({ a, b }) => {
    const key = dialogKey(a, b);
    socket.join('private:' + key);
    socket.emit('private_history', dialogs[key] || []);
  });

  socket.on('private_message', ({ a, b, text }) => {
    if (!a || !b || !text || !text.trim()) return;
    const key = dialogKey(a, b);
    if (!dialogs[key]) dialogs[key] = [];
    const msg = { from: a, text: text.trim().slice(0, 2000), time: Date.now() };
    dialogs[key].push(msg);
    if (dialogs[key].length > 500) dialogs[key].shift();
    saveData();
    io.to('private:' + key).emit('private_message', msg);
  });

  socket.on('get_users', () => {
    const onlineNames = new Set(Array.from(users.values()));
    const all = Array.from(knownUsers).map(name => ({
      name,
      online: onlineNames.has(name)
    }));
    socket.emit('users_list', all);
  });

  socket.on('disconnect', () => {
    users.delete(socket.id);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('http://localhost:' + PORT));
