// End-to-end simulation: starts the server on a test port, plays 2 rounds with 5 bots.
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { io } = require('socket.io-client');
const assert = require('assert');

const PORT = 3999;
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'imp-'));
const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
  env: { ...process.env, PORT, DATA_DIR }, stdio: 'inherit',
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function bot(name) {
  const s = io(`http://localhost:${PORT}`, { forceNew: true });
  const b = { name, id: 'id-' + name, s, state: null };
  s.on('state', (st) => (b.state = st));
  b.emit = (ev, msg = {}) => new Promise((r) => s.emit(ev, msg, r));
  return b;
}

(async () => {
  try {
    await wait(600);
    const names = ['Amina', 'Brian', 'Chloe', 'David', 'Esther'];
    const bots = names.map(bot);
    const [host] = bots;
    const res = await host.emit('join', { create: true, playerId: host.id, name: host.name, categories: ['hardware', 'office'] });
    assert(res.ok, 'create failed');
    const code = res.code;
    for (const b of bots.slice(1)) {
      const r = await b.emit('join', { code, playerId: b.id, name: b.name, categories: ['hardware'] });
      assert(r.ok, 'join failed: ' + JSON.stringify(r));
    }
    // duplicate name rejected
    const dup = bot('x');
    assert((await dup.emit('join', { code, playerId: 'other', name: 'amina' })).error);
    dup.s.close();
    await wait(100);
    assert.equal(host.state.players.length, 5);

    for (let round = 1; round <= 2; round++) {
      assert((await host.emit('start')).ok);
      await wait(100);
      const st = host.state;
      assert.equal(st.phase, 'reveal');
      assert.match(st.round.categoryName, /IT Hardware/, 'should pick the category everyone knows');
      const imposters = bots.filter((b) => b.state.round.role.imposter);
      assert.equal(imposters.length, 1, 'exactly one imposter');
      const imp = imposters[0];
      const word = bots.find((b) => !b.state.round.role.imposter).state.round.role.word;
      assert(!JSON.stringify(imp.state).includes(word), 'imposter must not receive the word');
      assert.notEqual(st.round.order[0], imp.id, 'imposter never speaks first');
      console.log(`Round ${round}: word="${word}", hint="${imp.state.round.role.hint}", imposter=${imp.name}`);

      for (const b of bots) await b.emit('ready');
      await wait(100);
      assert.equal(host.state.phase, 'describe');

      // 2 laps of 5 speakers; each speaker taps done
      for (let i = 0; i < 10; i++) {
        const speaker = host.state.round.speakerId;
        await bots.find((b) => b.id === speaker).emit('next');
        await wait(30);
      }
      assert.equal(host.state.phase, 'vote');

      // Round 1: everyone finds the imposter. Round 2: crew splits, imposter escapes.
      const crew = bots.filter((b) => b !== imp);
      for (const b of crew) {
        const target = round === 1 ? imp.id : crew.find((c) => c !== b).id;
        await b.emit('vote', { target });
      }
      await imp.emit('vote', { target: crew[0].id });
      await wait(100);
      const result = host.state.round.result;
      assert.equal(host.state.phase, 'results');
      assert.equal(result.caught, round === 1);
      const impAward = result.awards.find((a) => a.isImposter);
      assert.equal(impAward.points, round === 1 ? 0 : 3);
      console.log(`  -> ${result.caught ? 'caught' : 'escaped'}; awards:`,
        result.awards.map((a) => `${a.name}+${a.points}`).join(' '));
    }

    const lb = await (await fetch(`http://localhost:${PORT}/api/leaderboard`)).json();
    console.log('Leaderboard:', lb.map((p) => `${p.name}:${p.points}`).join(' '));
    assert.equal(lb.length, 5);
    const qr = await fetch(`http://localhost:${PORT}/qr/${code}`);
    assert((await qr.text()).startsWith('<svg'));
    console.log('\nALL CHECKS PASSED');
    bots.forEach((b) => b.s.close());
  } catch (e) {
    console.error('TEST FAILED:', e);
    process.exitCode = 1;
  } finally {
    srv.kill();
    fs.rmSync(DATA_DIR, { recursive: true, force: true });
  }
})();
