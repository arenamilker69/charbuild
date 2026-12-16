'use strict';

const SkeletonFitFleshShade = (() => {
  const CREASE = 0.5;
  const edgeKey = (a, b) => (a < b ? `${a}:${b}` : `${b}:${a}`);
  function oriented(tris) {
    const out = tris.map(tri => tri.slice()), byEdge = new Map(), seen = new Uint8Array(out.length);
    out.forEach((tri, index) => {
      for (let k = 0; k < 3; k++) {
        const key = edgeKey(tri[k], tri[(k + 1) % 3]);
        if (!byEdge.has(key)) byEdge.set(key, []);
        byEdge.get(key).push(index);
      }
    });
    for (let start = 0; start < out.length; start++) {
      if (seen[start]) continue;
      seen[start] = 1;
      const stack = [start];
      while (stack.length) {
        const tri = out[stack.pop()];
        for (let k = 0; k < 3; k++) {
          const a = tri[k], b = tri[(k + 1) % 3], pair = byEdge.get(edgeKey(a, b));
          if (pair.length !== 2) continue;
          for (const index of pair) {
            if (seen[index]) continue;
            const other = out[index];
            if (other[(other.indexOf(a) + 1) % 3] === b) other.reverse();
            seen[index] = 1;
            stack.push(index);
          }
        }
      }
    }
    return out;
  }
  function corners(tris, positions) {
    const weighted = [], unit = [], around = new Map();
    tris.forEach((tri, index) => {
      const [a, b, c] = tri.map(id => positions.get(id));
      if (!a || !b || !c) { weighted.push(null); unit.push(null); return; }
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const length = Math.hypot(n[0], n[1], n[2]) || 1;
      weighted.push(n);
      unit.push(n.map(x => x / length));
      for (const id of tri) {
        if (!around.has(id)) around.set(id, []);
        around.get(id).push(index);
      }
    });
    return tris.map((tri, index) => {
      const own = unit[index];
      if (!own) return null;
      return tri.map(id => {
        const sum = [0, 0, 0];
        for (const other of around.get(id)) {
          const n = unit[other];
          if (n[0] * own[0] + n[1] * own[1] + n[2] * own[2] < CREASE) continue;
          for (let k = 0; k < 3; k++) sum[k] += weighted[other][k];
        }
        const length = Math.hypot(sum[0], sum[1], sum[2]);
        return length ? sum.map(x => x / length) : own;
      });
    });
  }
  return { oriented, corners };
})();

if (typeof module !== 'undefined') module.exports = SkeletonFitFleshShade;
