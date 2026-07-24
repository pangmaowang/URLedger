import test from 'node:test';
import assert from 'node:assert/strict';
import { computeBalances, settle, parseAmount, formatCents, encodeState, decodeState, formatBytes } from './splitter.js';

// ---- computeBalances ----

test('single expense split between two people', () => {
  const bal = computeBalances([
    { payer: 'A', amountCents: 1000, participants: ['A', 'B'] },
  ]);
  assert.deepEqual(bal, { A: 500, B: -500 });
});

test('payer not in participants still gets full credit', () => {
  const bal = computeBalances([
    { payer: 'A', amountCents: 900, participants: ['B', 'C'] },
  ]);
  assert.deepEqual(bal, { A: 900, B: -450, C: -450 });
});

test('indivisible cents distributed deterministically, total conserved', () => {
  const bal = computeBalances([
    { payer: 'A', amountCents: 100, participants: ['A', 'B', 'C'] },
  ]);
  // shares must sum to 100 exactly, each within 1 cent of the others
  const shares = [-(bal.B), -(bal.C), 100 - bal.A];
  assert.equal(shares.reduce((a, b) => a + b), 100);
  for (const s of shares) assert.ok(s === 33 || s === 34);
  // deterministic: same input, same output
  assert.deepEqual(bal, computeBalances([
    { payer: 'A', amountCents: 100, participants: ['A', 'B', 'C'] },
  ]));
});

test('multiple expenses accumulate; balances always sum to zero', () => {
  const bal = computeBalances([
    { payer: 'A', amountCents: 3000, participants: ['A', 'B', 'C'] },
    { payer: 'B', amountCents: 1500, participants: ['A', 'B'] },
    { payer: 'C', amountCents: 701, participants: ['A', 'B', 'C'] },
  ]);
  assert.equal(Object.values(bal).reduce((a, b) => a + b), 0);
});

// ---- settle ----

test('everyone even -> no transfers', () => {
  assert.deepEqual(settle({ A: 0, B: 0 }), []);
});

test('two people -> one transfer', () => {
  assert.deepEqual(settle({ A: 500, B: -500 }), [
    { from: 'B', to: 'A', amountCents: 500 },
  ]);
});

test('transfers fully clear all balances', () => {
  const bal = { A: 700, B: -300, C: -400, D: 250, E: -250 };
  const transfers = settle(bal);
  const after = { ...bal };
  for (const t of transfers) {
    after[t.from] += t.amountCents;
    after[t.to] -= t.amountCents;
    assert.ok(t.amountCents > 0);
  }
  for (const v of Object.values(after)) assert.equal(v, 0);
});

test('n people need at most n-1 transfers', () => {
  const bal = { A: 100, B: 200, C: -50, D: -150, E: -100 };
  assert.ok(settle(bal).length <= 4);
});

test('circular debts cancel out end to end', () => {
  // A pays for B, B pays for C, C pays for A — all same amount
  const bal = computeBalances([
    { payer: 'A', amountCents: 1000, participants: ['B'] },
    { payer: 'B', amountCents: 1000, participants: ['C'] },
    { payer: 'C', amountCents: 1000, participants: ['A'] },
  ]);
  assert.deepEqual(settle(bal), []);
});

test('12-person trip: conservation, full clearing, at most n-1 transfers', () => {
  const people = ['Ann', 'Ben', 'Cid', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jon', 'Kim', 'Lou'];
  const expenses = [
    { payer: 'Ann', amountCents: 84000, participants: people },
    { payer: 'Ben', amountCents: 23150, participants: people },
    { payer: 'Cid', amountCents: 6600, participants: ['Cid', 'Dee', 'Eli'] },
    { payer: 'Dee', amountCents: 12345, participants: ['Ann', 'Dee', 'Fay', 'Gus'] },
    { payer: 'Eli', amountCents: 999, participants: ['Ben'] },
    { payer: 'Fay', amountCents: 45001, participants: people.slice(0, 7) },
    { payer: 'Gus', amountCents: 3300, participants: ['Gus', 'Hal'] },
    { payer: 'Hal', amountCents: 27500, participants: people.slice(3) },
    { payer: 'Ivy', amountCents: 18000, participants: ['Ivy', 'Jon', 'Kim', 'Lou'] },
    { payer: 'Jon', amountCents: 7777, participants: ['Ann', 'Cid', 'Eli', 'Gus', 'Ivy', 'Kim'] },
    { payer: 'Kim', amountCents: 66666, participants: people },
    { payer: 'Lou', amountCents: 1500, participants: ['Lou', 'Ann'] },
    { payer: 'Ann', amountCents: 32000, participants: people.slice(6) },
    { payer: 'Ben', amountCents: 5250, participants: ['Ben', 'Fay', 'Hal', 'Jon'] },
    { payer: 'Cid', amountCents: 9099, participants: people },
  ];
  const bal = computeBalances(expenses);
  assert.equal(Object.values(bal).reduce((a, b) => a + b), 0);
  const transfers = settle(bal);
  assert.ok(transfers.length <= people.length - 1, `${transfers.length} transfers for 12 people`);
  const after = { ...bal };
  for (const t of transfers) {
    assert.ok(t.amountCents > 0);
    after[t.from] += t.amountCents;
    after[t.to] -= t.amountCents;
  }
  for (const v of Object.values(after)) assert.equal(v, 0);
});

// ---- parseAmount / formatCents ----

test('parseAmount handles yuan with decimals', () => {
  assert.equal(parseAmount('12.5'), 1250);
  assert.equal(parseAmount('12.50'), 1250);
  assert.equal(parseAmount('0.01'), 1);
  assert.equal(parseAmount('100'), 10000);
});

test('parseAmount rejects garbage', () => {
  for (const bad of ['', 'abc', '-5', '1.234', '1.2.3']) {
    assert.equal(parseAmount(bad), null, `should reject ${JSON.stringify(bad)}`);
  }
});

test('formatCents renders two decimals', () => {
  assert.equal(formatCents(1250), '12.50');
  assert.equal(formatCents(1), '0.01');
  assert.equal(formatCents(0), '0.00');
});

// ---- URL state ----

test('URL state round-trips a complete ledger, including Unicode', async () => {
  const state = {
    members: ['小王', 'Zoë'],
    expenses: [{ payer: '小王', amountCents: 12850, participants: ['小王', 'Zoë'], note: '晚餐 🍜' }],
  };
  assert.deepEqual(await decodeState(await encodeState(state)), state);
});

test('URL state uses hash-safe base64', async () => {
  assert.match(await encodeState({ members: [], expenses: [] }), /^[A-Za-z0-9_-]+$/);
});

test('malformed or invalid URL state is rejected', async () => {
  assert.equal(await decodeState('not-base64!'), null);
  assert.equal(await decodeState(await encodeState({ members: ['A'], expenses: [{ payer: 'A' }] })), null);
});

test('legacy uncompressed links still decode', async () => {
  const state = { members: ['Alice'], expenses: [] };
  // the old format: plain JSON → base64url, no compression
  const legacy = Buffer.from(JSON.stringify(state), 'utf8').toString('base64url');
  assert.deepEqual(await decodeState(legacy), state);
});

test('compression shrinks a realistic trip ledger by at least half', async () => {
  const members = ['Alice', 'Bob', 'Carol', 'Dave', 'Eve', 'Frank', 'Grace', 'Heidi'];
  const expenses = Array.from({ length: 30 }, (_, i) => ({
    payer: members[i % members.length],
    amountCents: 1000 + i * 137,
    participants: members,
    note: `Dinner at restaurant number ${i}`,
  }));
  const state = { members, expenses };
  const compressed = await encodeState(state);
  const legacy = Buffer.from(JSON.stringify(state), 'utf8').toString('base64url');
  assert.ok(compressed.length < legacy.length * 0.5,
    `compressed ${compressed.length} vs legacy ${legacy.length}`);
  assert.deepEqual(await decodeState(compressed), state);
});

test('payload size stays readable as the URL grows', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
});
