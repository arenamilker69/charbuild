'use strict';
const SkeletonFitFleshFit = (() => {
  const G = (typeof module !== 'undefined' && module.exports)
    ? require('./skeleton_fit_flesh_fit_geom.js')
    : (globalThis.SkeletonFitFleshGeom || {});
  const { HEX_QUADS, HEX_TRIS, HEX_AFFECTED, HEX_SEAM, normalizePointCount, sampleVerts, centroidOf, hexVolume, isDegenerate, containsAll, buildHullTopo, makeTopo, topoFor, maxViolation, uniformExpand, uniformShrinkToFit, cornerInward, pcaAxes, obbStart, buildSeedPoints } = G;

  function shrinkPoint(pts, affected, cons, idx, midline, passes, minVol, topo) {
    const seam = midline && (topo ? topo.seam.has(idx) : HEX_SEAM.has(idx));
    const tris = topo ? topo.tris : HEX_TRIS;
    const startPt = pts[idx].slice();
    let bestPt = startPt.slice();
    let bestVol = hexVolume(pts, tris);
    for (let pass = 0; pass < passes; pass++) {
      const c = centroidOf(pts); const p = pts[idx];
      const toC = [c[0]-p[0], c[1]-p[1], c[2]-p[2]];
      const step = Math.hypot(toC[0],toC[1],toC[2]) || 0.01;
      const dirs = [];
      dirs.push(toC);
      dirs.push(cornerInward(pts, idx, topo ? topo.tris : null, topo ? topo.affected[idx] : null));
      const adj = new Set();
      if (topo && topo.adjacency) { for (const j of topo.adjacency[idx]) adj.add(j); }
      else { for (const q of HEX_QUADS) { const pos = q.indexOf(idx); if (pos === -1) continue; adj.add(q[(pos+1)%4]); adj.add(q[(pos+3)%4]); } }
      for (const j of adj) dirs.push([pts[j][0]-p[0], pts[j][1]-p[1], pts[j][2]-p[2]]);
      for (let j=0;j<pts.length;j++) if (j!==idx && !adj.has(j)) dirs.push([pts[j][0]-p[0], pts[j][1]-p[1], pts[j][2]-p[2]]);
      for (let ax=0; ax<3; ax++) { if (seam && ax === 0) continue; const d1=[0,0,0]; d1[ax]=step; dirs.push(d1); const d2=[0,0,0]; d2[ax]=-step; dirs.push(d2); }
      let moved = false;
      for (const dir of dirs) {
        let d = dir.slice(); if (seam) d[0] = 0;
        const dl = Math.hypot(d[0],d[1],d[2]); if (dl < 1e-9) continue;
        d = [d[0]/dl*step, d[1]/dl*step, d[2]/dl*step];
        const test = [p[0]+d[0]*0.01, p[1]+d[1]*0.01, p[2]+d[2]*0.01]; if (seam) test[0]=0; else if (midline && test[0] < 0) test[0]=0;
        if (!containsAll(pts,affected,cons,idx,test,tris)) continue;
        let lo2=0, hi2=4;
        for (let it=0; it<12; it++) { const mid=(lo2+hi2)/2; const cand=[p[0]+d[0]*mid, p[1]+d[1]*mid, p[2]+d[2]*mid]; if (seam) cand[0]=0; else if (midline && cand[0] < 0) cand[0]=0; if (containsAll(pts,affected,cons,idx,cand,tris)) lo2=mid; else hi2=mid; }
        const cand=[p[0]+d[0]*lo2, p[1]+d[1]*lo2, p[2]+d[2]*lo2]; if (seam) cand[0]=0; else if (midline && cand[0] < 0) cand[0]=0;
        pts[idx]=cand; const vol = hexVolume(pts, tris); const deg = isDegenerate(pts, minVol, tris); pts[idx]=p;
        if (!deg && vol < bestVol - 1e-12) { bestVol = vol; bestPt = cand; moved = true; }
      }
      pts[idx] = bestPt; if (!moved) break;
    }
    pts[idx] = bestPt;
    return Math.abs(bestPt[0]-startPt[0])+Math.abs(bestPt[1]-startPt[1])+Math.abs(bestPt[2]-startPt[2]) > 1e-6;
  }

  function repairContainment(pts, allCons, midline, locked, topo) {
    let T = topo || topoFor(pts, midline); let seam = T.seam; const margin = 1e-5;
    for (let pass = 0; pass < 40; pass++) {
      const c = centroidOf(pts); let anyBad = false;
      for (let t = 0; t < T.tris.length; t++) {
        const f=T.tris[t], a=pts[f[0]], b=pts[f[1]], d=pts[f[2]];
        const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2]; const vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
        let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx; const len=Math.hypot(nx,ny,nz); if(len<1e-12) continue;
        nx/=len; ny/=len; nz/=len; let dd=nx*a[0]+ny*a[1]+nz*a[2];
        if (nx*c[0]+ny*c[1]+nz*c[2]-dd > 0){ nx=-nx; ny=-ny; nz=-nz; dd=-dd; }
        let worst = margin; for (let vi=0; vi<allCons.length; vi++) { const v=allCons[vi]; const dist = nx*v[0]+ny*v[1]+nz*v[2]-dd; if (dist > worst) worst = dist; }
        if (worst <= margin) continue;
        anyBad = true; const push = worst - margin + 0.001;
        const movable = f.filter(pi => !locked || !locked.has(pi)); const targets = movable.length ? movable : f;
        let bestPi = -1, bestVol = Infinity, bestPt = null;
        const clampX = (pi, arr) => { if (midline && seam.has(pi)) arr[0]=0; else if (midline && arr[0] < 0) arr[0]=0; return arr; };
        for (const pi of targets) { const old = pts[pi].slice(); const cand = clampX(pi, [old[0]+nx*push, old[1]+ny*push, old[2]+nz*push]); pts[pi] = cand; const vol = hexVolume(pts,T.tris); const bad = isDegenerate(pts,undefined,T.tris); pts[pi] = old; if (!bad && vol < bestVol) { bestVol=vol; bestPi=pi; bestPt=cand; } }
        const oldAll = targets.map(pi => pts[pi].slice());
        for (let k=0;k<targets.length;k++) { const pi=targets[k], o=oldAll[k]; pts[pi] = clampX(pi, [o[0]+nx*push, o[1]+ny*push, o[2]+nz*push]); }
        const volAll = hexVolume(pts,T.tris); const allBad = isDegenerate(pts,undefined,T.tris);
        for (let k=0;k<targets.length;k++) pts[targets[k]] = oldAll[k];
        if (!allBad && volAll < bestVol) { for (let k=0;k<targets.length;k++) { const pi=targets[k], o=oldAll[k]; pts[pi] = clampX(pi, [o[0]+nx*push, o[1]+ny*push, o[2]+nz*push]); } }
        else if (bestPi >= 0) { pts[bestPi] = bestPt; }
        else { for (const pi of targets) { const old = pts[pi].slice(); const cand = clampX(pi, [old[0]+nx*push, old[1]+ny*push, old[2]+nz*push]); pts[pi] = cand; if (!isDegenerate(pts,undefined,T.tris)) { break; } pts[pi] = old; } }
      }
      if (!anyBad) { if (!isDegenerate(pts,undefined,T.tris)) return; }
      T = topoFor(pts, midline); seam = T.seam;
    }
    T = topoFor(pts, midline); seam = T.seam;
    if (maxViolation(pts, allCons, T.tris) > 1e-5 || isDegenerate(pts,undefined,T.tris)) {
      let hi = 1;
      for (let g=0; g<30; g++) {
        const cand = uniformExpand(pts, hi, midline, T); const T2 = topoFor(cand, midline);
        if (!isDegenerate(cand,undefined,T2.tris) && maxViolation(cand, allCons, T2.tris) <= 1e-5) {
          let lo2=1, hi2=hi; for (let it=0; it<24; it++) { const mv=(lo2+hi2)/2; const c2=uniformExpand(pts,mv,midline,T); const TT=topoFor(c2,midline); if (!isDegenerate(c2,undefined,TT.tris) && maxViolation(c2,allCons,TT.tris)<=1e-5) hi2=mv; else lo2=mv; }
          const best = uniformExpand(pts, hi2, midline, T); for(let i=0;i<pts.length;i++) pts[i]=best[i]; return;
        }
        hi *= 1.4; if (hi > 200) break;
      }
    }
  }

  function tryJointMove(pts, indices, cons, midline, dir, maxStep, minVol, topo) {
    let T = topo || topoFor(pts, midline); const before = indices.map(i => pts[i].slice());
    const baseVol = hexVolume(pts, T.tris); let d = dir.slice(); const dl = Math.hypot(d[0],d[1],d[2]); if (dl < 1e-12) return false;
    d = [d[0]/dl*maxStep, d[1]/dl*maxStep, d[2]/dl*maxStep];
    const perPt = indices.map(i => { const dd=d.slice(); if (midline && T.seam.has(i)) { dd[0] = -pts[i][0]; } return dd; });
    const clampPt = (i,p) => { if (midline && T.seam.has(i)) p[0]=0; else if (midline && p[0] < 0) p[0]=0; return p; };
    const testOk = () => { const TT = topoFor(pts, midline); const c = centroidOf(pts); for (let t=0;t<TT.tris.length;t++) { const f=TT.tris[t], a=pts[f[0]], b=pts[f[1]], dv=pts[f[2]]; const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2], vx=dv[0]-a[0],vy=dv[1]-a[1],vz=dv[2]-a[2]; let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx; const len=Math.hypot(nx,ny,nz); if (len<1e-12) return false; nx/=len; ny/=len; nz/=len; let pd=nx*a[0]+ny*a[1]+nz*a[2]; if (nx*c[0]+ny*c[1]+nz*c[2]-pd > 0){ nx=-nx; ny=-ny; nz=-nz; pd=-pd; } for (let i=0;i<cons.length;i++) { const v=cons[i]; if (nx*v[0]+ny*v[1]+nz*v[2]-pd > 1e-5) return false; } } return true; };
    for (let k=0;k<indices.length;k++) pts[indices[k]] = clampPt(indices[k], [before[k][0]+perPt[k][0]*0.002, before[k][1]+perPt[k][1]*0.002, before[k][2]+perPt[k][2]*0.002]);
    if (!testOk()) { for (let k=0;k<indices.length;k++) pts[indices[k]]=before[k]; return false; }
    let lo=0, hi=1; for (let g=0; g<5; g++) { for (let k=0;k<indices.length;k++) pts[indices[k]]=clampPt(indices[k],[before[k][0]+perPt[k][0]*hi*2, before[k][1]+perPt[k][1]*hi*2, before[k][2]+perPt[k][2]*hi*2]); if (testOk()) hi*=2; else break; }
    for (let it=0; it<14; it++) { const mid=(lo+hi)/2; for (let k=0;k<indices.length;k++) pts[indices[k]]=clampPt(indices[k],[before[k][0]+perPt[k][0]*mid, before[k][1]+perPt[k][1]*mid, before[k][2]+perPt[k][2]*mid]); if (testOk()) lo=mid; else hi=mid; }
    for (let k=0;k<indices.length;k++) pts[indices[k]] = clampPt(indices[k], [before[k][0]+perPt[k][0]*lo, before[k][1]+perPt[k][1]*lo, before[k][2]+perPt[k][2]*lo]);
    const T2 = topoFor(pts, midline); if (!isDegenerate(pts, minVol, T2.tris) && hexVolume(pts, T2.tris) < baseVol - 1e-12) return true;
    for (let k=0;k<indices.length;k++) pts[indices[k]]=before[k]; return false;
  }
  function jointPass(pts, cons, midline, minVol) {
    let moved = false; const T = topoFor(pts, midline); const c = centroidOf(pts);
    for (const face of T.faces) {
      if (!face || face.length < 3) continue;
      const fc=[0,0,0]; for (const i of face){ fc[0]+=pts[i][0]; fc[1]+=pts[i][1]; fc[2]+=pts[i][2]; } fc[0]/=face.length; fc[1]/=face.length; fc[2]/=face.length;
      const a=pts[face[0]], b=pts[face[1]], dv=pts[face[2]]; const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2], vx=dv[0]-a[0],vy=dv[1]-a[1],vz=dv[2]-a[2];
      let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx; const len=Math.hypot(nx,ny,nz)||1; nx/=len; ny/=len; nz/=len;
      let pd=nx*a[0]+ny*a[1]+nz*a[2]; if (nx*c[0]+ny*c[1]+nz*c[2]-pd > 0){ nx=-nx; ny=-ny; nz=-nz; }
      const toC=[c[0]-fc[0], c[1]-fc[1], c[2]-fc[2]]; const step=Math.max(Math.hypot(toC[0],toC[1],toC[2]), 0.01);
      if (tryJointMove(pts, face, cons, midline, [-nx,-ny,-nz], step*2, minVol, T)) moved=true;
      if (tryJointMove(pts, face, cons, midline, toC, step*2, minVol, T)) moved=true;
    }
    for (const e of T.edges) { const em=[(pts[e[0]][0]+pts[e[1]][0])/2,(pts[e[0]][1]+pts[e[1]][1])/2,(pts[e[0]][2]+pts[e[1]][2])/2]; const toC=[c[0]-em[0],c[1]-em[1],c[2]-em[2]]; if (tryJointMove(pts, e, cons, midline, toC, Math.max(Math.hypot(toC[0],toC[1],toC[2]),0.01)*2, minVol, T)) moved=true; }
    return moved;
  }

  function buildCtx(boneVerts, midline, pointCount) {
    pointCount = normalizePointCount(pointCount);
    const allCons = midline ? boneVerts.map(v => [Math.abs(v[0]), v[1], v[2]]) : boneVerts;
    const baseCons = allCons.length > 900 ? sampleVerts(allCons, 900) : allCons.slice();
    for (let ax=0; ax<3; ax++) { let lo=0, hi=0; for (let i=1;i<allCons.length;i++){ if(allCons[i][ax]<allCons[lo][ax]) lo=i; if(allCons[i][ax]>allCons[hi][ax]) hi=i; } baseCons.push(allCons[lo], allCons[hi]); }
    const min=[Infinity,Infinity,Infinity], max=[-Infinity,-Infinity,-Infinity];
    for (const v of allCons) for (let i=0;i<3;i++){ if(v[i]<min[i])min[i]=v[i]; if(v[i]>max[i])max[i]=v[i]; }
    for (let i=0;i<3;i++) if (max[i]-min[i]<1e-4){ min[i]-=0.01; max[i]+=0.01; }
    if (midline) min[0] = 0;
    const aabbVol = Math.max(1e-12, (max[0]-min[0])*(max[1]-min[1])*(max[2]-min[2]));
    const minVol = aabbVol * (pointCount === 8 ? 0.10 : 0.01);
    const cMid = [(min[0]+max[0])/2,(min[1]+max[1])/2,(min[2]+max[2])/2];
    const axes = pcaAxes(allCons);
    let starts = [];
    const seam8 = new Set([0,3,4,7]);
    const tag = (pts) => { pts._seam = midline ? (pointCount===8 ? new Set(seam8) : (pts._seam || new Set())) : new Set(); return pts; };
    if (pointCount === 8) {
      const aabbPts = tag([[min[0],min[1],min[2]],[max[0],min[1],min[2]],[max[0],max[1],min[2]],[min[0],max[1],min[2]],[min[0],min[1],max[2]],[max[0],min[1],max[2]],[max[0],max[1],max[2]],[min[0],max[1],max[2]]]);
      const jitters = midline ? [0.06, 0.12, 0.20, 0.30] : [0.05, 0.10, 0.16, 0.24, 0.32];
      starts = [aabbPts];
      for (const t of jitters) { starts.push(tag(aabbPts.map((p,i) => { const out = [cMid[0]+(p[0]-cMid[0])*(1-t), cMid[1]+(p[1]-cMid[1])*(1-t), cMid[2]+(p[2]-cMid[2])*(1-t)]; if (midline && HEX_SEAM.has(i)) out[0]=0; return out; }))); }
      const axisSets = [[axes[0],axes[1],axes[2]],[axes[1],axes[2],axes[0]],[axes[2],axes[0],axes[1]]];
      for (const axSet of axisSets) { let obb = obbStart(allCons, axSet); if (midline) obb = obb.map((p,i) => { const o=p.slice(); if (HEX_SEAM.has(i)) o[0]=0; return o; }); starts.push(tag(obb)); }
    } else {
      const base = buildSeedPoints(allCons, axes, pointCount, midline, min, max);
      starts.push(base);
      const baseSeam = base._seam ? new Set(base._seam) : new Set();
      for (const t of [0.06, 0.12, 0.20, 0.30]) { const s = base.map((p,i) => { const out = [cMid[0]+(p[0]-cMid[0])*(1-t), cMid[1]+(p[1]-cMid[1])*(1-t), cMid[2]+(p[2]-cMid[2])*(1-t)]; if (midline && baseSeam.has(i)) out[0]=0; if (midline && out[0] < 0) out[0]=0; return out; }); s._seam = new Set(baseSeam); starts.push(s); }
      for (const axSet of [[axes[1],axes[2],axes[0]],[axes[2],axes[0],axes[1]]]) { const s2 = buildSeedPoints(allCons, axSet, pointCount, midline, min, max); if (s2) starts.push(s2); }
    }
    const validStarts = [];
    for (const s of starts) {
      const pts = clonePts(s); const T = topoFor(pts, midline);
      if (isDegenerate(pts, undefined, T.tris) || maxViolation(pts, allCons, T.tris) > 1e-4) repairContainment(pts, allCons, midline, null, T);
      const T2 = topoFor(pts, midline);
      if (!isDegenerate(pts, undefined, T2.tris) && maxViolation(pts, allCons, T2.tris) <= 1e-3) validStarts.push(pts);
      else { let hi=1, ok=false; for(let g=0;g<40;g++){ const cand=uniformExpand(pts,hi,midline,T2); const TT=topoFor(cand,midline); if(!isDegenerate(cand,undefined,TT.tris) && maxViolation(cand,allCons,TT.tris)<=1e-4){ validStarts.push(cand); ok=true; break; } hi*=1.5; if(hi>500) break; } if (!ok) validStarts.push(pts); }
    }
    return { allCons, baseCons, minVol, starts: validStarts.length ? validStarts : starts, pointCount };
  }

  function solveFrom(startPts, ctx) {
    const { allCons, baseCons, minVol, midline } = ctx;
    const pointCount = startPts.length;
    const order = Array.from({length: pointCount}, (_,i)=>i);
    const c0 = centroidOf(startPts);
    order.sort((a,b)=>{ const da=(startPts[a][0]-c0[0])**2+(startPts[a][1]-c0[1])**2+(startPts[a][2]-c0[2])**2; const db=(startPts[b][0]-c0[0])**2+(startPts[b][1]-c0[1])**2+(startPts[b][2]-c0[2])**2; return db-da; });
    const runPass = (target, cset, n, jp) => {
      for (let pass=0; pass<n; pass++) {
        let moved=false; const T = topoFor(target, midline);
        for (const i of order) { if (shrinkPoint(target, T.affected[i] || [], cset, i, midline, 2, minVol, T)) moved=true; }
        if (jp && pass % 3 === 0) { const jc = cset.length > 1000 ? sampleVerts(cset, 1000) : cset; if (jointPass(target, jc, midline, minVol)) moved=true; }
        if (!moved) break;
      }
    };
    const pts = clonePts(startPts); let cons = baseCons.slice();
    if (midline) { const Tm=topoFor(pts, midline); for (const i of Tm.seam) pts[i][0]=0; }
    const shrinkAll = (n, jp) => { runPass(pts, cons, n, jp); uniformShrinkToFit(pts, cons, midline, minVol, topoFor(pts,midline)); runPass(pts, cons, Math.max(2, n-2), jp); };
    shrinkAll(10, true); repairContainment(pts, allCons, midline);
    for (let round=0; round<3; round++) {
      const viol = []; const cc = centroidOf(pts); const T = topoFor(pts, midline);
      for (let t=0;t<T.tris.length;t++) {
        const f=T.tris[t], a=pts[f[0]], b=pts[f[1]], d=pts[f[2]];
        const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2], vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
        let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx; const len=Math.hypot(nx,ny,nz); if(len<1e-12) continue;
        nx/=len; ny/=len; nz/=len; let dd=nx*a[0]+ny*a[1]+nz*a[2]; if (nx*cc[0]+ny*cc[1]+nz*cc[2]-dd > 0){ nx=-nx; ny=-ny; nz=-nz; dd=-dd; }
        for (let vi=0; vi<allCons.length; vi++) { const vv=allCons[vi]; if (nx*vv[0]+ny*vv[1]+nz*vv[2]-dd > 1e-5) viol.push(vv); }
      }
      if (viol.length === 0) break;
      for (const v of viol) cons.push(v); if (cons.length > 3000) cons = sampleVerts(cons, 2000).concat(viol.slice(-300));
      repairContainment(pts, allCons, midline); shrinkAll(6, true); repairContainment(pts, allCons, midline);
    }
    let bestLocal = clonePts(pts); let bestVol = hexVolume(bestLocal, topoFor(bestLocal,midline).tris);
    const accept = (cand) => {
      repairContainment(cand, cons, midline, null, topoFor(cand, midline));
      uniformShrinkToFit(cand, cons, midline, minVol, topoFor(cand,midline));
      runPass(cand, cons, 4, false); repairContainment(cand, allCons, midline);
      uniformShrinkToFit(cand, cons, midline, minVol, topoFor(cand,midline));
      const TT = topoFor(cand, midline); const v = hexVolume(cand, TT.tris);
      if (v < bestVol - 1e-9 && !isDegenerate(cand, minVol, TT.tris) && maxViolation(cand, allCons, TT.tris) <= 1e-4) { bestLocal = clonePts(cand); bestVol = v; for (let i=0;i<pts.length;i++) pts[i]=bestLocal[i]; return true; }
      return false;
    };
    for (let round=0; round<2; round++) {
      for (let attempt=0; attempt<Math.min(pointCount, 12); attempt++) {
        const idx = (attempt + round*3) % pointCount; const cc = centroidOf(bestLocal), p = bestLocal[idx];
        const toC = [cc[0]-p[0], cc[1]-p[1], cc[2]-p[2]]; const tl = Math.hypot(toC[0],toC[1],toC[2]) || 0.01;
        const dom = [0,1,2].sort((a,b)=>Math.abs(toC[b])-Math.abs(toC[a])); const axisDir = [0,0,0]; axisDir[dom[0]] = toC[dom[0]];
        for (const dir of [toC, axisDir]) {
          const dl = Math.hypot(dir[0],dir[1],dir[2]) || 0.01;
          for (const sc of [0.04, 0.10, 0.22, 0.40]) {
            const cand = clonePts(bestLocal); cand[idx] = [p[0]+dir[0]/dl*tl*sc, p[1]+dir[1]/dl*tl*sc, p[2]+dir[2]/dl*tl*sc];
            if (midline && topoFor(bestLocal,midline).seam.has(idx)) cand[idx][0]=0;
            else if (midline && cand[idx][0] < 0) cand[idx][0]=0;
            const locked = new Set([idx]); repairContainment(cand, cons, midline, locked, topoFor(cand, midline)); repairContainment(cand, allCons, midline, locked);
            for (let pass=0; pass<4; pass++) { let moved=false; const TT=topoFor(cand,midline); for (const i of order) { if (i===idx) continue; if (shrinkPoint(cand, TT.affected[i] || [], cons, i, midline, 1, minVol, TT)) moved=true; } if (!moved) break; }
            accept(cand);
          }
        }
      }
    }
    const preFinal = clonePts(pts); runPass(pts, cons, 6, true); repairContainment(pts, allCons, midline);
    uniformShrinkToFit(pts, cons, midline, minVol, topoFor(pts,midline)); runPass(pts, cons, 4, true); repairContainment(pts, allCons, midline);
    const Tf = topoFor(pts, midline);
    if (isDegenerate(pts, minVol, Tf.tris) || maxViolation(pts, allCons, Tf.tris) > 1e-3) { for (let i=0;i<pts.length;i++) pts[i]=preFinal[i]; repairContainment(pts, allCons, midline); }
    const Tfin = topoFor(pts, midline);
    if (isDegenerate(pts, minVol, Tfin.tris) || maxViolation(pts, allCons, Tfin.tris) > 1e-3) { const s0 = clonePts(startPts); repairContainment(s0, allCons, midline); for(let i=0;i<pts.length;i++) pts[i]=s0[i]; }
    const Tfin2 = topoFor(pts, midline);
    return { pts, vol: hexVolume(pts, Tfin2.tris), ok: maxViolation(pts, allCons, Tfin2.tris) <= 1e-3 && !isDegenerate(pts, minVol, Tfin2.tris) };
  }

  function clonePts(pts) { const out = pts.map(p=>p.slice()); if (pts._seam) out._seam = new Set(pts._seam); return out; }
  function finalizeBest(best, midline, paddingPct) {
    const pts = best.pts; const c = centroidOf(pts); const s = 1 + (Number(paddingPct)||0)/100; const T = topoFor(pts, midline);
    return pts.map((p,i) => {
      const out = [c[0]+(p[0]-c[0])*s, c[1]+(p[1]-c[1])*s, c[2]+(p[2]-c[2])*s];
      if (midline && T.seam.has(i)) out[0] = 0;
      else if (midline && out[0] < 0) out[0] = 0;
      return out;
    });
  }

  function fitHex(boneVerts, midline, paddingPct, pointCount) {
    const ctx = buildCtx(boneVerts, midline, pointCount); ctx.midline = midline;
    let best = null;
    for (const s of ctx.starts) { const cand = solveFrom(s, ctx); if (!best || (cand.ok && (!best.ok || cand.vol < best.vol - 1e-9)) || (!best.ok && cand.vol < best.vol - 1e-9)) best = cand; }
    if (!best) best = { pts: ctx.starts[0] || [], vol: Infinity, ok: false };
    return finalizeBest(best, midline, paddingPct);
  }

  async function fitHexParallel(boneVerts, midline, paddingPct, pointCount) {
    const wt = (() => { try { return require('worker_threads'); } catch (e) { return null; } })();
    const os = (() => { try { return require('os'); } catch (e) { return null; } })();
    if (!wt || !os || !wt.isMainThread) return fitHex(boneVerts, midline, paddingPct, pointCount);
    const ctx = buildCtx(boneVerts, midline, pointCount); const starts = ctx.starts;
    const cores = Math.max(1, Math.min(starts.length, (os.cpus().length || 2)));
    const chunks = Array.from({length: cores}, () => []); starts.forEach((s, i) => chunks[i % cores].push(s));
    const runChunk = (chunk) => new Promise((resolve, reject) => {
      const worker = new wt.Worker(__filename, { workerData: { mode: 'solveStarts', boneVerts, midline, starts: chunk, pointCount: normalizePointCount(pointCount) } });
      let out = null; worker.on('message', (msg) => { out = msg; }); worker.on('error', reject); worker.on('exit', (code) => { if (code !== 0) reject(new Error('worker exit ' + code)); else resolve(out); });
    });
    const results = await Promise.all(chunks.map(runChunk));
    let best = null; for (const r of results) { if (!r || !r.best) continue; if (!best || (r.best.ok && (!best.ok || r.best.vol < best.vol - 1e-9)) || (!best.ok && r.best.vol < best.vol - 1e-9)) best = r.best; }
    if (!best) return fitHex(boneVerts, midline, paddingPct, pointCount);
    return finalizeBest(best, midline, paddingPct);
  }

  const api = { fitHex, fitHexParallel, HEX_SEAM, normalizePointCount };

  if (typeof require !== 'undefined') {
    try {
      const wt = require('worker_threads');
      if (wt && !wt.isMainThread && wt.workerData && wt.workerData.mode === 'solveStarts') {
        const { boneVerts, midline, starts, pointCount } = wt.workerData;
        const ctx = buildCtx(boneVerts, midline, pointCount); ctx.midline = midline;
        let best = null; for (const s of starts) { const cand = solveFrom(s, ctx); if (!best || (cand.ok && (!best.ok || cand.vol < best.vol - 1e-9)) || (!best.ok && cand.vol < best.vol - 1e-9)) best = cand; }
        wt.parentPort.postMessage({ best });
      }
    } catch (e) { /* browser/no worker_threads */ }
  }

  if (typeof module !== 'undefined') module.exports = api;
  return api;
})();

if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) {
  (async () => {
    const arg = process.argv[2]; if (arg !== '--solve') return;
    try { const wt = require('worker_threads'); if (wt && !wt.isMainThread) return; } catch (e) {}
    let buf = ''; process.stdin.setEncoding('utf8'); process.stdin.on('data', chunk => { buf += chunk; });
    process.stdin.on('end', async () => {
      try {
        const input = JSON.parse(buf);
        const verts = input.verts || input.boneVerts; const midline = Boolean(input.midline);
        const paddingPct = Number(input.paddingPct) || 0; const pointCount = input.pointCount;
        const pts = await SkeletonFitFleshFit.fitHexParallel(verts, midline, paddingPct, pointCount);
        process.stdout.write(JSON.stringify({ ok: true, points: pts }));
      } catch (e) { process.stdout.write(JSON.stringify({ ok: false, error: String(e && e.message || e) })); process.exit(1); }
    });
  })();
}
