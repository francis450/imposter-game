/* Imposter — phone client */
const socket = io();
const $app = document.getElementById('app');

// ---------- local storage ----------
const store = {
  get: (k) => localStorage.getItem('imp_' + k),
  set: (k, v) => localStorage.setItem('imp_' + k, v),
  del: (k) => localStorage.removeItem('imp_' + k),
};
function uid() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'p' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}
const playerId = store.get('id') || (() => { const id = uid(); store.set('id', id); return id; })();

let CATS = [];
let myCats = JSON.parse(store.get('cats') || 'null'); // null = all ticked
let state = null;
let revealed = false;
let showBoard = false;
let board = [];
let seen = { roundNo: 0, phase: null, speaker: null };
const urlRoom = new URLSearchParams(location.search).get('room');

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const me = () => state.players.find((p) => p.id === state.you);
const nameOf = (id) => state.players.find((p) => p.id === id)?.name || '?';
const isHost = () => state && state.hostId === state.you;

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('show'), 2600);
}

// ---------- alerts: vibration (Android) + sound and flash (everyone, incl. iPhone) ----------
let audio;
function unlockAudio() {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
  } catch { /* no audio */ }
}
function beep(freqs) {
  if (!audio) return;
  let t = audio.currentTime;
  for (const f of freqs) {
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.frequency.value = f;
    o.type = 'sine';
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + 0.2);
    t += 0.22;
  }
}
function alertPlayer(kind) {
  const patterns = { reveal: [300, 120, 300, 120, 500], turn: [200], vote: [150, 80, 150], results: [400] };
  const tones = { reveal: [660, 880, 1100], turn: [880], vote: [520, 660], results: [440, 660] };
  if (navigator.vibrate) navigator.vibrate(patterns[kind] || [200]);
  beep(tones[kind] || [660]);
  const f = document.getElementById('flash');
  f.classList.remove('go');
  void f.offsetWidth;
  f.classList.add('go');
}

// ---------- socket ----------
let connected = true;
socket.on('connect', () => {
  connected = true;
  const code = store.get('room');
  if (code && store.get('name')) join({ code, silent: true });
  else render();
});
socket.on('disconnect', () => { connected = false; render(); });
socket.on('kicked', () => {
  store.del('room');
  state = null;
  toast('The host removed you from the room');
  render();
});
socket.on('state', (s) => {
  const prev = seen;
  state = s;
  if (s.notice) toast(s.notice);
  // Alerts on phase changes
  if (s.phase === 'reveal' && s.roundNo !== prev.roundNo) {
    revealed = false;
    if (s.round?.inRound) alertPlayer('reveal');
  }
  if (s.phase === 'vote' && prev.phase !== 'vote' && s.round?.inRound) alertPlayer('vote');
  if (s.phase === 'results' && prev.phase !== 'results') { alertPlayer('results'); loadBoard(); }
  const speaker = s.round?.speakerId ? `${s.roundNo}-${s.round.lap}-${s.round.turn}` : null;
  if (speaker && speaker !== prev.speaker && s.round.speakerId === s.you) alertPlayer('turn');
  seen = { roundNo: s.roundNo, phase: s.phase, speaker };
  render();
});

function join({ code, create, silent }) {
  const name = (document.getElementById('name')?.value ?? store.get('name') ?? '').trim();
  if (!name) return toast('Enter your name first');
  if (!create && !code) return toast('Enter the room code');
  store.set('name', name);
  socket.emit('join', { playerId, name, code, create, categories: myCats ?? CATS.map((c) => c.id) }, (res) => {
    if (res?.error) {
      if (silent) { store.del('room'); render(); } else toast(res.error);
      return;
    }
    store.set('room', res.code);
    history.replaceState(null, '', '/?room=' + res.code);
  });
}

async function loadBoard() {
  try { board = await (await fetch('/api/leaderboard')).json(); } catch { board = []; }
  if (showBoard) render();
}

// ---------- actions ----------
const actions = {
  toggleCat(id) {
    const all = CATS.map((c) => c.id);
    const cur = new Set(myCats ?? all);
    cur.has(id) ? cur.delete(id) : cur.add(id);
    myCats = all.filter((c) => cur.has(c));
    store.set('cats', JSON.stringify(myCats));
    if (state) socket.emit('categories', { categories: myCats });
    else render();
  },
  allCats() {
    myCats = myCats && myCats.length === CATS.length ? [] : CATS.map((c) => c.id);
    store.set('cats', JSON.stringify(myCats));
    if (state) socket.emit('categories', { categories: myCats }); else render();
  },
  create: () => join({ create: true }),
  join: () => join({ code: document.getElementById('code').value.trim().toUpperCase() }),
  start: () => socket.emit('start', {}, (r) => r?.error && toast(r.error)),
  reveal() { revealed = !revealed; render(); },
  ready() { revealed = false; socket.emit('ready'); },
  next: () => socket.emit('next'),
  vote: (id) => socket.emit('vote', { target: id }),
  force: () => socket.emit('force'),
  lobby: () => socket.emit('lobby'),
  kick(id) { if (confirm(`Remove ${nameOf(id)} from the room?`)) socket.emit('kick', { playerId: id }); },
  leave() {
    if (!confirm('Leave this room?')) return;
    socket.emit('leave');
    store.del('room');
    state = null;
    history.replaceState(null, '', '/');
    render();
  },
  board() { showBoard = true; loadBoard(); render(); },
  closeBoard() { showBoard = false; render(); },
  share() {
    const url = `${location.origin}/?room=${state.code}`;
    if (navigator.share) navigator.share({ title: 'Join my Imposter game', url }).catch(() => {});
    else navigator.clipboard?.writeText(url).then(() => toast('Link copied'));
  },
};
document.addEventListener('click', (e) => {
  unlockAudio();
  const el = e.target.closest('[data-action]');
  if (el && actions[el.dataset.action]) actions[el.dataset.action](el.dataset.arg);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'code') actions.join();
});

// ---------- views ----------
function catChips() {
  const sel = new Set(myCats ?? CATS.map((c) => c.id));
  return `<div class="chips">${CATS.map((c) =>
    `<button class="chip ${sel.has(c.id) ? 'on' : ''}" data-action="toggleCat" data-arg="${c.id}">${c.emoji} ${esc(c.name)}</button>`
  ).join('')}</div>
  <button class="btn ghost small" data-action="allCats">${sel.size === CATS.length ? 'Clear all' : 'Select all'}</button>`;
}

function homeView() {
  const code = store.get('room') ? '' : (urlRoom || '');
  return `
    <h1>🕵️ Imposter</h1>
    <p class="muted">Everyone gets the secret word, except the imposter. Describe it, then find the faker.</p>
    <label for="name">Your name</label>
    <input id="name" maxlength="20" autocomplete="nickname" value="${esc(store.get('name') || '')}" placeholder="e.g. Wanjiru">
    <label>Topics you know <span class="muted small">(game picks what most players know)</span></label>
    ${catChips()}
    <label for="code">Room code</label>
    <input id="code" class="code" maxlength="4" autocapitalize="characters" value="${esc(code)}" placeholder="ABCD">
    <button class="btn" data-action="join">Join room</button>
    <div class="center muted small">or</div>
    <button class="btn secondary" data-action="create">Create a new room</button>
    <button class="btn ghost" data-action="board">🏆 Leaderboard</button>`;
}

function playerList({ showKick = false, tags = () => '' } = {}) {
  return `<ul class="players">${state.players.map((p) => `
    <li class="${p.connected ? '' : 'off'}">
      <span class="name">${esc(p.name)}${p.id === state.you ? ' <span class="muted small">(you)</span>' : ''}</span>
      ${p.id === state.hostId ? '<span class="tag">👑 host</span>' : ''}
      ${!p.connected ? '<span class="tag">offline</span>' : ''}
      ${tags(p)}
      ${showKick && p.id !== state.you ? `<button class="x" data-action="kick" data-arg="${p.id}" aria-label="Remove">✕</button>` : ''}
    </li>`).join('')}</ul>`;
}

function lobbyView() {
  const n = state.players.filter((p) => p.connected).length;
  return `
    <div class="panel center">
      <div class="muted small">ROOM CODE</div>
      <div class="code-big">${state.code}</div>
      <img class="qr" src="/qr/${state.code}" alt="QR code to join">
      <button class="btn secondary" data-action="share">Share join link</button>
    </div>
    <h2>Players (${n})</h2>
    ${playerList({ showKick: isHost() })}
    ${isHost()
      ? `<button class="btn good" data-action="start" ${n < state.minPlayers ? 'disabled' : ''}>
          ${n < state.minPlayers ? `Waiting for ${state.minPlayers - n} more…` : 'Start round'}</button>`
      : `<p class="center muted">Waiting for ${esc(nameOf(state.hostId))} to start…</p>`}
    <h2>Your topics</h2>
    ${catChips()}
    <button class="btn ghost" data-action="board">🏆 Leaderboard</button>
    <button class="btn ghost" data-action="leave">Leave room</button>`;
}

function secretCard() {
  const r = state.round;
  if (!revealed) {
    return `<button class="card hidden" data-action="reveal">
      <div class="label">${esc(r.categoryName)}</div>
      <div class="word">👆 Tap to reveal</div>
      <div class="muted small">Keep your screen hidden from others</div></button>`;
  }
  if (r.role.imposter) {
    return `<button class="card imposter" data-action="reveal">
      <div class="label">${esc(r.categoryName)}</div>
      <div class="word">🕵️ You're the IMPOSTER</div>
      <div>Hint: <b>${esc(r.role.hint)}</b></div>
      <div class="muted small">Blend in. Tap to hide.</div></button>`;
  }
  return `<button class="card" data-action="reveal">
    <div class="label">${esc(r.categoryName)} · the word is</div>
    <div class="word">${esc(r.role.word)}</div>
    <div class="muted small">Tap to hide</div></button>`;
}

function spectatorView() {
  return `<div class="panel center"><p><b>Round in progress</b></p>
    <p class="muted">You joined mid-round. You'll be dealt in next round.</p></div>
    ${playerList()}`;
}

function revealView() {
  const r = state.round;
  if (!r.inRound) return spectatorView();
  const amReady = me().ready;
  const inRound = state.players.filter((p) => p.inRound);
  const nReady = inRound.filter((p) => p.ready).length;
  return `
    <h1>Round ${state.roundNo}</h1>
    <p class="muted">Check your secret, then tap ready.</p>
    ${secretCard()}
    <button class="btn good" data-action="ready" ${amReady ? 'disabled' : ''}>${amReady ? '✓ Ready, waiting for others' : "I'm ready"}</button>
    <h2>Ready ${nReady}/${inRound.length}</h2>
    ${playerList({ tags: (p) => (p.inRound ? (p.ready ? '<span class="tag good">ready</span>' : '<span class="tag">…</span>') : '') })}
    ${isHost() ? '<button class="btn ghost" data-action="force">Start without waiting</button>' : ''}`;
}

function describeView() {
  const r = state.round;
  const speaker = r.speakerId;
  const mine = speaker === state.you;
  return `
    <h1>Describe it</h1>
    <p class="muted">Lap ${r.lap} of ${state.laps}. Say one word or short phrase about the topic. Don't make it too obvious!</p>
    <div class="speaker ${mine ? 'me' : ''}">
      <div class="muted small">${mine ? 'YOUR TURN' : 'NOW SPEAKING'}</div>
      <div class="who">${mine ? '🎤 You!' : esc(nameOf(speaker))}</div>
      ${mine || isHost() ? `<button class="btn" data-action="next">${mine ? "I'm done" : 'Next player →'}</button>` : ''}
    </div>
    ${r.inRound ? secretCard() : ''}
    <h2>Speaking order</h2>
    <ul class="players">${r.order.map((id, i) => `
      <li class="${i === r.turn ? 'current' : i < r.turn ? 'done' : ''}">
        <span class="muted">${i + 1}.</span><span class="name">${esc(nameOf(id))}${id === state.you ? ' <span class="muted small">(you)</span>' : ''}</span>
        ${i < r.turn ? '<span class="tag good">✓</span>' : ''}
      </li>`).join('')}</ul>
    ${isHost() ? '<button class="btn ghost" data-action="force">Skip to voting</button>' : ''}`;
}

function voteView() {
  const r = state.round;
  if (!r.inRound) return spectatorView();
  const inRound = state.players.filter((p) => p.inRound);
  const nVoted = inRound.filter((p) => p.voted).length;
  return `
    <h1>Who's the imposter?</h1>
    <p class="muted">Tap your suspect. You can change your vote until everyone has voted.</p>
    <div class="votes">${inRound.filter((p) => p.id !== state.you).map((p) => `
      <button class="${r.myVote === p.id ? 'sel' : ''}" data-action="vote" data-arg="${p.id}">
        <span>${esc(p.name)}</span><span>${r.myVote === p.id ? '🎯' : ''}</span></button>`).join('')}
    </div>
    <h2>Voted ${nVoted}/${inRound.length}</h2>
    ${playerList({ tags: (p) => (p.inRound ? (p.voted ? '<span class="tag good">voted</span>' : '<span class="tag">…</span>') : '') })}
    ${isHost() ? '<button class="btn ghost" data-action="force">Reveal now</button>' : ''}`;
}

function resultsView() {
  const res = state.round.result;
  const maxVotes = Math.max(1, ...res.tally.map((t) => t.votes));
  const myAward = res.awards.find((a) => a.id === state.you);
  return `
    <div class="banner ${res.caught ? 'good' : 'bad'}">
      <div class="big">${res.caught ? '🎯 Imposter caught!' : '🕵️ The imposter escaped!'}</div>
      <p><b>${esc(res.imposterName)}</b> was the imposter${res.tie ? ' (the vote was a tie)' : ''}.</p>
      <p class="muted">Word: <b>${esc(res.word)}</b> · Imposter's hint: ${esc(res.hint)}</p>
    </div>
    ${myAward ? `<div class="panel center"><b>${myAward.won ? 'You won' : 'You lost'} this round</b>
      · +${myAward.points} pts${myAward.bonus ? ' (incl. streak bonus 🔥)' : ''}
      <div class="muted small">Total ${myAward.total} pts · streak ${myAward.streak}</div></div>` : ''}
    <h2>Votes</h2>
    ${res.tally.map((t) => `<div class="panel" style="padding:10px 14px;margin:6px 0">
      <div class="row"><span>${esc(t.name)} ${t.id === res.imposterId ? '🕵️' : ''}</span>
      <span style="text-align:right">${t.votes} vote${t.votes === 1 ? '' : 's'}</span></div>
      <div class="bar"><div style="width:${(t.votes / maxVotes) * 100}%"></div></div></div>`).join('')}
    <p class="muted small">${res.votes.map((v) => `${esc(v.from)} → ${esc(v.to)}`).join(' · ')}</p>
    <h2>Points this round</h2>
    <table><tr><th></th><th>Player</th><th>+Pts</th><th>Streak</th><th>Total</th></tr>
    ${res.awards.map((a, i) => `<tr><td>${i + 1}</td><td>${esc(a.name)}${a.isImposter ? ' 🕵️' : ''}</td>
      <td>+${a.points}${a.bonus ? '🔥' : ''}</td><td>${a.streak}</td><td>${a.total}</td></tr>`).join('')}</table>
    ${isHost()
      ? `<button class="btn good" data-action="start">Next round</button>
         <button class="btn secondary" data-action="lobby">Back to lobby</button>`
      : `<p class="center muted">Waiting for ${esc(nameOf(state.hostId))} to start the next round…</p>`}
    <button class="btn ghost" data-action="board">🏆 Leaderboard</button>`;
}

function boardView() {
  return `<div class="overlay"><main>
    <h1>🏆 Leaderboard</h1>
    <p class="muted small">+1 for voting out the imposter · +3 for escaping as imposter · +1 bonus per win on a 3+ win streak</p>
    ${board.length ? `<table>
      <tr><th>#</th><th>Player</th><th>Pts</th><th>Wins</th><th>Best🔥</th><th>🕵️ Esc/Caught</th><th>🎯</th></tr>
      ${board.map((p, i) => `<tr><td>${i + 1}</td><td>${esc(p.name)}</td><td><b>${p.points}</b></td>
        <td>${p.wins}/${p.rounds}</td><td>${p.bestStreak}${p.streak >= 3 ? ' 🔥' : ''}</td>
        <td>${p.imposterEscapes}/${p.imposterCaught}</td><td>${p.correctVotes}</td></tr>`).join('')}
    </table>` : '<p class="muted">No games played yet.</p>'}
    <button class="btn" data-action="closeBoard">Close</button>
  </main></div>`;
}

function render() {
  // Keep typed values when re-rendering the home screen
  const typed = !state && { name: document.getElementById('name')?.value, code: document.getElementById('code')?.value };
  let html;
  if (!state) html = homeView();
  else html = { lobby: lobbyView, reveal: revealView, describe: describeView, vote: voteView, results: resultsView }[state.phase]();
  if (!connected) html = '<div class="status">Reconnecting…</div>' + html;
  if (showBoard) html += boardView();
  $app.innerHTML = html;
  if (typed) {
    if (typed.name != null) document.getElementById('name').value = typed.name;
    if (typed.code != null) document.getElementById('code').value = typed.code;
  }
}

fetch('/api/categories').then((r) => r.json()).then((c) => { CATS = c; render(); });
