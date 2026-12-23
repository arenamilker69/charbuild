'use strict';

const SkeletonFitFleshShade = (() => {
  const CREASE = 0.5;
  const edgeKey = (a, b) => (a < b ? `${a}:${b}` : `${b}:${a}`);
  function oriented(tris, positions) {
    const out = tris.map(tri => tri.slice()), byEdge = new Map(), seen = new Uint8Array(out.length);
    out.forEach((tri, index) => {
      for (let k = 0; k < 3; k++) {
        const key = edgeKey(tri[k], tri[(k + 1) % 3]);
        if (!byEdge.has(key)) byEdge.set(key, []);
        byEdge.get(key).push(index);
      }
    });
    const spread = (index, a, b) => {
      const p = positions.get(a), q = positions.get(b), r = positions.get(out[index].find(id => id !== a && id !== b));
      if (!p || !q || !r) return null;
      const e = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], w = [r[0] - p[0], r[1] - p[1], r[2] - p[2]], t = (e[0] * w[0] + e[1] * w[1] + e[2] * w[2]) / (e[0] * e[0] + e[1] * e[1] + e[2] * e[2] || 1);
      const u = [w[0] - e[0] * t, w[1] - e[1] * t, w[2] - e[2] * t], length = Math.hypot(u[0], u[1], u[2]) || 1;
      return u.map(x => x / length);
    };
    const mate = (index, a, b, pair) => {
      if (pair.length === 2) return pair[0] === index ? pair[1] : pair[0];
      const own = positions && spread(index, a, b);
      let best = -1, least = Infinity;
      for (const other of pair) {
        if (other === index) continue;
        const u = own && spread(other, a, b), turn = u ? own[0] * u[0] + own[1] * u[1] + own[2] * u[2] : Infinity;
        if (turn < least) { least = turn; best = other; }
      }
      return least === Infinity ? -1 : best;
    };
    for (let start = 0; start < out.length; start++) {
      if (seen[start]) continue;
      seen[start] = 1;
      const stack = [start];
      while (stack.length) {
        const index = stack.pop(), tri = out[index];
        for (let k = 0; k < 3; k++) {
          const a = tri[k], b = tri[(k + 1) % 3], pair = byEdge.get(edgeKey(a, b));
          if (pair.length < 2) continue;
          const next = mate(index, a, b, pair);
          if (next < 0 || seen[next] || mate(next, a, b, pair) !== index) continue;
          const other = out[next];
          if (other[(other.indexOf(a) + 1) % 3] === b) other.reverse();
          seen[next] = 1;
          stack.push(next);
        }
      }
    }
    return out;
  }
  function corners(tris, positions, twin) {
    const weighted = [], unit = [], mirror = [], around = new Map();
    const normal = (tri, at, sign) => {
      const [a, b, c] = tri.map(id => at.get(id));
      if (!a || !b || !c) return null;
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      return [(u[1] * v[2] - u[2] * v[1]) * sign, (u[2] * v[0] - u[0] * v[2]) * sign, (u[0] * v[1] - u[1] * v[0]) * sign];
    };
    const scaled = n => { const length = Math.hypot(n[0], n[1], n[2]) || 1; return n.map(x => x / length); };
    tris.forEach((tri, index) => {
      const n = normal(tri, positions, 1);
      weighted.push(n);
      unit.push(n && scaled(n));
      mirror.push(twin ? normal(tri, twin, -1) : null);
      if (!n) return;
      for (const id of tri) {
        if (!around.has(id)) around.set(id, []);
        around.get(id).push(index);
      }
    });
    const seam = id => {
      const p = positions.get(id), q = twin && twin.get(id);
      return Boolean(q) && Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < 1e-6;
    };
    return tris.map((tri, index) => {
      const own = unit[index];
      if (!own) return null;
      return tri.map(id => {
        const sum = [0, 0, 0], both = seam(id);
        const add = n => {
          if (!n) return;
          const length = Math.hypot(n[0], n[1], n[2]) || 1;
          if ((n[0] * own[0] + n[1] * own[1] + n[2] * own[2]) / length < CREASE) return;
          for (let k = 0; k < 3; k++) sum[k] += n[k];
        };
        for (const other of around.get(id)) { add(weighted[other]); if (both) add(mirror[other]); }
        const length = Math.hypot(sum[0], sum[1], sum[2]);
        return length ? sum.map(x => x / length) : own;
      });
    });
  }
  return { oriented, corners };
})();

if (typeof module !== 'undefined') module.exports = SkeletonFitFleshShade;
