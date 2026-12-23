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
  try { fs.writeFileSync(DATA_FILE, JSON.stringify(dialogs).slice(0, 5 * 1024 * 1024)); } catch (e) {}
}

const ADMIN_NAME = 'admin';
const ADMIN_PASS = 'admin123';

app.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mini Messenger</title>
<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #1a1a1a; color: #fff; min-height: 100vh; display: flex; justify-content: center; align-items: center; padding: 16px; }
.card { background: #121212; border-radius: 16px; width: 100%; max-width: 480px; height: 90vh; max-height: 700px; display: flex; flex-direction: column; box-shadow: 0 20px 60px rgba(0,0,0,.5); overflow: hidden; }
.header { padding: 16px 20px; background: #4f46e5; display: flex; justify-content: space-between; align-items: center; }
.header h1 { font-size: 18px; }
.screen { flex: 1; display: flex; flex-direction: column; overflow: hidden; }
.center { flex: 1; display: flex; flex-direction: column; justify-content: center; align-items: center; padding: 24px; gap: 12px; }
input[type="text"], input[type="password"] { width: 100%; padding: 12px 16px; border: 1px solid #333; border-radius: 12px; background: #1f1f1f; color: #fff; font-size: 15px; outline: none; }
input:focus { border-color: #4f46e5; }
.btn { background: #4f46e5; color: #fff; border: none; border-radius: 12px; padding: 12px 20px; font-size: 15px; cursor: pointer; font-weight: 600; width: 100%; }
.btn:hover { background: #4338ca; }
.btn-sm { width: auto; padding: 8px 16px; font-size: 14px; }
.dialogs { flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 8px; }
.dialog-item { padding: 14px; background: #1f1f1f; border-radius: 12px; cursor: pointer; display: flex; justify-content: space-between; align-items: center; }
.dialog-item:hover { background: #2a2a2a; }
.dialog-name { font-weight: 600; }
.dialog-last { font-size: 12px; color: #888; }
.messages { flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 8px; background: #2b2b2b; }
.msg { max-width: 75%; padding: 10px 14px; border-radius: 14px; font-size: 14px; word-break: break-word; }
.msg.own { align-self: flex-end; background: #4f46e5; }
.msg.other { align-self: flex-start; background: #3d3d3d; }
.msg .author { font-size: 11px; opacity: .7; margin-bottom: 3px; }
.msg .time { font-size: 10px; opacity: .6; margin-top: 4px; text-align: right; }
.input-row { display: flex; padding: 12px; background: #0a0a0a; gap: 8px; }
.input-row input { flex: 1; }
.back-btn { background: #333; color: #fff; border: none; border-radius: 10px; padding: 6px 12px; font-size: 13px; cursor: pointer; margin-right: 10px; }
.hidden { display: none !important; }
.note { font-size: 12px; color: #888; text-align: center; padding: 8px; }
</style>
</head>
<body>
<div class="card">
  <div class="header">
    <h1>💬 Mini Messenger</h1>
    <button class="back-btn hidden" id="backBtn">←</button>
  </div>

  <!-- Экран 1: вход -->
  <div class="screen center" id="screenLogin">
    <h2>Вход</h2>
    <input type="text" id="usernameInput" placeholder="Твой ник (латиницей)" maxlength="20" />
    <button class="btn" id="loginBtn">Войти</button>
    <div class="note">Ник сохранится на этом устройстве</div>
  </div>

  <!-- Экран 2: список диалогов -->
  <div class="screen hidden" id="screenDialogs">
    <div class="center" style="padding:16px;justify-content:flex-start;flex:0">
      <input type="text" id="searchInput" placeholder="Найти ник (например, maks)" />
      <button class="btn" id="startChatBtn">Найти и написать</button>
    </div>
    <div class="dialogs" id="dialogsList"></div>
  </div>

  <!-- Экран 3: чат -->
  <div class="screen hidden" id="screenChat">
    <div class="note" id="chatTitle"></div>
    <div class="messages" id="messages"></div>
    <div class="input-row">
      <input type="text" id="msgInput" placeholder="Напиши сообщение..." />
      <button class="btn btn-sm" id="sendBtn">→</button>
    </div>
  </div>

  <!-- Экран админа -->
  <div class="screen hidden" id="screenAdmin">
    <div class="center" style="justify-content:flex-start;flex:0;padding:16px">
      <input type="password" id="adminPassInput" placeholder="Пароль админа" />
      <button class="btn" id="adminLoginBtn">Войти как админ</button>
    </div>
    <div class="dialogs" id="adminList"></div>
  </div>
</div>

<script src="/socket.io/socket.io.js"></script>
<script>
const socket = io();
let myName = localStorage.getItem('username') || '';
let currentDialogKey = null;

const $ = (id) => document.getElementById(id);

function show(screenId) {
  ['screenLogin', 'screenDialogs', 'screenChat', 'screenAdmin'].forEach(id => {
    $(id).classList.toggle('hidden', id !== screenId);
  });
  $('backBtn').classList.toggle('hidden', screenId === 'screenLogin' || screenId === 'screenAdmin');
}

function dialogKey(a, b) {
  return [a, b].sort().join('__');
}

function openDialogWith(partner) {
  if (!partner || partner === myName) return;
  currentDialogKey = dialogKey(myName, partner);
  $('chatTitle').textContent = 'Чат с ' + partner;
  $('messages').innerHTML = '';
  socket.emit('open_dialog', { key: currentDialogKey, a: myName, b: partner });
  show('screenChat');
}

function formatTime(ts) {
  return new Date(ts).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

function addMessageToChat(msg) {
  const el = document.createElement('div');
  const own = msg.from === myName;
  el.className = 'msg ' + (own ? 'own' : 'other');
  if (!own) {
    const a = document.createElement('div');
    a.className = 'author';
    a.textContent = msg.from;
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

$('loginBtn').onclick = () => {
  const name = $('usernameInput').value.trim().toLowerCase();
  if (!name) return;
  if (name === 'admin') {
    show('screenAdmin');
    return;
  }
  myName = name;
  localStorage.setItem('username', myName);
  socket.emit('register', myName);
  show('screenDialogs');
  socket.emit('list_dialogs', myName);
};

$('startChatBtn').onclick = () => {
  const partner = $('searchInput').value.trim().toLowerCase();
  if (!partner || partner === myName) return;
  $('searchInput').value = '';
  openDialogWith(partner);
};

$('backBtn').onclick = () => {
  currentDialogKey = null;
  show('screenDialogs');
  socket.emit('list_dialogs', myName);
};

$('sendBtn').onclick = sendMessage;
$('msgInput').addEventListener('keydown', e => { if (e.key === 'Enter') sendMessage(); });

function sendMessage() {
  const text = $('msgInput').value.trim();
  if (!text || !currentDialogKey) return;
  const parts = currentDialogKey.split('__');
  socket.emit('send_message', { key: currentDialogKey, from: myName, text });
  $('msgInput').value = '';
}

$('adminLoginBtn').onclick = () => {
  const pass = $('adminPassInput').value;
  socket.emit('admin_login', pass);
};

socket.on('register_ok', (name) => {
  console.log('registered as', name);
});

socket.on('dialogs_list', (list) => {
  const el = $('dialogsList');
  el.innerHTML = '';
  if (!list.length) {
    const d = document.createElement('div');
    d.className = 'note';
    d.textContent = 'Пока нет диалогов. Введи ник и начни переписку.';
    el.appendChild(d);
    return;
  }
  list.forEach(item => {
    const div = document.createElement('div');
    div.className = 'dialog-item';
    const left = document.createElement('div');
    left.innerHTML = '<div class="dialog-name">' + item.partner + '</div>' +
      '<div class="dialog-last">' + (item.last ? item.last : '') + '</div>';
    div.appendChild(left);
    div.onclick = () => openDialogWith(item.partner);
    el.appendChild(div);
  });
});

socket.on('dialog_messages', (messages) => {
  $('messages').innerHTML = '';
  messages.forEach(addMessageToChat);
});

socket.on('new_message', (msg) => {
  if (msg.key === currentDialogKey) addMessageToChat(msg);
});

socket.on('admin_ok', () => {
  socket.emit('admin_list');
});

socket.on('admin_dialogs', (list) => {
  const el = $('adminList');
  el.innerHTML = '';
  list.forEach(item => {
    const div = document.createElement('div');
    div.className = 'dialog-item';
    div.textContent = item.key + ' (' + item.count + ' сообщений)';
    div.onclick = () => {
      socket.emit('admin_read', item.key);
    };
    el.appendChild(div);
  });
});

socket.on('admin_dialog_content', ({ key, messages }) => {
  const el = $('adminList');
  el.innerHTML = '<div class="note">Диалог: ' + key + '</div>';
  messages.forEach(msg => {
    const div = document.createElement('div');
    div.className = 'dialog-item';
    div.textContent = '[' + formatTime(msg.time) + '] ' + msg.from + ': ' + msg.text;
    el.appendChild(div);
  });
  const back = document.createElement('button');
  back.className = 'btn btn-sm';
  back.textContent = '← Назад';
  back.onclick = () => socket.emit('admin_list');
  el.appendChild(back);
});

socket.on('error_msg', (t) => alert(t));

if (myName && myName !== 'admin') {
  $('usernameInput').value = myName;
}
</script>
</body>
</html>`);
});

app.get('/sw.js', (req, res) => res.sendFile(__dirname + '/sw.js'));
app.get('/manifest.json', (req, res) => res.sendFile(__dirname + '/manifest.json'));

function getDialog(key) {
  if (!dialogs[key]) dialogs[key] = [];
  return dialogs[key];
}

io.on('connection', (socket) => {
  let currentUser = null;

  socket.on('register', (name) => {
    currentUser = name;
    socket.join('user:' + name);
    socket.emit('register_ok', name);
  });

  socket.on('list_dialogs', (name) => {
    const partnerSet = new Set();
    Object.keys(dialogs).forEach(key => {
      const [a, b] = key.split('__');
      if (a === name) partnerSet.add(b);
      if (b === name) partnerSet.add(a);
    });
    const list = Array.from(partnerSet).map(partner => {
      const key = dialogKey(name, partner);
      const msgs = dialogs[key] || [];
      const last = msgs.length ? msgs[msgs.length - 1].text.slice(0, 40) : '';
      return { partner, last };
    });
    socket.emit('dialogs_list', list);
  });

  socket.on('open_dialog', ({ key, a, b }) => {
    socket.join('dialog:' + key);
    socket.emit('dialog_messages', getDialog(key));
  });

  socket.on('send_message', ({ key, from, text }) => {
    if (!key || !from || !text || !text.trim()) return;
    const msg = { from, text: text.trim().slice(0, 2000), time: Date.now() };
    getDialog(key).push(msg);
    if (getDialog(key).length > 500) getDialog(key).shift();
    saveData();
    io.to('dialog:' + key).emit('new_message', { ...msg, key });
  });

  socket.on('admin_login', (pass) => {
    if (pass === ADMIN_PASS) {
      socket.emit('admin_ok');
    } else {
      socket.emit('error_msg', 'Неверный пароль');
    }
  });

  socket.on('admin_list', () => {
    const list = Object.keys(dialogs).map(key => ({
      key,
      count: dialogs[key].length
    }));
    socket.emit('admin_dialogs', list);
  });

  socket.on('admin_read', (key) => {
    socket.emit('admin_dialog_content', { key, messages: dialogs[key] || [] });
  });
});

function dialogKey(a, b) {
  return [a, b].sort().join('__');
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('http://localhost:' + PORT));
