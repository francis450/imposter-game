// Persistent player stats, stored as a JSON file keyed by (case-insensitive) player name.
const fs = require('fs');
const path = require('path');

const DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const FILE = path.join(DIR, 'stats.json');

let db = { players: {} };
try {
  db = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (!db.players) db.players = {};
} catch {
  /* first run */
}

let timer = null;
function save() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    try {
      fs.mkdirSync(DIR, { recursive: true });
      fs.writeFileSync(FILE + '.tmp', JSON.stringify(db, null, 2));
      fs.renameSync(FILE + '.tmp', FILE);
    } catch (e) {
      console.error('Could not save stats:', e.message);
    }
  }, 250);
}

const key = (name) => name.trim().toLowerCase().replace(/\s+/g, ' ');

function get(name) {
  const k = key(name);
  if (!db.players[k]) {
    db.players[k] = {
      name, points: 0, rounds: 0, wins: 0, streak: 0, bestStreak: 0,
      correctVotes: 0, imposterRounds: 0, imposterEscapes: 0, imposterCaught: 0,
    };
  }
  db.players[k].name = name; // keep latest capitalisation
  return db.players[k];
}

// Scoring: +1 for voting for the imposter, +3 for an imposter who escapes,
// +1 streak bonus for every win once you are on a 3+ win streak.
const STREAK_BONUS_FROM = 3;

function record(name, { won, isImposter, caught, correctVote }) {
  const s = get(name);
  let points = 0;
  s.rounds++;
  if (correctVote) { points += 1; s.correctVotes++; }
  if (isImposter) {
    s.imposterRounds++;
    if (caught) s.imposterCaught++;
    else { s.imposterEscapes++; points += 3; }
  }
  let bonus = 0;
  if (won) {
    s.wins++;
    s.streak++;
    s.bestStreak = Math.max(s.bestStreak, s.streak);
    if (s.streak >= STREAK_BONUS_FROM) bonus = 1;
  } else {
    s.streak = 0;
  }
  points += bonus;
  s.points += points;
  save();
  return { points, bonus, streak: s.streak, total: s.points };
}

function leaderboard() {
  return Object.values(db.players)
    .sort((a, b) => b.points - a.points || b.bestStreak - a.bestStreak || a.name.localeCompare(b.name))
    .slice(0, 100);
}

module.exports = { record, leaderboard, key };
