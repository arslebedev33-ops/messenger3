const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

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
body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: linear-gradient(135deg, #667eea, #764ba2); min-height: 100vh; display: flex; justify-content: center; align-items: center; padding: 16px; }
.card { background: #fff; border-radius: 16px; width: 100%; max-width: 480px; height: 90vh; max-height: 700px; display: flex; flex-direction: column; box-shadow: 0 20px 60px rgba(0,0,0,.3); overflow: hidden; position: relative; }
.header { padding: 16px 20px; background: #4f46e5; color: #fff; display: flex; justify-content: space-between; align-items: center; gap: 10px; }
.header h1 { font-size: 18px; white-space: nowrap; }
.online { font-size: 12px; opacity: .85; text-align: right; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 55%; }
.messages { flex: 1; overflow-y: auto; padding: 16px; background: #f5f5f7; display: flex; flex-direction: column; gap: 8px; }
.msg { max-width: 75%; padding: 8px 12px; border-radius: 12px; font-size: 14px; line-height: 1.4; }
.msg.own { align-self: flex-end; background: #4f46e5; color: #fff; border-bottom-right-radius: 4px; }
.msg.other { align-self: flex-start; background: #fff; color: #111; border-bottom-left-radius: 4px; box-shadow: 0 1px 2px rgba(0,0,0,.08); }
.msg .author { font-size: 11px; opacity: .7; margin-bottom: 2px; }
.msg .time { font-size: 10px; opacity: .6; margin-top: 4px; text-align: right; }
.system { align-self: center; font-size: 12px; color: #888; background: #e5e5ea; padding: 3px 10px; border-radius: 10px; }
.input-row { display: flex; padding: 12px; background: #fff; border-top: 1px solid #eee; gap: 8px; }
.input-row input { flex: 1; border: 1px solid #ddd; border-radius: 20px; padding: 10px 16px; font-size: 14px; outline: none; }
.input-row button { background: #4f46e5; color: #fff; border: none; border-radius: 20px; padding: 10px 20px; font-size: 14px; cursor: pointer; font-weight: 600; }
.login { position: absolute; inset: 0; background: rgba(0,0,0,.6); display: flex; justify-content: center; align-items: center; }
.login .box { background: #fff; padding: 24px; border-radius: 16px; width: 90%; max-width: 320px; }
.login .box h2 { margin-bottom: 12px; font-size: 18px; }
.login .box input { width: 100%; padding: 10px 14px; border: 1px solid #ddd; border-radius: 10px; font-size: 14px; margin-bottom: 12px; outline: none; }
.login .box button { width: 100%; background: #4f46e5; color: #fff; border: none; padding: 10px; border-radius: 10px; font-size: 14px; cursor: pointer; font-weight: 600; }
.hidden { display: none !important; }
</style>
</head>
<body>
<div class="card">
  <div class="header">
    <h1>💬 Mini Messenger</h1>
    <div class="online" id="online">0 онлайн</div>
  </div>
  <div class="messages" id="messages"></div>
  <div class="input-row hidden" id="inputRow">
    <input id="msgInput" placeholder="Напиши сообщение..." autocomplete="off" />
    <button id="sendBtn">→</button>
  </div>
  <div class="login" id="login">
    <div class="box">
      <h2>Вход в чат</h2>
      <input id="nameInput" placeholder="Твоё имя" maxlength="20" autocomplete="off" />
      <button id="joinBtn">Войти</button>
    </div>
  </div>
</div>
<script src="/socket.io/socket.io.js"></script>
<script>
const socket = io();
let myName = '';
const $ = (id) => document.getElementById(id);
const messagesEl = $('messages');
const msgInput = $('msgInput');

function fmtTime(ts) {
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
  time.textContent = fmtTime(msg.time);
  el.appendChild(time);
  messagesEl.appendChild(el);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}
function addSystem(text) {
  const el = document.createElement('div');
  el.className = 'system';
  el.textContent = text;
  messagesEl.appendChild(el);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}
function join() {
  const name = $('nameInput').value.trim();
  if (!name) return;
  myName = name;
  socket.emit('join', myName);
  $('login').classList.add('hidden');
  $('inputRow').classList.remove('hidden');
  msgInput.focus();
}
$('joinBtn').onclick = join;
$('nameInput').addEventListener('keydown', e => { if (e.key === 'Enter') join(); });
function send() {
  const text = msgInput.value.trim();
  if (!text) return;
  socket.emit('message', text);
  msgInput.value = '';
}
$('sendBtn').onclick = send;
msgInput.addEventListener('keydown', e => { if (e.key === 'Enter') send(); });
socket.on('history', (list) => {
  messagesEl.innerHTML = '';
  list.forEach(m => addMessage(m, m.user === myName));
});
socket.on('message', (m) => addMessage(m, m.user === myName));
socket.on('system', addSystem);
socket.on('users', (users) => {
  const names = users.filter(Boolean);
  $('online').textContent = names.length ? names.join(', ') + ' · ' + names.length : '0 онлайн';
});
socket.on('disconnect', () => addSystem('Соединение потеряно, переподключаемся...'));
socket.on('connect', () => {
  if (myName) {
    socket.emit('join', myName);
    addSystem('Соединение восстановлено');
  }
});
</script>
<script>
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js');
}
</script>
</body>
</html>`);
});

app.get('/sw.js', (req, res) => {
  res.sendFile(__dirname + '/sw.js');
});

app.get('/manifest.json', (req, res) => {
  res.sendFile(__dirname + '/manifest.json');
});

const users = new Map();
const history = [];

io.on('connection', (socket) => {
  socket.on('join', (username) => {
    for (const [id, name] of users.entries()) {
      if (name === username && id !== socket.id) {
        users.delete(id);
        io.to(id).emit('system', 'Вы вошли с другого устройства');
        io.to(id).disconnectSockets(true);
      }
    }
    users.set(socket.id, username);
    socket.emit('history', history);
    io.emit('users', Array.from(users.values()));
    io.emit('system', username + ' присоединился');
  });

  socket.on('message', (text) => {
    const username = users.get(socket.id);
    if (!username || !text || !text.trim()) return;
    const msg = { user: username, text: text.trim().slice(0, 2000), time: Date.now() };
    history.push(msg);
    if (history.length > 100) history.shift();
    io.emit('message', msg);
  });

  socket.on('disconnect', () => {
    const username = users.get(socket.id);
    users.delete(socket.id);
    if (username) {
      io.emit('users', Array.from(users.values()));
      io.emit('system', username + ' вышел');
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('http://localhost:' + PORT));
