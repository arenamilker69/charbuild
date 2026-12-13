'use strict';
// Shrink-wrap hexahedron fitter: place 8 points, shrink point-by-point until
// no bone vertex pokes through, then expand by padding %.
const SkeletonFitFleshFit = (() => {
  const HEX_QUADS = [[0,1,2,3],[4,7,6,5],[0,4,5,1],[3,2,6,7],[0,3,7,4],[1,5,6,2]];
  const HEX_TRIS = [];
  for (const q of HEX_QUADS) { HEX_TRIS.push([q[0],q[1],q[2]],[q[0],q[2],q[3]]); }
  const HEX_AFFECTED = Array.from({length:8}, () => []);
  for (let t=0;t<HEX_TRIS.length;t++) for (const p of HEX_TRIS[t]) { if (!HEX_AFFECTED[p].includes(t)) HEX_AFFECTED[p].push(t); }
  const HEX_SEAM = new Set([0,3,4,7]);
  function sampleVerts(verts, maxN) {
    if (verts.length <= maxN) return verts;
    const step = Math.ceil(verts.length / maxN);
    const out = [];
    for (let i = 0; i < verts.length; i += step) out.push(verts[i]);
    return out;
  }
  function centroidOf(pts) {
    const c=[0,0,0]; for (const p of pts) { c[0]+=p[0]; c[1]+=p[1]; c[2]+=p[2]; }
    const n=pts.length||1; return [c[0]/n,c[1]/n,c[2]/n];
  }
  function containsAll(pts, tris, affected, cons, idx, cand) {
    const old=pts[idx]; pts[idx]=cand;
    const c=centroidOf(pts);
    let ok=true;
    for (let k=0;k<affected.length && ok;k++) {
      const f=tris[affected[k]], a=pts[f[0]], b=pts[f[1]], d=pts[f[2]];
      const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2];
      const vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
      let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
      const len=Math.hypot(nx,ny,nz);
      if (len<1e-12){ ok=false; break; }
      nx/=len; ny/=len; nz/=len;
      let dd=nx*a[0]+ny*a[1]+nz*a[2];
      if (nx*c[0]+ny*c[1]+nz*c[2]-dd > 0){ nx=-nx; ny=-ny; nz=-nz; dd=-dd; }
      for (let i=0;i<cons.length;i++) {
        const v=cons[i];
        if (nx*v[0]+ny*v[1]+nz*v[2]-dd > 1e-5){ ok=false; break; }
      }
    }
    pts[idx]=old;
    return ok;
  }
  function shrinkPoint(pts, tris, affected, cons, idx, midline) {
    const c = centroidOf(pts);
    const p = pts[idx];
    const seam = midline && HEX_SEAM.has(idx);
    const target = seam ? [0, c[1], c[2]] : c;
    let lo=0, hi=1;
    if (!containsAll(pts,tris,affected,cons,idx,target)) {
      for (let it=0; it<22; it++) {
        const mid=(lo+hi)/2;
        const cand=[target[0]+(p[0]-target[0])*mid, target[1]+(p[1]-target[1])*mid, target[2]+(p[2]-target[2])*mid];
        if (containsAll(pts,tris,affected,cons,idx,cand)) hi=mid; else lo=mid;
      }
    } else {
      lo=0; hi=1;
      for (let it=0; it<22; it++) {
        const mid=(lo+hi)/2;
        const cand=[target[0]+(p[0]-target[0])*mid, target[1]+(p[1]-target[1])*mid, target[2]+(p[2]-target[2])*mid];
        if (containsAll(pts,tris,affected,cons,idx,cand)) hi=mid; else lo=mid;
      }
      if (hi < 0.03) hi = 0.03;
    }
    const np=[target[0]+(p[0]-target[0])*hi, target[1]+(p[1]-target[1])*hi, target[2]+(p[2]-target[2])*hi];
    if (seam) np[0] = 0;
    const moved = Math.abs(np[0]-p[0])+Math.abs(np[1]-p[1])+Math.abs(np[2]-p[2]) > 1e-5;
    pts[idx]=np;
    return moved;
  }
  function repairContainment(pts, allCons, midline) {
    for (let pass = 0; pass < 10; pass++) {
      const c = centroidOf(pts);
      let worst = 0;
      for (let vi=0; vi<allCons.length; vi++) {
        const v = allCons[vi];
        for (let t = 0; t < HEX_TRIS.length; t++) {
          const f=HEX_TRIS[t], a=pts[f[0]], b=pts[f[1]], d=pts[f[2]];
          const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2];
          const vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
          let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
          const len=Math.hypot(nx,ny,nz); if(len<1e-12) continue;
          nx/=len; ny/=len; nz/=len;
          let dd=nx*a[0]+ny*a[1]+nz*a[2];
          if (nx*c[0]+ny*c[1]+nz*c[2]-dd > 0){ nx=-nx; ny=-ny; nz=-nz; dd=-dd; }
          const dist = nx*v[0]+ny*v[1]+nz*v[2]-dd;
          if (dist > worst) worst = dist;
        }
      }
      if (worst <= 1e-5) break;
      const r = Math.max(0.001, Math.hypot(pts[0][0]-c[0], pts[0][1]-c[1], pts[0][2]-c[2]));
      const scale = 1 + (worst / r) + 0.002;
      for (let i=0;i<pts.length;i++) {
        pts[i] = [c[0]+(pts[i][0]-c[0])*scale, c[1]+(pts[i][1]-c[1])*scale, c[2]+(pts[i][2]-c[2])*scale];
        if (midline && HEX_SEAM.has(i)) pts[i][0] = 0;
      }
    }
  }
  function fitHex(boneVerts, midline, paddingPct) {
    const verts = boneVerts.length > 500 ? sampleVerts(boneVerts, 500) : boneVerts;
    const cons = midline ? verts.map(v => [Math.abs(v[0]), v[1], v[2]]) : verts;
    const allCons = midline ? boneVerts.map(v => [Math.abs(v[0]), v[1], v[2]]) : boneVerts;
    const min=[Infinity,Infinity,Infinity], max=[-Infinity,-Infinity,-Infinity];
    for (const v of cons) for (let i=0;i<3;i++){ if(v[i]<min[i])min[i]=v[i]; if(v[i]>max[i])max[i]=v[i]; }
    for (let i=0;i<3;i++) if (max[i]-min[i]<1e-4){ min[i]-=0.01; max[i]+=0.01; }
    if (midline) min[0] = 0;
    const pts = [
      [min[0],min[1],min[2]], [max[0],min[1],min[2]], [max[0],max[1],min[2]], [min[0],max[1],min[2]],
      [min[0],min[1],max[2]], [max[0],min[1],max[2]], [max[0],max[1],max[2]], [min[0],max[1],max[2]]
    ];
    for (let pass=0; pass<18; pass++) {
      let moved=false;
      for (let i=0;i<8;i++) {
        if (shrinkPoint(pts, HEX_TRIS, HEX_AFFECTED[i], cons, i, midline)) moved=true;
      }
      if (!moved) break;
    }
    repairContainment(pts, allCons, midline);
    const c = centroidOf(pts);
    const s = 1 + (Number(paddingPct)||0)/100;
    return pts.map((p,i) => {
      const out = [c[0]+(p[0]-c[0])*s, c[1]+(p[1]-c[1])*s, c[2]+(p[2]-c[2])*s];
      if (midline && HEX_SEAM.has(i)) out[0] = 0;
      return out;
    });
  }
  return { fitHex, HEX_SEAM };
})();
if (typeof module !== 'undefined') module.exports = SkeletonFitFleshFit;
