const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1], ZERO = [0, 0, 0];
function chainOld(P, body, chain, upto) {
  let m = IDENTITY, t = ZERO, mc = IDENTITY;
  for (let k = 0; k < upto; k++) {
    const id = chain[k], op = body.jointOps && body.jointOps[id], p = body.pivots[id] || ZERO;
    const c = [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + t[0], m[3] * p[0] + m[4] * p[1] + m[5] * p[2] + t[1], m[6] * p[0] + m[7] * p[1] + m[8] * p[2] + t[2]];
    const carried = Boolean(op), frame = carried ? m : mc, turn = op ? op.m : P.eulerMatrix(body.joints[id] || ZERO);
    const r = frame === IDENTITY ? turn : P.mul(P.mul(frame, turn), P.transpose(frame));
    const s = !op || !op.shift ? ZERO : frame === IDENTITY ? op.shift : P.mulVec(frame, op.shift);
    const rc = P.mulVec(r, c), rt = P.mulVec(r, t);
    t = [rt[0] + c[0] - rc[0] + s[0], rt[1] + c[1] - rc[1] + s[1], rt[2] + c[2] - rc[2] + s[2]];
    m = P.mul(r, m);
    if (carried) mc = P.mul(r, mc);
  }
  return { m, t, mc };
}
function carriedJoints(P, body) {
  const out = {};
  for (const id of P.JOINT_NAMES) {
    const euler = body.joints[id] || ZERO, path = P.jointPath(body, id), before = chainOld(P, body, path, path.length - 1);
    const still = !euler[0] && !euler[1] && !euler[2], spin = still ? null : P.mul(P.mul(before.mc, P.eulerMatrix(euler)), P.transpose(before.mc));
    out[id] = still ? [0, 0, 0] : P.matrixToEuler(P.mul(P.transpose(before.m), P.mul(spin, before.m)));
  }
  return out;
}
module.exports = { carriedJoints };
