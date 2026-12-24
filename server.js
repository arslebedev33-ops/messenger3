const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { createClient } = require('@supabase/supabase-js');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

const SUPABASE_URL = 'https://ztxywvjeufoxoprlgdsf.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Ofzir7Ifte0G0ukISjh6Bg_W5dhuXL-';
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

let dialogs = {};
let globalHistory = [];
let callsLog = [];
let channels = {};
let profiles = {};
let lastSeen = {};
let coins = {};
let nftOwners = {}; // { nftId: { name: [numbers] } }
let nftCounter = {}; // { nftId: lastIssued }

async function loadAll() {
  try {
    const { data, error } = await supabase.from('storage').select('key, value');
    if (error) { console.log('load error:', error.message); return; }
    data.forEach(row => {
      if (row.key === 'dialogs') dialogs = row.value || {};
      if (row.key === 'global') globalHistory = row.value || [];
      if (row.key === 'calls') callsLog = row.value || [];
      if (row.key === 'channels') channels = row.value || {};
      if (row.key === 'profiles') profiles = row.value || {};
      if (row.key === 'lastseen') lastSeen = row.value || {};
      if (row.key === 'coins') coins = row.value || {};
      if (row.key === 'nft') {
        nftOwners = row.value?.owners || {};
        nftCounter = row.value?.counter || {};
      }
    });
    console.log('Loaded from Supabase');
  } catch (e) { console.log('loadAll error:', e.message); }
}

async function saveKey(key, value) {
  try {
    const { error } = await supabase.from('storage').upsert({ key, value });
    if (error) console.log('save error:', key, error.message);
  } catch (e) { console.log('saveKey error:', e.message); }
}

function saveData() { saveKey('dialogs', dialogs); }
function saveGlobal() { saveKey('global', globalHistory.slice(-200)); }
function saveCalls() { saveKey('calls', callsLog.slice(-500)); }
function saveChannels() { saveKey('channels', channels); }
function saveProfiles() { saveKey('profiles', profiles); }
function saveLastSeen() { saveKey('lastseen', lastSeen); }
function saveCoins() { saveKey('coins', coins); }
function saveNFT() { saveKey('nft', { owners: nftOwners, counter: nftCounter }); }

const ADMIN_NAME = 'print';
const ADMIN_PASS = process.env.ADMIN_PASS || 'ars3636';
const users = new Map();
const knownUsers = new Set();

const GIFTS = [
  { id: 'heart', emoji: '❤️', name: 'Сердечко', price: 5, rarity: 'common' },
  { id: 'cake', emoji: '🎂', name: 'Тортик', price: 10, rarity: 'common' },
  { id: 'party', emoji: '🎉', name: 'Праздник', price: 15, rarity: 'common' },
  { id: 'rose', emoji: '🌹', name: 'Роза', price: 20, rarity: 'rare' },
  { id: 'pizza', emoji: '🍕', name: 'Пицца', price: 30, rarity: 'rare' },
  { id: 'gift', emoji: '🎁', name: 'Подарок', price: 50, rarity: 'rare' },
];

const NFT_GIFTS = [
  { id: 'crown', emoji: '💎', name: 'Алмазная корона', price: 1000, rarity: 'epic', supply: 69 },
  { id: 'socks', emoji: '🧦', name: 'Золотые носки', price: 500, rarity: 'rare', supply: 69 },
  { id: 'statue', emoji: '🏆', name: 'Статуэтка Рик и Морти', price: 2000, rarity: 'legendary', supply: 69 },
  { id: 'pepe', emoji: '🧸', name: 'Плюш Пепе', price: 300, rarity: 'common', supply: 69 },
];

function dialogKey(a, b) { return [a, b].sort().join('__'); }
function findByUsername(name) { return Array.from(users.entries()).find(([id, n]) => n === name); }

function issueNFT(nftId, owner) {
  const totalOwned = Object.values(nftOwners[nftId] || {}).reduce((s, arr) => s + arr.length, 0);
  const maxSupply = NFT_GIFTS.find(g => g.id === nftId)?.supply || 69;
  if (totalOwned >= maxSupply) return null;
  nftCounter[nftId] = (nftCounter[nftId] || 0) + 1;
  const num = nftCounter[nftId];
  if (!nftOwners[nftId]) nftOwners[nftId] = {};
  if (!nftOwners[nftId][owner]) nftOwners[nftId][owner] = [];
  nftOwners[nftId][owner].push(num);
  saveNFT();
  return num;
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
.card { background: #121212; border-radius: 16px; width: 100%; max-width: 480px; height: 90vh; max-height: 700px; display: flex; flex-direction: column; box-shadow: 0 20px 60px rgba(0,0,0,.5); overflow: hidden; position: relative; }
.header { padding: 14px 18px; background: #4f46e5; display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.header h1 { font-size: 16px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.header-btns { display: flex; gap: 6px; flex-shrink: 0; align-items: center; }
.coin-badge { background: rgba(255,255,255,.15); border-radius: 10px; padding: 4px 8px; font-size: 12px; font-weight: 600; }
.icon-btn { background: rgba(255,255,255,.15); border: none; color: #fff; border-radius: 10px; width: 28px; height: 28px; font-size: 15px; cursor: pointer; display: flex; align-items: center; justify-content: center; flex-shrink: 0; padding: 0; }
.icon-btn:hover { background: rgba(255,255,255,.28); }
.screen { flex: 1; display: flex; flex-direction: column; overflow: hidden; }
.center { flex: 1; display: flex; flex-direction: column; justify-content: center; align-items: center; padding: 24px; gap: 12px; }
input[type="text"], input[type="password"] { width: 100%; padding: 12px 16px; border: 1px solid #333; border-radius: 12px; background: #1f1f1f; color: #fff; font-size: 15px; outline: none; }
input:focus { border-color: #4f46e5; }
.btn { background: #4f46e5; color: #fff; border: none; border-radius: 12px; padding: 12px 20px; font-size: 15px; cursor: pointer; font-weight: 600; width: 100%; }
.btn:hover { background: #4338ca; }
.btn-sm { width: auto; padding: 8px 14px; font-size: 14px; }
.messages { flex: 1; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 8px; background: #2b2b2b; }
.msg-row { display: flex; gap: 8px; align-items: flex-end; }
.msg-row.own { flex-direction: row-reverse; }
.msg-avatar { width: 30px; height: 30px; border-radius: 50%; background: #3d3d3d; display: flex; align-items: center; justify-content: center; font-size: 18px; flex-shrink: 0; overflow: hidden; }
.msg-avatar img { width: 100%; height: 100%; border-radius: 50%; object-fit: cover; }
.msg-bubble { max-width: 72%; padding: 9px 13px; border-radius: 14px; font-size: 14px; word-break: break-word; position: relative; }
.msg-row.own .msg-bubble { background: #4f46e5; }
.msg-row.other .msg-bubble { background: #3d3d3d; }
.msg-bubble.gift { background: linear-gradient(135deg, #f59e0b, #ef4444); padding: 14px 18px; text-align: center; animation: popIn .4s; }
.msg-bubble.gift.rarity-rare { background: linear-gradient(135deg, #3b82f6, #8b5cf6); }
.msg-bubble.gift.rarity-epic { background: linear-gradient(135deg, #a855f7, #ec4899); }
.msg-bubble.gift.rarity-legendary { background: linear-gradient(135deg, #f59e0b, #ef4444, #a855f7); }
.msg-bubble.nft { background: linear-gradient(135deg, #1e293b, #4f46e5); border: 2px solid #fbbf24; animation: nftGlow 2s infinite alternate, popIn .4s; }
.msg-bubble.nft.rarity-rare { border-color: #3b82f6; background: linear-gradient(135deg, #1e3a8a, #3b82f6); }
.msg-bubble.nft.rarity-epic { border-color: #c084fc; background: linear-gradient(135deg, #3b0764, #a855f7); }
.msg-bubble.nft.rarity-legendary { border-color: #fbbf24; background: linear-gradient(135deg, #7c2d12, #ef4444, #a855f7); }
.msg-bubble .gift-emoji { font-size: 44px; }
.msg-bubble .gift-name { font-size: 14px; font-weight: 700; margin-top: 4px; }
.msg-bubble .gift-price { font-size: 12px; opacity: .85; }
.msg-bubble .nft-number { font-size: 16px; font-weight: 800; color: #fbbf24; margin-top: 4px; }
@keyframes popIn {
  0% { transform: scale(0.3) translateY(40px); opacity: 0; }
  70% { transform: scale(1.1) translateY(-5px); opacity: 1; }
  100% { transform: scale(1) translateY(0); opacity: 1; }
}
@keyframes nftGlow {
  from { box-shadow: 0 0 8px #fbbf24; }
  to { box-shadow: 0 0 20px #fbbf24; }
}
.msg-bubble img { max-width: 100%; border-radius: 8px; display: block; margin-top: 4px; cursor: pointer; }
.msg-bubble .author { font-size: 11px; opacity: .7; margin-bottom: 3px; }
.msg-bubble .time { font-size: 10px; opacity: .6; margin-top: 4px; text-align: right; }
.msg-bubble .del-btn { position: absolute; top: 4px; right: 4px; background: rgba(0,0,0,.5); border: none; color: #ff6b6b; border-radius: 6px; width: 24px; height: 24px; cursor: pointer; font-size: 14px; display: block; }
.system { align-self: center; font-size: 12px; color: #bbb; background: #3d3d3d; padding: 3px 10px; border-radius: 10px; }
.input-row { display: flex; padding: 8px 6px; background: #0a0a0a; gap: 4px; align-items: center; }
.input-row input { flex: 1; min-width: 0; padding: 10px 12px; font-size: 14px; }
.typing { font-size: 12px; color: #aaa; padding: 0 14px 6px; height: 18px; }
.user-list { flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 8px; }
.user-item { padding: 14px; background: #1f1f1f; border-radius: 12px; cursor: pointer; display: flex; justify-content: space-between; align-items: center; gap: 10px; }
.user-item:hover { background: #2a2a2a; }
.user-left { display: flex; gap: 10px; align-items: center; }
.user-avatar { width: 36px; height: 36px; border-radius: 50%; background: #3d3d3d; display: flex; align-items: center; justify-content: center; font-size: 20px; flex-shrink: 0; overflow: hidden; }
.user-avatar img { width: 100%; height: 100%; object-fit: cover; }
.user-status-text { font-size: 11px; color: #888; }
.user-item .status { font-size: 11px; color: #4ade80; flex-shrink: 0; }
.user-item .status.off { color: #888; }
.settings-item { padding: 14px; background: #1f1f1f; border-radius: 12px; margin-bottom: 8px; }
.gift-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; padding: 16px; }
.gift-btn { font-size: 36px; background: #1f1f1f; border: 2px solid transparent; border-radius: 14px; padding: 12px; cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 4px; }
.gift-btn:hover { border-color: #f59e0b; }
.gift-btn .g-name { font-size: 12px; font-weight: 600; }
.gift-btn .g-price { font-size: 11px; color: #fbbf24; }
.gift-btn.nft-card { border: 2px solid #fbbf24; background: linear-gradient(135deg, #1e293b, #4f46e5); }
.gift-btn.nft-card.rarity-rare { border-color: #3b82f6; }
.gift-btn.nft-card.rarity-epic { border-color: #c084fc; }
.gift-btn.nft-card.rarity-legendary { border-color: #fbbf24; background: linear-gradient(135deg, #7c2d12, #ef4444, #a855f7); }
.tabs-gifts { display: flex; padding: 0 16px; gap: 6px; margin-top: 8px; }
.tabs-gifts button { flex: 1; padding: 8px; background: #1f1f1f; border: none; color: #aaa; border-radius: 10px; cursor: pointer; }
.tabs-gifts button.active { background: #4f46e5; color: #fff; }
.emoji-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 4px; padding: 8px 14px; background: #0a0a0a; }
.emoji-btn { font-size: 24px; background: none; border: none; cursor: pointer; padding: 4px; border-radius: 6px; }
.emoji-btn:hover { background: #1f1f1f; }
.avatar-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; margin-top: 8px; }
.avatar-btn { font-size: 26px; background: #1f1f1f; border: 2px solid transparent; border-radius: 10px; padding: 6px; cursor: pointer; }
.avatar-btn:hover { border-color: #4f46e5; }
.call-overlay { position: absolute; inset: 0; background: rgba(0,0,0,.85); display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 20px; z-index: 100; }
.call-name { font-size: 22px; font-weight: 600; }
.call-status { font-size: 14px; color: #aaa; }
.call-btn { width: 70px; height: 70px; border-radius: 50%; border: none; font-size: 28px; cursor: pointer; display: flex; align-items: center; justify-content: center; }
.call-btn.accept { background: #4ade80; color: #fff; }
.call-btn.decline { background: #ef4444; color: #fff; }
.call-btns { display: flex; gap: 40px; }
.tabs { display: flex; padding: 0 14px; gap: 6px; }
.tab { flex: 1; padding: 10px; background: #1f1f1f; border: none; color: #aaa; border-radius: 10px; cursor: pointer; font-size: 14px; }
.tab.active { background: #4f46e5; color: #fff; }
.channel-item { padding: 14px; background: #1f1f1f; border-radius: 12px; cursor: pointer; display: flex; justify-content: space-between; align-items: center; }
.channel-item:hover { background: #2a2a2a; }
.nft-item { display: flex; gap: 10px; align-items: center; padding: 12px; background: #1f1f1f; border-radius: 12px; border: 2px solid transparent; }
.nft-item.rarity-rare { border-color: #3b82f6; }
.nft-item.rarity-epic { border-color: #c084fc; }
.nft-item.rarity-legendary { border-color: #fbbf24; }
.nft-emoji { font-size: 32px; }
.nft-info { flex: 1; }
.nft-name { font-weight: 700; font-size: 14px; }
.nft-number { color: #fbbf24; font-weight: 700; font-size: 12px; }
.hidden { display: none !important; }
.note { font-size: 12px; color: #888; text-align: center; padding: 8px; }
</style>
</head>
<body>
<div class="card">
  <div class="header">
    <h1 id="chatTitle">💬 Общий чат</h1>
    <div class="header-btns">
      <span class="coin-badge" id="coinBadge">💰 0</span>
      <button class="icon-btn hidden" id="settingsBtn" title="Настройки">⚙️</button>
      <button class="icon-btn hidden" id="adminBtn" title="Админ-панель">🔐</button>
      <button class="icon-btn" id="searchBtn" title="Поиск">🔍</button>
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
      <button class="icon-btn" id="callBtn" title="Позвонить">📞</button>
      <button class="icon-btn" id="emojiBtn" title="Эмодзи">😀</button>
      <button class="icon-btn" id="giftBtn" title="Подарки">🎁</button>
      <button class="icon-btn" id="imgBtn" title="Картинка">🖼️</button>
      <input type="file" id="fileInput" accept="image/*" style="display:none" />
      <input type="text" id="msgInput" placeholder="Напиши сообщение..." />
      <button class="btn btn-sm" id="sendBtn">→</button>
    </div>
  </div>

  <div class="screen hidden" id="screenUsers">
    <div class="tabs">
      <button class="tab active" id="tabUsers">👤 Люди</button>
      <button class="tab" id="tabChannels">📢 Каналы</button>
    </div>
    <div style="padding:14px">
      <input type="text" id="userSearchInput" placeholder="Поиск по имени..." />
    </div>
    <div class="user-list" id="usersList"></div>
    <div class="user-list hidden" id="channelsList"></div>
  </div>

  <div class="screen hidden" id="screenSettings">
    <div class="user-list">
      <div class="settings-item">
        <div class="note">Сменить имя</div>
        <input type="text" id="newNameInput" placeholder="Новое имя" maxlength="20" />
        <button class="btn btn-sm" id="changeNameBtn" style="margin-top:8px">Сохранить</button>
      </div>
      <div class="settings-item">
        <div class="note">Аватарка (эмодзи)</div>
        <div class="avatar-grid" id="avatarGrid">
          <button class="avatar-btn" data-avatar="😀">😀</button>
          <button class="avatar-btn" data-avatar="😎">😎</button>
          <button class="avatar-btn" data-avatar="🐱">🐱</button>
          <button class="avatar-btn" data-avatar="🦊">🦊</button>
          <button class="avatar-btn" data-avatar="🐼">🐼</button>
          <button class="avatar-btn" data-avatar="🦁">🦁</button>
        </div>
      </div>
      <div class="settings-item">
        <div class="note">Статус</div>
        <input type="text" id="statusInput" placeholder="Например: отошёл" maxlength="40" />
        <button class="btn btn-sm" id="saveStatusBtn" style="margin-top:8px">Сохранить статус</button>
      </div>
      <div class="settings-item">
        <div class="note">Текущее имя: <span id="currentNameLabel"></span></div>
        <div class="note" id="coinInfo">Монеты: 0</div>
        <div class="note">+1 монета каждые 5 минут в сети</div>
      </div>
      <div class="settings-item">
        <div class="note">🎨 Моя коллекция NFT</div>
        <div id="myNftList" style="margin-top:8px;display:flex;flex-direction:column;gap:8px"></div>
      </div>
      <div class="settings-item">
        <div class="note">Уведомления</div>
        <button class="btn btn-sm" id="notifyBtn">Включить уведомления</button>
      </div>
    </div>
  </div>

  <div class="screen hidden" id="screenGifts">
    <div class="tabs-gifts">
      <button class="active" id="giftTabNormal">🎁 Обычные</button>
      <button id="giftTabNft">🎨 NFT</button>
    </div>
    <div class="gift-grid" id="giftGrid"></div>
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

  <div class="call-overlay hidden" id="callOverlay">
    <div class="call-name" id="callName">Звонок</div>
    <div class="call-status" id="callStatus">Вызов...</div>
    <div class="call-btns" id="callBtns">
      <button class="call-btn accept hidden" id="acceptCallBtn">✓</button>
      <button class="call-btn decline" id="declineCallBtn">✕</button>
    </div>
  </div>
</div>

<script src="/socket.io/socket.io.js"></script>
<script>
const socket = io();
let myName = localStorage.getItem('username') || '';
let myAvatar = localStorage.getItem('avatar') || '😀';
let myStatus = localStorage.getItem('status') || '';
let myCoins = 0;
let currentMode = 'global';
let currentPartner = null;
let currentChannel = null;
let adminAuthed = false;
let typingTimer = null;
let coinTimer = null;
let giftTab = 'normal';

let peerConnection = null;
let localStream = null;
let currentCallPartner = null;
let callTimer = null;
let callStartTime = null;
let incomingOffer = null;

const ADMIN_NAME = 'print';
const GIFTS = [
  { id: 'heart', emoji: '❤️', name: 'Сердечко', price: 5, rarity: 'common' },
  { id: 'cake', emoji: '🎂', name: 'Тортик', price: 10, rarity: 'common' },
  { id: 'party', emoji: '🎉', name: 'Праздник', price: 15, rarity: 'common' },
  { id: 'rose', emoji: '🌹', name: 'Роза', price: 20, rarity: 'rare' },
  { id: 'pizza', emoji: '🍕', name: 'Пицца', price: 30, rarity: 'rare' },
  { id: 'gift', emoji: '🎁', name: 'Подарок', price: 50, rarity: 'rare' },
];
const NFT_GIFTS = [
  { id: 'crown', emoji: '💎', name: 'Алмазная корона', price: 1000, rarity: 'epic', supply: 69 },
  { id: 'socks', emoji: '🧦', name: 'Золотые носки', price: 500, rarity: 'rare', supply: 69 },
  { id: 'statue', emoji: '🏆', name: 'Статуэтка Рик и Морти', price: 2000, rarity: 'legendary', supply: 69 },
  { id: 'pepe', emoji: '🧸', name: 'Плюш Пепе', price: 300, rarity: 'common', supply: 69 },
];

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

function formatLastSeen(ts) {
  if (!ts) return 'был(а) давно';
  const diff = Math.floor((Date.now() - ts) / 1000);
  if (diff < 60) return 'был(а) только что';
  if (diff < 3600) return 'был(а) ' + Math.floor(diff / 60) + ' мин назад';
  if (diff < 86400) return 'был(а) ' + Math.floor(diff / 3600) + ' ч назад';
  return 'был(а) ' + Math.floor(diff / 86400) + ' дн назад';
}

function updateCoinBadge() {
  $('coinBadge').textContent = '💰 ' + myCoins;
  $('coinInfo').textContent = 'Монеты: ' + myCoins;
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
  const row = document.createElement('div');
  row.className = 'msg-row ' + (own ? 'own' : 'other');
  const av = document.createElement('div');
  av.className = 'msg-avatar';
  if (msg.avatar && msg.avatar.startsWith('data:image/')) {
    const img = document.createElement('img');
    img.src = msg.avatar;
    av.appendChild(img);
  } else {
    av.textContent = msg.avatar || '😀';
  }
  row.appendChild(av);
  const bubble = document.createElement('div');
  let cls = 'msg-bubble ';
  if (msg.nft) cls += 'nft rarity-' + (msg.rarity || 'common') + ' ';
  else if (msg.gift) cls += 'gift rarity-' + (msg.rarity || 'common') + ' ';
  bubble.className = cls;
  bubble.dataset.msgId = msg.id || '';
  if (!own) {
    const a = document.createElement('div');
    a.className = 'author';
    a.textContent = msg.user + (msg.status ? ' — ' + msg.status : '');
    bubble.appendChild(a);
  }
  if (msg.nft) {
    const emoji = document.createElement('div');
    emoji.className = 'gift-emoji';
    emoji.textContent = msg.text;
    bubble.appendChild(emoji);
    const name = document.createElement('div');
    name.className = 'gift-name';
    name.textContent = msg.giftName;
    bubble.appendChild(name);
    const num = document.createElement('div');
    num.className = 'nft-number';
    num.textContent = '#' + msg.nftNumber + ' / ' + msg.supply;
    bubble.appendChild(num);
    const price = document.createElement('div');
    price.className = 'gift-price';
    price.textContent = '💰 ' + (msg.giftPrice || 0);
    bubble.appendChild(price);
  } else if (msg.gift) {
    const emoji = document.createElement('div');
    emoji.className = 'gift-emoji';
    emoji.textContent = msg.text;
    bubble.appendChild(emoji);
    const name = document.createElement('div');
    name.className = 'gift-name';
    name.textContent = msg.giftName || 'Подарок';
    bubble.appendChild(name);
    const price = document.createElement('div');
    price.className = 'gift-price';
    price.textContent = '💰 ' + (msg.giftPrice || 0);
    bubble.appendChild(price);
  } else if (msg.image) {
    const img = document.createElement('img');
    img.src = msg.image;
    img.onclick = () => window.open(msg.image, '_blank');
    bubble.appendChild(img);
  } else {
    const t = document.createElement('div');
    t.textContent = msg.text;
    bubble.appendChild(t);
  }
  const time = document.createElement('div');
  time.className = 'time';
  time.textContent = formatTime(msg.time);
  bubble.appendChild(time);
  if (myName === ADMIN_NAME) {
    const del = document.createElement('button');
    del.className = 'del-btn';
    del.textContent = '🗑️';
    del.addEventListener('click', () => {
      socket.emit('delete_message', { id: msg.id, mode: currentMode, key: currentMode === 'global' ? 'global' : (currentMode === 'channel' ? 'channel:' + currentChannel : dialogKey(myName, currentPartner)) });
    });
    bubble.appendChild(del);
  }
  row.appendChild(bubble);
  $('messages').appendChild(row);
  $('messages').scrollTop = $('messages').scrollHeight;
  if (!own) playNotification();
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
  currentChannel = null;
  $('chatTitle').textContent = '💬 Общий чат';
  $('messages').innerHTML = '';
  socket.emit('join_global', myName);
  show('screenChat');
}

function openPrivate(partner) {
  currentMode = 'private';
  currentPartner = partner;
  currentChannel = null;
  $('chatTitle').textContent = '💬 ' + partner;
  $('messages').innerHTML = '';
  socket.emit('open_private', { a: myName, b: partner });
  show('screenChat');
}

function openChannel(channelName) {
  currentMode = 'channel';
  currentChannel = channelName;
  currentPartner = null;
  $('chatTitle').textContent = '📢 ' + channelName;
  $('messages').innerHTML = '';
  socket.emit('open_channel', channelName);
  show('screenChat');
}

$('loginBtn').addEventListener('click', () => {
  const name = $('usernameInput').value.trim().toLowerCase();
  if (!name) return;
  myName = name;
  localStorage.setItem('username', myName);
  socket.emit('register', { name: myName, avatar: myAvatar, status: myStatus });
  joinGlobal();
  if (coinTimer) clearInterval(coinTimer);
  coinTimer = setInterval(() => { socket.emit('add_coin', myName); }, 5 * 60 * 1000);
});

$('sendBtn').addEventListener('click', sendMessage);
$('msgInput').addEventListener('keydown', e => { if (e.key === 'Enter') sendMessage(); });
$('msgInput').addEventListener('input', () => {
  if (!myName) return;
  if (currentMode === 'global') socket.emit('typing', { user: myName, target: 'global' });
  else if (currentMode === 'private') socket.emit('typing', { user: myName, target: 'private', partner: currentPartner });
  else if (currentMode === 'channel') socket.emit('typing', { user: myName, target: 'channel', channel: currentChannel });
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => { socket.emit('stop_typing', { user: myName }); }, 1500);
});

function sendMessage() {
  const text = $('msgInput').value.trim();
  if (!text) return;
  if (currentMode === 'global') socket.emit('global_message', { user: myName, text, gift: false, avatar: myAvatar });
  else if (currentMode === 'private') socket.emit('private_message', { a: myName, b: currentPartner, text, gift: false, avatar: myAvatar });
  else if (currentMode === 'channel') socket.emit('channel_message', { channel: currentChannel, user: myName, text, gift: false, avatar: myAvatar });
  $('msgInput').value = '';
  socket.emit('stop_typing', { user: myName });
}

$('emojiBtn').addEventListener('click', () => { $('emojiGrid').classList.toggle('hidden'); });
document.querySelectorAll('.emoji-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    $('msgInput').value += btn.textContent;
    $('msgInput').focus();
  });
});

$('giftBtn').addEventListener('click', () => { renderGifts(); show('screenGifts'); });
$('giftTabNormal').addEventListener('click', () => { giftTab = 'normal'; $('giftTabNormal').classList.add('active'); $('giftTabNft').classList.remove('active'); renderGifts(); });
$('giftTabNft').addEventListener('click', () => { giftTab = 'nft'; $('giftTabNft').classList.add('active'); $('giftTabNormal').classList.remove('active'); renderGifts(); });

function renderGifts() {
  const grid = $('giftGrid');
  grid.innerHTML = '';
  const list = giftTab === 'normal' ? GIFTS : NFT_GIFTS;
  list.forEach(g => {
    const btn = document.createElement('button');
    btn.className = 'gift-btn' + (giftTab === 'nft' ? ' nft-card rarity-' + g.rarity : '');
    btn.innerHTML = '<span>' + g.emoji + '</span><span class="g-name">' + g.name + '</span><span class="g-price">💰 ' + g.price + '</span>' + (giftTab === 'nft' ? '<span class="g-price">тираж ' + g.supply + '</span>' : '');
    btn.addEventListener('click', () => {
      if (myName !== ADMIN_NAME && myCoins < g.price) {
        alert('Не хватает монет! Нужно ' + g.price);
        return;
      }
      if (giftTab === 'normal') {
        if (currentMode === 'global') socket.emit('global_gift', { user: myName, gift: g, avatar: myAvatar });
        else if (currentMode === 'private') socket.emit('private_gift', { a: myName, b: currentPartner, gift: g, avatar: myAvatar });
        else if (currentMode === 'channel') socket.emit('channel_gift', { channel: currentChannel, user: myName, gift: g, avatar: myAvatar });
      } else {
        if (currentMode === 'global') socket.emit('global_nft', { user: myName, nft: g, avatar: myAvatar });
        else if (currentMode === 'private') socket.emit('private_nft', { a: myName, b: currentPartner, nft: g, avatar: myAvatar });
        else if (currentMode === 'channel') socket.emit('channel_nft', { channel: currentChannel, user: myName, nft: g, avatar: myAvatar });
      }
      show('screenChat');
    });
    grid.appendChild(btn);
  });
}

$('imgBtn').addEventListener('click', () => $('fileInput').click());
$('fileInput').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > 500 * 1024) { alert('Картинка слишком большая (макс. 500 КБ)'); e.target.value = ''; return; }
  const reader = new FileReader();
  reader.onload = () => {
    if (currentMode === 'global') socket.emit('global_image', { user: myName, image: reader.result, avatar: myAvatar });
    else if (currentMode === 'private') socket.emit('private_image', { a: myName, b: currentPartner, image: reader.result, avatar: myAvatar });
    else if (currentMode === 'channel') socket.emit('channel_image', { channel: currentChannel, user: myName, image: reader.result, avatar: myAvatar });
    e.target.value = '';
  };
  reader.readAsDataURL(file);
});

$('callBtn').addEventListener('click', () => {
  if (currentMode !== 'private' || !currentPartner) { alert('Звонки доступны только в личном чате'); return; }
  startCall(currentPartner, true);
});
$('acceptCallBtn').addEventListener('click', () => acceptCall());
$('declineCallBtn').addEventListener('click', () => endCall(true));

$('searchBtn').addEventListener('click', () => { socket.emit('get_users'); socket.emit('get_channels'); show('screenUsers'); });
$('tabUsers').addEventListener('click', () => {
  $('tabUsers').classList.add('active'); $('tabChannels').classList.remove('active');
  $('usersList').classList.remove('hidden'); $('channelsList').classList.add('hidden');
  $('userSearchInput').placeholder = 'Поиск по имени...';
});
$('tabChannels').addEventListener('click', () => {
  $('tabChannels').classList.add('active'); $('tabUsers').classList.remove('active');
  $('channelsList').classList.remove('hidden'); $('usersList').classList.add('hidden');
  $('userSearchInput').placeholder = 'Поиск по каналам...';
});

$('settingsBtn').addEventListener('click', () => {
  $('currentNameLabel').textContent = myName;
  $('newNameInput').value = myName;
  $('statusInput').value = myStatus;
  updateCoinBadge();
  socket.emit('get_my_nfts', myName);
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

document.querySelectorAll('.avatar-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    myAvatar = btn.dataset.avatar;
    localStorage.setItem('avatar', myAvatar);
    socket.emit('update_profile', { name: myName, avatar: myAvatar, status: myStatus });
    alert('Аватарка изменена');
  });
});

$('saveStatusBtn').addEventListener('click', () => {
  myStatus = $('statusInput').value.trim();
  localStorage.setItem('status', myStatus);
  socket.emit('update_profile', { name: myName, avatar: myAvatar, status: myStatus });
  alert('Статус сохранён');
});

$('notifyBtn').addEventListener('click', () => {
  if ('Notification' in window) Notification.requestPermission().then(p => alert(p === 'granted' ? 'Уведомления включены!' : 'Уведомления не разрешены'));
  else alert('Браузер не поддерживает уведомления');
});

$('backBtn').addEventListener('click', () => joinGlobal());

$('userSearchInput').addEventListener('input', (e) => {
  const q = e.target.value.toLowerCase();
  if ($('tabChannels').classList.contains('active')) {
    document.querySelectorAll('.channel-item').forEach(el => { el.style.display = el.dataset.name.includes(q) ? '' : 'none'; });
  } else {
    document.querySelectorAll('.user-item').forEach(el => { el.style.display = el.dataset.name.includes(q) ? '' : 'none'; });
  }
});

$('adminBtn').addEventListener('click', () => {
  if (adminAuthed) {
    socket.emit('admin_list'); show('screenAdmin');
    $('adminPassScreen').classList.add('hidden'); $('adminList').classList.remove('hidden'); $('adminMessages').classList.add('hidden');
    return;
  }
  show('screenAdmin');
  $('adminPassScreen').classList.remove('hidden'); $('adminList').classList.add('hidden'); $('adminMessages').classList.add('hidden');
});
$('adminLoginBtn').addEventListener('click', () => socket.emit('admin_login', $('adminPassInput').value));
$('adminPassInput').addEventListener('keydown', e => { if (e.key === 'Enter') $('adminLoginBtn').click(); });

function createPeerConnection(partner) {
  const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
  localStream.getTracks().forEach(track => pc.addTrack(track, localStream));
  pc.ontrack = (event) => { const audio = new Audio(); audio.srcObject = event.streams[0]; audio.play(); $('callStatus').textContent = 'Разговор идёт'; };
  pc.onicecandidate = (event) => { if (event.candidate) socket.emit('call_ice', { to: partner, candidate: event.candidate }); };
  return pc;
}

async function startCall(partner, isCaller) {
  currentCallPartner = partner;
  $('callName').textContent = partner;
  $('callStatus').textContent = isCaller ? 'Вызов...' : 'Входящий звонок';
  $('callOverlay').classList.remove('hidden');
  $('acceptCallBtn').classList.toggle('hidden', isCaller);
  try { localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false }); }
  catch (e) { alert('Нужен доступ к микрофону'); endCall(true); return; }
  if (isCaller) {
    peerConnection = createPeerConnection(partner);
    const offer = await peerConnection.createOffer();
    await peerConnection.setLocalDescription(offer);
    socket.emit('call_offer', { to: partner, offer });
    socket.emit('call_invite', { from: myName, to: partner });
  }
}

async function acceptCall() {
  if (!incomingOffer) { alert('Нет входящего предложения'); return; }
  $('acceptCallBtn').classList.add('hidden');
  $('callStatus').textContent = 'Подключение...';
  try { localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false }); }
  catch (e) { alert('Нужен доступ к микрофону'); endCall(true); return; }
  peerConnection = createPeerConnection(currentCallPartner);
  await peerConnection.setRemoteDescription(new RTCSessionDescription(incomingOffer));
  const answer = await peerConnection.createAnswer();
  await peerConnection.setLocalDescription(answer);
  socket.emit('call_answer', { to: currentCallPartner, answer });
}

function endCall(notifyPartner) {
  if (notifyPartner && currentCallPartner) socket.emit('call_end', { to: currentCallPartner });
  if (peerConnection) { peerConnection.close(); peerConnection = null; }
  if (localStream) { localStream.getTracks().forEach(t => t.stop()); localStream = null; }
  if (callTimer) { clearInterval(callTimer); callTimer = null; }
  $('callOverlay').classList.add('hidden');
  $('acceptCallBtn').classList.add('hidden');
  currentCallPartner = null;
  incomingOffer = null;
}

socket.on('call_incoming', ({ from }) => {
  if (currentCallPartner) { socket.emit('call_busy', { to: from }); return; }
  currentCallPartner = from;
  $('callName').textContent = from;
  $('callStatus').textContent = 'Входящий звонок';
  $('callOverlay').classList.remove('hidden');
  $('acceptCallBtn').classList.remove('hidden');
});
socket.on('call_offer', ({ from, offer }) => { incomingOffer = offer; $('callStatus').textContent = 'Входящий звонок'; });
socket.on('call_answer', async ({ from, answer }) => {
  if (!peerConnection) return;
  await peerConnection.setRemoteDescription(new RTCSessionDescription(answer));
  $('callStatus').textContent = 'Разговор идёт';
  callStartTime = Date.now();
  callTimer = setInterval(() => {
    const sec = Math.floor((Date.now() - callStartTime) / 1000);
    $('callStatus').textContent = String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
  }, 1000);
});
socket.on('call_ice', async ({ candidate }) => { if (peerConnection) try { await peerConnection.addIceCandidate(new RTCIceCandidate(candidate)); } catch (e) {} });
socket.on('call_end', () => endCall(false));
socket.on('call_busy', () => { alert('Абонент занят'); endCall(false); });

socket.on('coins_update', (val) => { myCoins = val; updateCoinBadge(); });

socket.on('my_nfts', (list) => {
  const el = $('myNftList');
  el.innerHTML = '';
  if (!list || !list.length) {
    el.innerHTML = '<div class="note">Пока нет NFT</div>';
    return;
  }
  list.forEach(item => {
    const div = document.createElement('div');
    div.className = 'nft-item rarity-' + item.rarity;
    div.innerHTML = '<div class="nft-emoji">' + item.emoji + '</div><div class="nft-info"><div class="nft-name">' + item.name + '</div><div class="nft-number">#' + item.numbers.join(', #') + '</div></div>';
    el.appendChild(div);
  });
});

socket.on('global_history', (list) => { $('messages').innerHTML = ''; list.forEach(m => addMessage(m, m.user === myName)); });
socket.on('global_message', (m) => { if (currentMode === 'global') addMessage(m, m.user === myName); });
socket.on('global_image', (m) => { if (currentMode === 'global') addMessage(m, m.user === myName); });
socket.on('private_history', (list) => { $('messages').innerHTML = ''; list.forEach(m => addMessage({ ...m, user: m.from }, m.from === myName)); });
socket.on('private_message', (m) => { if (currentMode === 'private') addMessage({ ...m, user: m.from }, m.from === myName); });
socket.on('channel_history', ({ channel, messages }) => {
  if (currentMode === 'channel' && currentChannel === channel) { $('messages').innerHTML = ''; messages.forEach(m => addMessage(m, m.user === myName)); }
});
socket.on('channel_message', (m) => { if (currentMode === 'channel' && currentChannel === m.channel) addMessage(m, m.user === myName); });
socket.on('channel_image', (m) => { if (currentMode === 'channel' && currentChannel === m.channel) addMessage(m, m.user === myName); });

socket.on('users_list', (list) => {
  const el = $('usersList');
  el.innerHTML = '';
  list.forEach(u => {
    const div = document.createElement('div');
    div.className = 'user-item';
    div.dataset.name = u.name;
    const left = document.createElement('div');
    left.className = 'user-left';
    const av = document.createElement('div');
    av.className = 'user-avatar';
    av.textContent = u.avatar || '😀';
    left.appendChild(av);
    const info = document.createElement('div');
    info.innerHTML = '<div>' + u.name + '</div>' + (u.status ? '<div class="user-status-text">' + u.status + '</div>' : '');
    left.appendChild(info);
    div.appendChild(left);
    const status = document.createElement('span');
    status.className = 'status ' + (u.online ? '' : 'off');
    status.textContent = u.online ? 'онлайн' : formatLastSeen(u.lastSeen);
    div.appendChild(status);
    div.addEventListener('click', () => openPrivate(u.name));
    el.appendChild(div);
  });
});

socket.on('channels_list', (list) => {
  const el = $('channelsList');
  el.innerHTML = '<div style="padding:0 16px 12px"><input type="text" id="newChannelInput" placeholder="Название нового канала" maxlength="30" /><button class="btn btn-sm" id="createChannelBtn" style="margin-top:8px">+ Создать канал</button></div>';
  $('createChannelBtn').addEventListener('click', () => {
    const name = $('newChannelInput').value.trim().toLowerCase();
    if (!name) return;
    socket.emit('create_channel', name);
    $('newChannelInput').value = '';
    openChannel(name);
  });
  list.forEach(ch => {
    const div = document.createElement('div');
    div.className = 'channel-item';
    div.dataset.name = ch.name;
    div.textContent = '📢 ' + ch.name;
    div.addEventListener('click', () => openChannel(ch.name));
    el.appendChild(div);
  });
});

socket.on('typing', ({ user, target }) => {
  if (user === myName) return;
  if (currentMode === 'global' && target === 'global') $('typingIndicator').textContent = user + ' печатает...';
  else if (currentMode === 'private') $('typingIndicator').textContent = 'печатает...';
  else if (currentMode === 'channel') $('typingIndicator').textContent = user + ' печатает...';
});
socket.on('stop_typing', () => { $('typingIndicator').textContent = ''; });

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

socket.on('message_deleted', ({ id }) => {
  document.querySelectorAll('.msg-bubble').forEach(el => {
    if (el.dataset.msgId === String(id)) el.parentElement.remove();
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

  socket.on('register', (data) => {
    const name = typeof data === 'string' ? data : data.name;
    if (!name) return;
    currentUser = name;
    users.set(socket.id, name);
    knownUsers.add(name);
    if (typeof data === 'object') {
      profiles[name] = { avatar: data.avatar || '😀', status: data.status || '' };
      saveProfiles();
    }
    if (!coins[name]) {
      coins[name] = 50;
      saveCoins();
    }
    socket.emit('coins_update', name === ADMIN_NAME ? 999999 : (coins[name] || 0));
    socket.join('user:' + name);
  });

  socket.on('add_coin', (name) => {
    if (!name || name === ADMIN_NAME) return;
    coins[name] = (coins[name] || 0) + 1;
    saveCoins();
    const target = findByUsername(name);
    if (target) io.to(target[0]).emit('coins_update', coins[name]);
  });

  socket.on('update_profile', ({ name, avatar, status }) => {
    if (!name) return;
    profiles[name] = { avatar: avatar || '😀', status: status || '' };
    saveProfiles();
  });

  socket.on('change_name', ({ oldName, newName }) => {
    if (!oldName || !newName) return;
    knownUsers.add(newName);
    currentUser = newName;
    users.set(socket.id, newName);
    socket.leave('user:' + oldName);
    socket.join('user:' + newName);
  });

  socket.on('join_global', (name) => { currentUser = name; socket.join('global'); socket.emit('global_history', globalHistory); });

  socket.on('global_message', ({ user, text, gift, avatar }) => {
    if (!user || !text || !text.trim()) return;
    const id = Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    const msg = { id, user, text: text.trim().slice(0, 2000), time: Date.now(), gift: !!gift, avatar: avatar || '😀' };
    globalHistory.push(msg);
    if (globalHistory.length > 200) globalHistory.shift();
    saveGlobal();
    io.to('global').emit('global_message', msg);
  });

  socket.on('global_image', ({ user, image, avatar }) => {
    if (!user || !image || !image.startsWith('data:image/')) return;
    const id = Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    const msg = { id, user, image, time: Date.now(), avatar: avatar || '😀' };
    globalHistory.push(msg);
    if (globalHistory.length > 100) globalHistory.shift();
    saveGlobal();
    io.to('global').emit('global_image', msg);
  });

  socket.on('global_gift', ({ user, gift, avatar }) => {
    if (!user || !gift) return;
    if (user !== ADMIN_NAME) {
      if ((coins[user] || 0) < gift.price) { socket.emit('error_msg', 'Не хватает монет'); return; }
      coins[user] -= gift.price; saveCoins(); socket.emit('coins_update', coins[user]);
    }
    const id = Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    const msg = { id, user, text: gift.emoji, gift: true, giftName: gift.name, giftPrice: gift.price, rarity: gift.rarity, time: Date.now(), avatar: avatar || '😀' };
    globalHistory.push(msg);
    if (globalHistory.length > 200) globalHistory.shift();
    saveGlobal();
    io.to('global').emit('global_message', msg);
  });

  socket.on('global_nft', ({ user, nft, avatar }) => {
    if (!user || !nft) return;
    if (user !== ADMIN_NAME) {
      if ((coins[user] || 0) < nft.price) { socket.emit('error_msg', 'Не хватает монет'); return; }
      coins[user] -= nft.price; saveCoins(); socket.emit('coins_update', coins[user]);
    }
    const num = issueNFT(nft.id, user);
    if (!num) { socket.emit('error_msg', 'Тираж закончился'); return; }
    const id = Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    const msg = { id, user, text: nft.emoji, nft: true, giftName: nft.name, giftPrice: nft.price, rarity: nft.rarity, nftNumber: num, supply: nft.supply, time: Date.now(), avatar: avatar || '😀' };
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

  socket.on('private_message', ({ a, b, text, gift, avatar }) => {
    if (!a || !b || !text || !text.trim()) return;
    const key = dialogKey(a, b);
    if (!dialogs[key]) dialogs[key] = [];
    const id = Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    const msg = { id, from: a, text: text.trim().slice(0, 2000), time: Date.now(), gift: !!gift, avatar: avatar || '😀' };
    dialogs[key].push(msg);
    if (dialogs[key].length > 500) dialogs[key].shift();
    saveData();
    io.to('private:' + key).emit('private_message', msg);
  });

  socket.on('private_image', ({ a, b, image, avatar }) => {
    if (!a || !b || !image || !image.startsWith('data:image/')) return;
    const key = dialogKey(a, b);
    if (!dialogs[key]) dialogs[key] = [];
    const id = Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    const msg = { id, from: a, image, time: Date.now(), avatar: avatar || '😀' };
    dialogs[key].push(msg);
    if (dialogs[key].length > 200) dialogs[key].shift();
    saveData();
    io.to('private:' + key).emit('private_message', msg);
  });

  socket.on('private_gift', ({ a, b, gift, avatar }) => {
    if (!a || !b || !gift) return;
    if (a !== ADMIN_NAME) {
      if ((coins[a] || 0) < gift.price) { socket.emit('error_msg', 'Не хватает монет'); return; }
      coins[a] -= gift.price; saveCoins(); socket.emit('coins_update', coins[a]);
    }
    const key = dialogKey(a, b);
    if (!dialogs[key]) dialogs[key] = [];
    const id = Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    const msg = { id, from: a, text: gift.emoji, gift: true, giftName: gift.name, giftPrice: gift.price, rarity: gift.rarity, time: Date.now(), avatar: avatar || '😀' };
    dialogs[key].push(msg);
    if (dialogs[key].length > 500) dialogs[key].shift();
    saveData();
    io.to('private:' + key).emit('private_message', msg);
  });

  socket.on('private_nft', ({ a, b, nft, avatar }) => {
    if (!a || !b || !nft) return;
    if (a !== ADMIN_NAME) {
      if ((coins[a] || 0) < nft.price) { socket.emit('error_msg', 'Не хватает монет'); return; }
      coins[a] -= nft.price; saveCoins(); socket.emit('coins_update', coins[a]);
    }
    const num = issueNFT(nft.id, a);
    if (!num) { socket.emit('error_msg', 'Тираж закончился'); return; }
    const key = dialogKey(a, b);
    if (!dialogs[key]) dialogs[key] = [];
    const id = Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    const msg = { id, from: a, text: nft.emoji, nft: true, giftName: nft.name, giftPrice: nft.price, rarity: nft.rarity, nftNumber: num, supply: nft.supply, time: Date.now(), avatar: avatar || '😀' };
    dialogs[key].push(msg);
    if (dialogs[key].length > 500) dialogs[key].shift();
    saveData();
    io.to('private:' + key).emit('private_message', msg);
  });

  socket.on('create_channel', (name) => {
    if (!name) return;
    if (!channels[name]) channels[name] = [];
    saveChannels();
    socket.join('channel:' + name);
    socket.emit('channel_history', { channel: name, messages: channels[name] });
    io.emit('channels_list', Object.keys(channels).map(n => ({ name: n })));
  });

  socket.on('open_channel', (name) => {
    if (!channels[name]) channels[name] = [];
    socket.join('channel:' + name);
    socket.emit('channel_history', { channel: name, messages: channels[name] });
  });

  socket.on('channel_message', ({ channel, user, text, gift, avatar }) => {
    if (!channel || !user || !text || !text.trim()) return;
    if (!channels[channel]) channels[channel] = [];
    const id = Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    const msg = { id, channel, user, text: text.trim().slice(0, 2000), time: Date.now(), gift: !!gift, avatar: avatar || '😀' };
    channels[channel].push(msg);
    if (channels[channel].length > 500) channels[channel].shift();
    saveChannels();
    io.to('channel:' + channel).emit('channel_message', msg);
  });

  socket.on('channel_image', ({ channel, user, image, avatar }) => {
    if (!channel || !user || !image || !image.startsWith('data:image/')) return;
    if (!channels[channel]) channels[channel] = [];
    const id = Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    const msg = { id, channel, user, image, time: Date.now(), avatar: avatar || '😀' };
    channels[channel].push(msg);
    if (channels[channel].length > 200) channels[channel].shift();
    saveChannels();
    io.to('channel:' + channel).emit('channel_image', msg);
  });

  socket.on('channel_gift', ({ channel, user, gift, avatar }) => {
    if (!channel || !user || !gift) return;
    if (user !== ADMIN_NAME) {
      if ((coins[user] || 0) < gift.price) { socket.emit('error_msg', 'Не хватает монет'); return; }
      coins[user] -= gift.price; saveCoins(); socket.emit('coins_update', coins[user]);
    }
    if (!channels[channel]) channels[channel] = [];
    const id = Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    const msg = { id, channel, user, text: gift.emoji, gift: true, giftName: gift.name, giftPrice: gift.price, rarity: gift.rarity, time: Date.now(), avatar: avatar || '😀' };
    channels[channel].push(msg);
    if (channels[channel].length > 500) channels[channel].shift();
    saveChannels();
    io.to('channel:' + channel).emit('channel_message', msg);
  });

  socket.on('channel_nft', ({ channel, user, nft, avatar }) => {
    if (!channel || !user || !nft) return;
    if (user !== ADMIN_NAME) {
      if ((coins[user] || 0) < nft.price) { socket.emit('error_msg', 'Не хватает монет'); return; }
      coins[user] -= nft.price; saveCoins(); socket.emit('coins_update', coins[user]);
    }
    const num = issueNFT(nft.id, user);
    if (!num) { socket.emit('error_msg', 'Тираж закончился'); return; }
    if (!channels[channel]) channels[channel] = [];
    const id = Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    const msg = { id, channel, user, text: nft.emoji, nft: true, giftName: nft.name, giftPrice: nft.price, rarity: nft.rarity, nftNumber: num, supply: nft.supply, time: Date.now(), avatar: avatar || '😀' };
    channels[channel].push(msg);
    if (channels[channel].length > 500) channels[channel].shift();
    saveChannels();
    io.to('channel:' + channel).emit('channel_message', msg);
  });

  socket.on('get_my_nfts', (name) => {
    if (!name) return;
    const list = [];
    NFT_GIFTS.forEach(g => {
      const owned = (nftOwners[g.id] || {})[name];
      if (owned && owned.length) list.push({ id: g.id, emoji: g.emoji, name: g.name, rarity: g.rarity, numbers: owned });
    });
    socket.emit('my_nfts', list);
  });

  socket.on('get_channels', () => { socket.emit('channels_list', Object.keys(channels).map(n => ({ name: n }))); });

  socket.on('typing', ({ user, target, partner, channel }) => {
    if (!user) return;
    if (target === 'global') socket.to('global').emit('typing', { user, target: 'global' });
    else if (target === 'private' && partner) { const key = dialogKey(user, partner); socket.to('private:' + key).emit('typing', { user, target: 'private' }); }
    else if (target === 'channel' && channel) socket.to('channel:' + channel).emit('typing', { user, target: 'channel' });
  });
  socket.on('stop_typing', () => { socket.emit('stop_typing'); io.emit('stop_typing'); });

  socket.on('get_users', () => {
    const onlineNames = new Set(Array.from(users.values()));
    const all = Array.from(knownUsers).map(name => {
      const p = profiles[name] || {};
      return { name, online: onlineNames.has(name), avatar: p.avatar || '😀', status: p.status || '', lastSeen: lastSeen[name] || 0 };
    });
    socket.emit('users_list', all);
  });

  socket.on('delete_message', ({ id, mode, key }) => {
    if (currentUser !== ADMIN_NAME) return;
    if (mode === 'global') {
      const idx = globalHistory.findIndex(m => m.id === id);
      if (idx !== -1) { globalHistory.splice(idx, 1); saveGlobal(); io.to('global').emit('message_deleted', { id }); }
    } else if (mode === 'channel' && key) {
      const channelName = key.replace('channel:', '');
      if (channels[channelName]) {
        const idx = channels[channelName].findIndex(m => m.id === id);
        if (idx !== -1) { channels[channelName].splice(idx, 1); saveChannels(); io.to('channel:' + channelName).emit('message_deleted', { id }); }
      }
    } else if (key && dialogs[key]) {
      const idx = dialogs[key].findIndex(m => m.id === id);
      if (idx !== -1) { dialogs[key].splice(idx, 1); saveData(); io.to('private:' + key).emit('message_deleted', { id }); }
    }
  });

  socket.on('call_invite', ({ from, to }) => { const t = findByUsername(to); if (t) io.to(t[0]).emit('call_incoming', { from }); });
  socket.on('call_offer', ({ to, offer }) => { const t = findByUsername(to); if (t) io.to(t[0]).emit('call_offer', { from: currentUser, offer }); });
  socket.on('call_answer', ({ to, answer }) => { const t = findByUsername(to); if (t) io.to(t[0]).emit('call_answer', { from: currentUser, answer }); });
  socket.on('call_ice', ({ to, candidate }) => { const t = findByUsername(to); if (t) io.to(t[0]).emit('call_ice', { from: currentUser, candidate }); });
  socket.on('call_end', ({ to }) => {
    const t = findByUsername(to); if (t) io.to(t[0]).emit('call_end');
    if (currentUser) { callsLog.push({ from: currentUser, to, time: Date.now() }); saveCalls(); }
  });
  socket.on('call_busy', ({ to }) => { const t = findByUsername(to); if (t) io.to(t[0]).emit('call_busy'); });

  socket.on('admin_login', (pass) => {
    if (currentUser === ADMIN_NAME && pass === ADMIN_PASS) socket.emit('admin_ok');
    else socket.emit('error_msg', 'Неверный пароль');
  });

  socket.on('admin_list', () => {
    const list = [];
    list.push({ key: 'global', title: 'Общий чат', count: globalHistory.length });
    Object.keys(dialogs).forEach(key => { const [a, b] = key.split('__'); list.push({ key, title: a + ' ↔ ' + b, count: dialogs[key].length }); });
    Object.keys(channels).forEach(name => { list.push({ key: 'channel:' + name, title: '📢 ' + name, count: channels[name].length }); });
    list.push({ key: 'calls', title: '📞 Журнал звонков', count: callsLog.length });
    socket.emit('admin_dialogs', list);
  });

  socket.on('admin_read', (key) => {
    if (key === 'global') socket.emit('admin_dialog_content', { title: 'Общий чат', messages: globalHistory });
    else if (key === 'calls') socket.emit('admin_dialog_content', { title: '📞 Журнал звонков', messages: callsLog.map(c => ({ from: c.from, text: '→ ' + c.to, time: c.time })) });
    else if (key.startsWith('channel:')) { const n = key.replace('channel:', ''); socket.emit('admin_dialog_content', { title: '📢 ' + n, messages: channels[n] || [] }); }
    else { const [a, b] = key.split('__'); socket.emit('admin_dialog_content', { title: a + ' ↔ ' + b, messages: dialogs[key] || [] }); }
  });

  socket.on('disconnect', () => {
    const name = users.get(socket.id);
    if (name) { lastSeen[name] = Date.now(); saveLastSeen(); }
    users.delete(socket.id);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, async () => {
  await loadAll();
  console.log('http://localhost:' + PORT);
});
