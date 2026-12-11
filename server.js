const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');
const QRCode = require('qrcode');
const { CATEGORIES } = require('./topics');
const stats = require('./stats');

const PORT = process.env.PORT || 3000;
const MAX_PLAYERS = 16;
const MIN_PLAYERS = 3;
const LAPS = 2; // description rounds before voting

const app = express();
app.set('trust proxy', true);
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));
app.get('/api/categories', (req, res) =>
  res.json(Object.entries(CATEGORIES).map(([id, c]) => ({ id, name: c.name, emoji: c.emoji }))));
app.get('/api/leaderboard', (req, res) => res.json(stats.leaderboard()));
app.get('/qr/:code', async (req, res) => {
  const code = String(req.params.code).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6);
  const url = `${req.protocol}://${req.get('host')}/?room=${code}`;
  res.type('image/svg+xml').send(await QRCode.toString(url, { type: 'svg', margin: 1 }));
});
app.get('/healthz', (req, res) => res.send('ok'));

// ---------- helpers ----------
const rooms = new Map();
const rand = (arr) => arr[Math.floor(Math.random() * arr.length)];
function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const cleanName = (n) => String(n || '').replace(/\s+/g, ' ').trim().slice(0, 20);
const cleanCats = (c) => (Array.isArray(c) ? c.filter((x) => CATEGORIES[x]) : []);

function makeCode() {
  const L = 'ABCDEFGHJKMNPQRSTUVWXYZ';
  let c;
  do c = Array.from({ length: 4 }, () => rand(L)).join('');
  while (rooms.has(c));
  return c;
}

function createRoom() {
  const room = {
    code: makeCode(), hostId: null, players: [], phase: 'lobby', round: null,
    roundNo: 0, used: new Set(), lastCategory: null, lastImposter: null, lastActive: Date.now(),
  };
  rooms.set(room.code, room);
  return room;
}

const findPlayer = (room, id) => room.players.find((p) => p.id === id);
const isConnected = (room, id) => !!findPlayer(room, id)?.connected;

// Pick the category the most players know (players with nothing ticked count as knowing everything).
function pickCategory(room, players) {
  const all = Object.keys(CATEGORIES);
  const counts = Object.fromEntries(all.map((c) => [c, 0]));
  for (const p of players) for (const c of (p.categories.length ? p.categories : all)) counts[c]++;
  const max = Math.max(...Object.values(counts));
  let top = all.filter((c) => counts[c] === max);
  if (top.length > 1) top = top.filter((c) => c !== room.lastCategory);
  return rand(top);
}

function startRound(room) {
  const players = room.players.filter((p) => p.connected);
  if (players.length < MIN_PLAYERS) return `Need at least ${MIN_PLAYERS} connected players`;

  const catId = pickCategory(room, players);
  const cat = CATEGORIES[catId];
  let pool = cat.words.filter((w) => !room.used.has(w.word));
  if (!pool.length) {
    cat.words.forEach((w) => room.used.delete(w.word));
    pool = cat.words;
  }
  const pick = rand(pool);
  room.used.add(pick.word);

  let candidates = players.filter((p) => p.id !== room.lastImposter);
  if (!candidates.length) candidates = players;
  const imposter = rand(candidates);

  // Speaking order: the imposter never goes first.
  let order = shuffle(players.map((p) => p.id));
  if (order[0] === imposter.id) order.push(order.shift());

  room.roundNo++;
  room.lastCategory = catId;
  room.lastImposter = imposter.id;
  room.phase = 'reveal';
  room.round = {
    categoryName: `${cat.emoji} ${cat.name}`, word: pick.word, hint: pick.hint,
    imposterId: imposter.id, playerIds: players.map((p) => p.id), order,
    ready: [], lap: 1, turn: 0, votes: {}, result: null,
  };
  return null;
}

function advanceTurn(room) {
  const r = room.round;
  r.turn++;
  if (r.turn >= r.order.length) {
    r.turn = 0;
    r.lap++;
    if (r.lap > LAPS) room.phase = 'vote';
  }
}

function resolveVotes(room) {
  const r = room.round;
  const tally = {};
  for (const t of Object.values(r.votes)) tally[t] = (tally[t] || 0) + 1;
  const max = Math.max(0, ...Object.values(tally));
  const top = Object.keys(tally).filter((id) => tally[id] === max);
  const caught = max > 0 && top.length === 1 && top[0] === r.imposterId;
  const nameOf = (id) => findPlayer(room, id)?.name || '(left)';

  const awards = r.playerIds
    .filter((id) => findPlayer(room, id))
    .map((id) => {
      const isImposter = id === r.imposterId;
      const correctVote = !isImposter && r.votes[id] === r.imposterId;
      const won = isImposter ? !caught : caught;
      const res = stats.record(nameOf(id), { won, isImposter, caught, correctVote });
      return { id, name: nameOf(id), won, isImposter, correctVote, ...res };
    })
    .sort((a, b) => b.points - a.points);

  r.result = {
    caught,
    tie: max > 0 && top.length > 1,
    imposterName: nameOf(r.imposterId),
    tally: r.playerIds
      .map((id) => ({ id, name: nameOf(id), votes: tally[id] || 0 }))
      .sort((a, b) => b.votes - a.votes),
    votes: Object.entries(r.votes).map(([v, t]) => ({ from: nameOf(v), to: nameOf(t) })),
    awards,
  };
  room.phase = 'results';
}

// Move the game forward when everyone still connected has acted.
function checkProgress(room) {
  const r = room.round;
  if (!r) return;
  const active = r.playerIds.filter((id) => isConnected(room, id));
  if (!active.length) return;
  if (room.phase === 'reveal' && active.every((id) => r.ready.includes(id))) room.phase = 'describe';
  if (room.phase === 'vote' && active.every((id) => id in r.votes)) resolveVotes(room);
}

function removePlayer(room, id) {
  room.players = room.players.filter((p) => p.id !== id);
  const r = room.round;
  if (r && room.phase !== 'results' && r.playerIds.includes(id)) {
    if (id === r.imposterId || r.playerIds.length - 1 < MIN_PLAYERS) {
      room.phase = 'lobby';
      room.round = null;
      room.notice = id === r.imposterId
        ? 'The imposter left, so the round was cancelled.'
        : 'Not enough players left, so the round was cancelled.';
    } else {
      r.playerIds = r.playerIds.filter((x) => x !== id);
      const idx = r.order.indexOf(id);
      r.order.splice(idx, 1);
      if (idx < r.turn) r.turn--;
      if (room.phase === 'describe' && r.turn >= r.order.length) { r.turn = r.order.length - 1; advanceTurn(room); }
      r.ready = r.ready.filter((x) => x !== id);
      delete r.votes[id];
      for (const [v, t] of Object.entries(r.votes)) if (t === id) delete r.votes[v];
    }
  }
  if (room.hostId === id) room.hostId = (room.players.find((p) => p.connected) || room.players[0])?.id || null;
  if (!room.players.length) rooms.delete(room.code);
  checkProgress(room);
}

// Each player gets their own view: the imposter never sees the word, nobody sees who the imposter is.
function viewFor(room, me) {
  const r = room.round;
  const view = {
    code: room.code, phase: room.phase, hostId: room.hostId, you: me.id, roundNo: room.roundNo,
    notice: room.notice || null, minPlayers: MIN_PLAYERS, laps: LAPS,
    players: room.players.map((p) => ({
      id: p.id, name: p.name, connected: !!p.connected,
      inRound: !!r && r.playerIds.includes(p.id),
      ready: !!r && r.ready.includes(p.id),
      voted: !!r && p.id in r.votes,
    })),
    myCategories: me.categories,
  };
  if (r) {
    const inRound = r.playerIds.includes(me.id);
    view.round = {
      categoryName: r.categoryName, lap: r.lap, turn: r.turn, order: r.order, inRound,
      speakerId: room.phase === 'describe' ? r.order[r.turn] : null,
      myVote: r.votes[me.id] || null,
    };
    if (inRound) {
      view.round.role = me.id === r.imposterId ? { imposter: true, hint: r.hint } : { imposter: false, word: r.word };
    }
    if (room.phase === 'results') view.round.result = { ...r.result, word: r.word, hint: r.hint, imposterId: r.imposterId };
  }
  return view;
}

function broadcast(room) {
  if (!rooms.has(room.code)) return;
  room.lastActive = Date.now();
  for (const p of room.players) if (p.connected) io.to(p.socketId).emit('state', viewFor(room, p));
  room.notice = null;
}

// ---------- sockets ----------
io.on('connection', (socket) => {
  const ctx = () => {
    const { code, playerId } = socket.data;
    const room = code && rooms.get(code);
    const me = room && findPlayer(room, playerId);
    return me ? { room, me } : {};
  };
  const hostCtx = () => {
    const c = ctx();
    return c.room && c.room.hostId === c.me.id ? c : {};
  };
  const on = (ev, fn) => socket.on(ev, (msg, ack) => {
    let replied = false;
    const reply = (r) => { if (!replied && typeof ack === 'function') { replied = true; ack(r); } };
    try { fn(msg || {}, reply); reply({ ok: true }); } catch (e) { console.error(ev, e); reply({ error: 'Server error' }); }
  });

  on('join', (msg, reply) => {
    const name = cleanName(msg.name);
    const pid = String(msg.playerId || '').slice(0, 64);
    if (!name) return reply({ error: 'Enter your name first' });
    if (!pid) return reply({ error: 'Missing player id' });
    let room;
    if (msg.create) room = createRoom();
    else {
      room = rooms.get(String(msg.code || '').trim().toUpperCase());
      if (!room) return reply({ error: 'Room not found. Check the code.' });
    }
    if (room.players.some((p) => p.id !== pid && stats.key(p.name) === stats.key(name))) {
      return reply({ error: 'Someone in this room already has that name' });
    }
    let me = findPlayer(room, pid);
    if (!me) {
      if (room.players.length >= MAX_PLAYERS) return reply({ error: 'Room is full' });
      me = { id: pid };
      room.players.push(me);
    }
    // Switching rooms: leave the old one.
    const prev = socket.data.code && rooms.get(socket.data.code);
    if (prev && prev !== room) { removePlayer(prev, socket.data.playerId); broadcast(prev); }

    Object.assign(me, { name, categories: cleanCats(msg.categories), connected: true, socketId: socket.id });
    socket.data = { code: room.code, playerId: pid };
    if (!findPlayer(room, room.hostId)) room.hostId = pid;
    reply({ ok: true, code: room.code });
    broadcast(room);
  });

  on('categories', (msg) => {
    const { room, me } = ctx();
    if (!room) return;
    me.categories = cleanCats(msg.categories);
    broadcast(room);
  });

  on('start', (msg, reply) => {
    const { room } = hostCtx();
    if (!room) return reply({ error: 'Only the host can start' });
    if (!['lobby', 'results'].includes(room.phase)) return reply({ error: 'A round is already running' });
    const err = startRound(room);
    if (err) return reply({ error: err });
    reply({ ok: true });
    broadcast(room);
  });

  on('ready', () => {
    const { room, me } = ctx();
    const r = room?.round;
    if (!r || room.phase !== 'reveal' || !r.playerIds.includes(me.id)) return;
    if (!r.ready.includes(me.id)) r.ready.push(me.id);
    checkProgress(room);
    broadcast(room);
  });

  on('next', () => {
    const { room, me } = ctx();
    const r = room?.round;
    if (!r || room.phase !== 'describe') return;
    if (me.id !== r.order[r.turn] && me.id !== room.hostId) return;
    advanceTurn(room);
    broadcast(room);
  });

  on('vote', (msg) => {
    const { room, me } = ctx();
    const r = room?.round;
    if (!r || room.phase !== 'vote' || !r.playerIds.includes(me.id)) return;
    if (msg.target === me.id || !r.playerIds.includes(msg.target)) return;
    r.votes[me.id] = msg.target;
    checkProgress(room);
    broadcast(room);
  });

  // Host overrides for when someone is slow or away.
  on('force', (msg) => {
    const { room } = hostCtx();
    if (!room?.round) return;
    if (room.phase === 'reveal') room.phase = 'describe';
    else if (room.phase === 'describe') room.phase = 'vote';
    else if (room.phase === 'vote') resolveVotes(room);
    broadcast(room);
  });

  on('lobby', () => {
    const { room } = hostCtx();
    if (!room) return;
    room.phase = 'lobby';
    room.round = null;
    broadcast(room);
  });

  on('kick', (msg) => {
    const { room, me } = hostCtx();
    if (!room || msg.playerId === me.id) return;
    const target = findPlayer(room, msg.playerId);
    if (!target) return;
    if (target.connected) io.to(target.socketId).emit('kicked');
    removePlayer(room, target.id);
    broadcast(room);
  });

  on('leave', () => {
    const { room, me } = ctx();
    socket.data = {};
    if (!room) return;
    removePlayer(room, me.id);
    broadcast(room);
  });

  socket.on('disconnect', () => {
    const { room, me } = ctx();
    if (!room || me.socketId !== socket.id) return;
    me.connected = false;
    checkProgress(room);
    broadcast(room);
    // Hand host to someone else if the host doesn't come back quickly.
    if (room.hostId === me.id) {
      setTimeout(() => {
        if (rooms.has(room.code) && room.hostId === me.id && !me.connected) {
          const next = room.players.find((p) => p.connected);
          if (next) { room.hostId = next.id; broadcast(room); }
        }
      }, 20000);
    }
  });
});

// Drop rooms nobody has touched in 3 hours.
setInterval(() => {
  const cutoff = Date.now() - 3 * 60 * 60 * 1000;
  for (const [code, room] of rooms) {
    if (room.lastActive < cutoff && !room.players.some((p) => p.connected)) rooms.delete(code);
  }
}, 10 * 60 * 1000).unref();

server.listen(PORT, () => console.log(`Imposter running on http://localhost:${PORT}`));
