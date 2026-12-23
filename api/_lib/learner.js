// KhetFlow's own learner: a small classifier on top of what the vision models see. Plain JavaScript,
// so an admin can teach the grader a new crop on the free server, with no graphics card.

const CLASSES = ['good', 'bad'];

// rows: list of number arrays. labels: 'good' or 'bad'. Returns weights for raw inputs, one block per class.
export function fit(rows, labels, { epochs = 25, seed = 3 } = {}) {
  const [n, W, C] = [rows.length, rows[0].length, CLASSES.length];
  const mean = new Float32Array(W);
  const sd = new Float32Array(W);
  for (const r of rows) for (let j = 0; j < W; j++) mean[j] += r[j] / n;
  for (const r of rows) for (let j = 0; j < W; j++) sd[j] += (r[j] - mean[j]) ** 2 / n;
  for (let j = 0; j < W; j++) sd[j] = Math.sqrt(sd[j]) + 1e-3;
  const X = new Float32Array(n * W);
  rows.forEach((r, i) => { for (let j = 0; j < W; j++) X[i * W + j] = (r[j] - mean[j]) / sd[j]; });
  const truth = labels.map((l) => CLASSES.indexOf(l));
  // Good and bad count the same, even when there are more photos of one.
  const weight = CLASSES.map((_, c) => n / (C * Math.max(1, truth.filter((t) => t === c).length)));
  const P = C * (W + 1);
  const [w, m1, m2, g] = Array.from({ length: 4 }, () => new Float32Array(P));
  const p = new Float64Array(C);
  const order = rows.map((_, i) => i);
  let s = seed;
  let step = 0;
  const random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let e = 0; e < epochs; e++) {
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const rate = 0.001 * (1 + Math.cos((Math.PI * e) / epochs));
    for (let b = 0; b < n; b += 64) {
      g.fill(0);
      const end = Math.min(n, b + 64);
      for (let q = b; q < end; q++) {
        const i = order[q];
        const o = i * W;
        let top = -Infinity;
        for (let c = 0; c < C; c++) { const k = c * (W + 1); let z = w[k + W]; for (let j = 0; j < W; j++) z += w[k + j] * X[o + j]; p[c] = z; top = Math.max(top, z); }
        let sum = 0;
        for (let c = 0; c < C; c++) { p[c] = Math.exp(p[c] - top); sum += p[c]; }
        for (let c = 0; c < C; c++) {
          const k = c * (W + 1);
          const d = ((p[c] / sum - (c === truth[i] ? 0.97 : 0.03)) * weight[truth[i]]) / (end - b);
          for (let j = 0; j < W; j++) g[k + j] += d * X[o + j];
          g[k + W] += d;
        }
      }
      step += 1;
      const [a1, a2] = [1 - 0.9 ** step, 1 - 0.999 ** step];
      for (let k = 0; k < P; k++) {
        m1[k] = 0.9 * m1[k] + 0.1 * g[k];
        m2[k] = 0.999 * m2[k] + 0.001 * g[k] * g[k];
        w[k] -= rate * (m1[k] / a1 / (Math.sqrt(m2[k] / a2) + 1e-8) + (k % (W + 1) === W ? 0 : 0.1 * w[k]));
      }
    }
  }
  const out = new Float32Array(P);
  for (let c = 0; c < C; c++) {
    const k = c * (W + 1);
    let bias = w[k + W];
    for (let j = 0; j < W; j++) { out[k + j] = w[k + j] / sd[j]; bias -= out[k + j] * mean[j]; }
    out[k + W] = bias;
  }
  return out;
}

// Chance that a piece is bad, 0 to 1.
export function chanceBad(w, x) {
  const W = x.length;
  const z = CLASSES.map((_, c) => { const k = c * (W + 1); let v = w[k + W]; for (let j = 0; j < W; j++) v += w[k + j] * x[j]; return v; });
  return 1 / (1 + Math.exp(z[0] - z[1]));
}

// Photos of the same piece look almost the same. They are put in one group, so the grader is never
// tested on a piece that it has already seen. Without this, accuracy looks far better than it is.
export function groupLookalikes(rows, alike = 0.9) {
  const W = rows[0].length;
  const mean = new Float32Array(W);
  for (const r of rows) for (let j = 0; j < W; j++) mean[j] += r[j] / rows.length;
  const unit = rows.map((r) => { const v = new Float32Array(W); let n = 0; for (let j = 0; j < W; j++) { v[j] = r[j] - mean[j]; n += v[j] * v[j]; } n = Math.sqrt(n) || 1; for (let j = 0; j < W; j++) v[j] /= n; return v; });
  const parent = rows.map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) i = parent[i]; return i; };
  for (let i = 0; i < rows.length; i++) for (let k = i + 1; k < rows.length; k++) {
    let d = 0;
    for (let j = 0; j < W; j++) d += unit[i][j] * unit[k][j];
    if (d > alike) parent[find(i)] = find(k);
  }
  return rows.map((_, i) => find(i));
}

// Exam on photos that were kept away while learning. Returns the chance of "bad" for every photo.
export function exam(rows, labels, groups, learn, folds = 5) {
  const size = new Map();
  groups.forEach((g) => size.set(g, (size.get(g) || 0) + 1));
  const load = Array(folds).fill(0);
  const foldOf = new Map();
  [...size].sort((a, b) => b[1] - a[1] || a[0] - b[0]).forEach(([g, n]) => { const f = load.indexOf(Math.min(...load)); load[f] += n; foldOf.set(g, f); });
  const out = Array(rows.length).fill(null);
  for (let f = 0; f < folds; f++) {
    const train = rows.map((_, i) => i).filter((i) => foldOf.get(groups[i]) !== f);
    if (new Set(train.map((i) => labels[i])).size < 2) continue;
    const judge = learn(train.map((i) => rows[i]), train.map((i) => labels[i]));
    rows.forEach((r, i) => { if (foldOf.get(groups[i]) === f) out[i] = judge(r); });
  }
  return out;
}
