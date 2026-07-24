// All money is integer cents. Balances: positive = is owed, negative = owes.

export function computeBalances(expenses) {
  const bal = {};
  const add = (name, v) => { bal[name] = (bal[name] ?? 0) + v; };
  for (const { payer, amountCents, participants } of expenses) {
    add(payer, amountCents);
    const share = Math.floor(amountCents / participants.length);
    let remainder = amountCents - share * participants.length;
    // ponytail: leftover cents go to participants in sorted-name order — deterministic, off by ≤1 cent
    for (const p of [...participants].sort()) {
      add(p, -(share + (remainder-- > 0 ? 1 : 0)));
    }
  }
  return bal;
}

export function settle(balances) {
  // Greedy min-cash-flow: biggest debtor pays biggest creditor. ≤ n-1 transfers.
  const creditors = [];
  const debtors = [];
  for (const [name, v] of Object.entries(balances)) {
    if (v > 0) creditors.push({ name, v });
    else if (v < 0) debtors.push({ name, v: -v });
  }
  const byAmountDesc = (a, b) => b.v - a.v || a.name.localeCompare(b.name);
  const transfers = [];
  while (creditors.length && debtors.length) {
    creditors.sort(byAmountDesc); // ponytail: re-sort per loop, O(n² log n); heaps if groups get huge
    debtors.sort(byAmountDesc);
    const c = creditors[0];
    const d = debtors[0];
    const pay = Math.min(c.v, d.v);
    transfers.push({ from: d.name, to: c.name, amountCents: pay });
    c.v -= pay;
    d.v -= pay;
    if (c.v === 0) creditors.shift();
    if (d.v === 0) debtors.shift();
  }
  return transfers;
}

export function parseAmount(s) {
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(s).trim());
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number((m[2] ?? '0').padEnd(2, '0'));
  return cents > 0 ? cents : null;
}

export function formatCents(c) {
  return (c / 100).toFixed(2);
}

export function formatBytes(bytes) {
  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
}

const toBase64url = bytes => {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
};

const fromBase64url = encoded => {
  const binary = atob(encoded.replaceAll('-', '+').replaceAll('_', '/'));
  return Uint8Array.from(binary, c => c.charCodeAt(0));
};

const pipe = (bytes, stream) =>
  new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer();

export async function encodeState(state) {
  const bytes = new TextEncoder().encode(JSON.stringify(state));
  try {
    const deflated = await pipe(bytes, new CompressionStream('deflate-raw'));
    return toBase64url(new Uint8Array(deflated));
  } catch {
    // ponytail: pre-16.4 Safari / old WebViews lack CompressionStream — ship the legacy uncompressed format
    return toBase64url(bytes);
  }
}

export async function decodeState(encoded) {
  let json;
  try {
    const bytes = fromBase64url(encoded);
    try {
      json = new TextDecoder().decode(await pipe(bytes, new DecompressionStream('deflate-raw')));
    } catch {
      // legacy links: plain JSON, no compression
      json = new TextDecoder().decode(bytes);
    }
    const state = JSON.parse(json);
    const names = state?.members;
    const valid = Array.isArray(names) && names.every(n => typeof n === 'string') &&
      new Set(names).size === names.length && Array.isArray(state.expenses) &&
      state.expenses.every(e => e && names.includes(e.payer) && Number.isSafeInteger(e.amountCents) &&
        e.amountCents > 0 && Array.isArray(e.participants) && e.participants.length > 0 &&
        e.participants.every(p => names.includes(p)) && typeof e.note === 'string');
    return valid ? state : null;
  } catch {
    return null;
  }
}
