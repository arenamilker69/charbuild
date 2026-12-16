'use strict';
const SkeletonFitFleshFit = (() => {
  const G = (typeof module !== 'undefined' && module.exports)
    ? require('./skeleton_fit_flesh_fit_geom.js')
    : (typeof SkeletonFitFleshGeom !== 'undefined' ? SkeletonFitFleshGeom : {});
  const { HEX_QUADS, HEX_TRIS, HEX_AFFECTED, HEX_SEAM, normalizePointCount, sampleVerts, centroidOf, hexVolume, isDegenerate, containsAll, buildHullTopo, makeTopo, topoFor, maxViolation, uniformExpand, uniformShrinkToFit, cornerInward, pcaAxes, obbStart, evenSeedPoints, buildSeedPoints, buildNearestIndex } = G;

  function shrinkPoint(pts, affected, cons, idx, midline, passes, minVol, topo, bounds) {
    const seam=midline&&(topo?topo.seam.has(idx):HEX_SEAM.has(idx));
    const tris=topo?topo.tris:HEX_TRIS,p=pts[idx],startPt=p.slice();
    let bestPt=p.slice(),bestVol=hexVolume(pts,tris);
    const acceptFresh=candidate=>{
      const saved=pts[idx];pts[idx]=candidate.slice();const T=topoFor(pts,midline);
      const valid=pointWithinProximityLimit(candidate,bounds)&&!isDegenerate(pts,minVol,T.tris)&&maxViolation(pts,cons,T.tris)<=1e-5;
      const vol=valid?hexVolume(pts,T.tris):Infinity;pts[idx]=saved;
      return {valid,vol};
    };
    for(let pass=0;pass<passes;pass++){
      const c=centroidOf(pts),cur=pts[idx],toC=[c[0]-cur[0],c[1]-cur[1],c[2]-cur[2]],step=Math.hypot(...toC)||0.01;
      const near=bounds?.nearest(cur).point,dirs=[toC,cornerInward(pts,idx,tris,topo?topo.affected[idx]:null)];
      if(near)dirs.push([near[0]-cur[0],near[1]-cur[1],near[2]-cur[2]]);
      const adj=new Set();
      if(topo&&topo.adjacency)for(const j of topo.adjacency[idx])adj.add(j);
      else for(const q of HEX_QUADS){const pos=q.indexOf(idx);if(pos!==-1){adj.add(q[(pos+1)%4]);adj.add(q[(pos+3)%4]);}}
      for(const j of adj)dirs.push([pts[j][0]-cur[0],pts[j][1]-cur[1],pts[j][2]-cur[2]]);
      for(let ax=0;ax<3;ax++){if(seam&&ax===0)continue;const d=[0,0,0];d[ax]=step;dirs.push(d);const e=[0,0,0];e[ax]=-step;dirs.push(e);}
      let moved=false;
      for(const raw of dirs){let d=raw.slice();if(seam)d[0]=0;const dl=Math.hypot(...d);if(dl<1e-9)continue;d=d.map(v=>v/dl*step);
        const testAt=t=>{const cand=[cur[0]+d[0]*t,cur[1]+d[1]*t,cur[2]+d[2]*t];if(seam)cand[0]=0;else if(midline&&cand[0]<0)cand[0]=0;return cand;};
        if(!containsAll(pts,affected,cons,idx,testAt(0.01),tris))continue;
        let lo=0,hi=4;for(let it=0;it<12;it++){const mid=(lo+hi)/2;if(containsAll(pts,affected,cons,idx,testAt(mid),tris))lo=mid;else hi=mid;}
        if(lo<1e-5)continue;
        let cand=testAt(lo),fresh=acceptFresh(cand);
        if(!fresh.valid){let validLo=0,badHi=lo;for(let it=0;it<7;it++){const mid=(validLo+badHi)/2;const q=testAt(mid),r=acceptFresh(q);if(r.valid){validLo=mid;fresh=r;cand=q;}else badHi=mid;}if(validLo<1e-5)continue;}
        if(fresh.valid&&fresh.vol<bestVol-1e-12){bestVol=fresh.vol;bestPt=cand.slice();moved=true;}
      }
      pts[idx]=bestPt;
      if(!moved)break;
    }
    pts[idx]=bestPt;
    return Math.abs(bestPt[0]-startPt[0])+Math.abs(bestPt[1]-startPt[1])+Math.abs(bestPt[2]-startPt[2])>1e-6;
  }

  function pointWithinProximityLimit(point,limit){return !limit||limit.nearest(point).distance<=limit.max+1e-9;}
  function withinProximityLimit(pts,limit){return pts.every(p=>pointWithinProximityLimit(p,limit));}
  function volumeGradientPass(pts,cons,midline,minVol,bounds){
    const T=topoFor(pts,midline),grad=pts.map(()=>[0,0,0]);
    for(const f of T.tris){
      const [ia,ib,ic]=f,a=pts[ia],b=pts[ib],c=pts[ic];
      const add=(idx,u,v)=>{grad[idx][0]+=(u[1]*v[2]-u[2]*v[1])/6;grad[idx][1]+=(u[2]*v[0]-u[0]*v[2])/6;grad[idx][2]+=(u[0]*v[1]-u[1]*v[0])/6;};
      add(ia,b,c);add(ib,c,a);add(ic,a,b);
    }
    if(midline)for(const i of T.seam)grad[i][0]=0;
    const maxGrad=Math.max(...grad.map(g=>Math.hypot(...g)));if(maxGrad<1e-12)return false;
    const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
    for(const v of cons)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],v[k]);hi[k]=Math.max(hi[k],v[k]);}
    const scale=Math.max(1e-5,Math.hypot(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2])),base=hexVolume(pts,T.tris);
    for(let step=scale*0.20;step>scale*1e-5;step*=0.5){
      const cand=clonePts(pts);
      for(let i=0;i<cand.length;i++){
        for(let k=0;k<3;k++)cand[i][k]-=grad[i][k]/maxGrad*step;
        if(midline&&T.seam.has(i))cand[i][0]=0;else if(midline&&cand[i][0]<0)cand[i][0]=0;
      }
      const TT=topoFor(cand,midline);
      if(!withinProximityLimit(cand,bounds)||isDegenerate(cand,minVol,TT.tris)||maxViolation(cand,cons,TT.tris)>1e-5)continue;
      if(hexVolume(cand,TT.tris)<base-1e-12){for(let i=0;i<pts.length;i++)pts[i]=cand[i];return true;}
    }
    return false;
  }

  function reviveInactivePoints(pts, cons, midline, bounds) {
    if(pts.length<5||pts.length>16||!cons.length)return false;
    const axes=pcaAxes(cons),lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
    for(const v of cons)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],v[k]);hi[k]=Math.max(hi[k],v[k]);}
    const scale=Math.max(1e-5,Math.hypot(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2])),margin=scale*0.008;
    let changed=false;
    for(let idx=0;idx<pts.length;idx++){
      let T=topoFor(pts,midline);if(T.affected[idx]?.length)continue;
      const center=centroidOf(pts),radial=pts[idx].map((x,k)=>x-center[k]);
      const dirs=[radial,...axes,...axes.map(a=>a.map(x=>-x))];
      let best=null,bestVol=Infinity;
      for(const raw of dirs){let d=raw.slice();if(midline&&T.seam.has(idx))d[0]=0;const len=Math.hypot(...d);if(len<1e-9)continue;d=d.map(x=>x/len);
        let support=-Infinity,sv=null;for(const v of cons){const q=v[0]*d[0]+v[1]*d[1]+v[2]*d[2];if(q>support){support=q;sv=v;}}
        const cand=[sv[0]+d[0]*margin,sv[1]+d[1]*margin,sv[2]+d[2]*margin];
        if(midline){if(T.seam.has(idx))cand[0]=0;else if(cand[0]<0)cand[0]=0;}
        const old=pts[idx];pts[idx]=cand;const TT=topoFor(pts,midline),vol=hexVolume(pts,TT.tris);
        const ok=TT.affected[idx]?.length>0&&pointWithinProximityLimit(cand,bounds)&&!isDegenerate(pts,undefined,TT.tris)&&maxViolation(pts,cons,TT.tris)<=1e-4;pts[idx]=old;
        if(ok&&vol<bestVol){best=cand;bestVol=vol;}
      }
      if(best){pts[idx]=best;changed=true;}
    }
    return changed;
  }

  function repairContainment(pts, allCons, midline, locked, topo, bounds) {
    let T = topo || topoFor(pts, midline); let seam = T.seam; const margin = 1e-5;
    let previousViolation = Infinity;
    for (;;) {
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
        for (const pi of targets) { const old = pts[pi].slice(); const cand = clampX(pi, [old[0]+nx*push, old[1]+ny*push, old[2]+nz*push]); pts[pi] = cand; const vol = hexVolume(pts,T.tris); const bad = !pointWithinProximityLimit(cand,bounds)||isDegenerate(pts,undefined,T.tris); pts[pi] = old; if (!bad && vol < bestVol) { bestVol=vol; bestPi=pi; bestPt=cand; } }
        const oldAll = targets.map(pi => pts[pi].slice());
        for (let k=0;k<targets.length;k++) { const pi=targets[k], o=oldAll[k]; pts[pi] = clampX(pi, [o[0]+nx*push, o[1]+ny*push, o[2]+nz*push]); }
        const volAll = hexVolume(pts,T.tris); const allBad = !targets.every(pi=>pointWithinProximityLimit(pts[pi],bounds))||isDegenerate(pts,undefined,T.tris);
        for (let k=0;k<targets.length;k++) pts[targets[k]] = oldAll[k];
        if (!allBad && volAll < bestVol) { for (let k=0;k<targets.length;k++) { const pi=targets[k], o=oldAll[k]; pts[pi] = clampX(pi, [o[0]+nx*push, o[1]+ny*push, o[2]+nz*push]); } }
        else if (bestPi >= 0) { pts[bestPi] = bestPt; }
        else { for (const pi of targets) { const old = pts[pi].slice(); const cand = clampX(pi, [old[0]+nx*push, old[1]+ny*push, old[2]+nz*push]); pts[pi] = cand; if (pointWithinProximityLimit(cand,bounds)&&!isDegenerate(pts,undefined,T.tris)) { break; } pts[pi] = old; } }
      }
      if (!anyBad && !isDegenerate(pts,undefined,T.tris)) return;
      T = topoFor(pts, midline); seam = T.seam;
      const violation = maxViolation(pts, allCons, T.tris);
      if (violation >= previousViolation - 1e-8) break;
      previousViolation = violation;
    }
    T = topoFor(pts, midline); seam = T.seam;
    if (maxViolation(pts, allCons, T.tris) > 1e-5 || isDegenerate(pts,undefined,T.tris)) {
      let hi = 1;
      for (let g=0; g<30; g++) {
        const cand = uniformExpand(pts, hi, midline, T); const T2 = topoFor(cand, midline);
        if (withinProximityLimit(cand,bounds)&&!isDegenerate(cand,undefined,T2.tris) && maxViolation(cand, allCons, T2.tris) <= 1e-5) {
          let lo2=1, hi2=hi; for (let it=0; it<24; it++) { const mv=(lo2+hi2)/2; const c2=uniformExpand(pts,mv,midline,T); const TT=topoFor(c2,midline); if (withinProximityLimit(c2,bounds)&&!isDegenerate(c2,undefined,TT.tris) && maxViolation(c2,allCons,TT.tris)<=1e-5) hi2=mv; else lo2=mv; }
          const best = uniformExpand(pts, hi2, midline, T); for(let i=0;i<pts.length;i++) pts[i]=best[i]; return;
        }
        hi *= 1.4; if (hi > 200) break;
      }
    }
  }

  function tryJointMove(pts, indices, cons, midline, dir, maxStep, minVol, topo, bounds) {
    let T = topo || topoFor(pts, midline); const before = indices.map(i => pts[i].slice());
    const baseVol = hexVolume(pts, T.tris); let d = dir.slice(); const dl = Math.hypot(d[0],d[1],d[2]); if (dl < 1e-12) return false;
    d = [d[0]/dl*maxStep, d[1]/dl*maxStep, d[2]/dl*maxStep];
    const perPt = indices.map(i => { const dd=d.slice(); if (midline && T.seam.has(i)) { dd[0] = -pts[i][0]; } return dd; });
    const clampPt = (i,p) => { if (midline && T.seam.has(i)) p[0]=0; else if (midline && p[0] < 0) p[0]=0; return p; };
    const testOk = () => { if(!indices.every(i=>pointWithinProximityLimit(pts[i],bounds)))return false; const TT = topoFor(pts, midline); const c = centroidOf(pts); for (let t=0;t<TT.tris.length;t++) { const f=TT.tris[t], a=pts[f[0]], b=pts[f[1]], dv=pts[f[2]]; const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2], vx=dv[0]-a[0],vy=dv[1]-a[1],vz=dv[2]-a[2]; let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx; const len=Math.hypot(nx,ny,nz); if (len<1e-12) return false; nx/=len; ny/=len; nz/=len; let pd=nx*a[0]+ny*a[1]+nz*a[2]; if (nx*c[0]+ny*c[1]+nz*c[2]-pd > 0){ nx=-nx; ny=-ny; nz=-nz; pd=-pd; } for (let i=0;i<cons.length;i++) { const v=cons[i]; if (nx*v[0]+ny*v[1]+nz*v[2]-pd > 1e-5) return false; } } return true; };
    for (let k=0;k<indices.length;k++) pts[indices[k]] = clampPt(indices[k], [before[k][0]+perPt[k][0]*0.002, before[k][1]+perPt[k][1]*0.002, before[k][2]+perPt[k][2]*0.002]);
    if (!testOk()) { for (let k=0;k<indices.length;k++) pts[indices[k]]=before[k]; return false; }
    let lo=0, hi=1; for (let g=0; g<5; g++) { for (let k=0;k<indices.length;k++) pts[indices[k]]=clampPt(indices[k],[before[k][0]+perPt[k][0]*hi*2, before[k][1]+perPt[k][1]*hi*2, before[k][2]+perPt[k][2]*hi*2]); if (testOk()) hi*=2; else break; }
    for (let it=0; it<14; it++) { const mid=(lo+hi)/2; for (let k=0;k<indices.length;k++) pts[indices[k]]=clampPt(indices[k],[before[k][0]+perPt[k][0]*mid, before[k][1]+perPt[k][1]*mid, before[k][2]+perPt[k][2]*mid]); if (testOk()) lo=mid; else hi=mid; }
    for (let k=0;k<indices.length;k++) pts[indices[k]] = clampPt(indices[k], [before[k][0]+perPt[k][0]*lo, before[k][1]+perPt[k][1]*lo, before[k][2]+perPt[k][2]*lo]);
    const T2 = topoFor(pts, midline); if (!isDegenerate(pts, minVol, T2.tris) && hexVolume(pts, T2.tris) < baseVol - 1e-12) return true;
    for (let k=0;k<indices.length;k++) pts[indices[k]]=before[k]; return false;
  }
  function jointPass(pts, cons, midline, minVol, bounds) {
    let moved = false; const T = topoFor(pts, midline); const c = centroidOf(pts);
    for (const face of T.faces) {
      if (!face || face.length < 3) continue;
      const fc=[0,0,0]; for (const i of face){ fc[0]+=pts[i][0]; fc[1]+=pts[i][1]; fc[2]+=pts[i][2]; } fc[0]/=face.length; fc[1]/=face.length; fc[2]/=face.length;
      const a=pts[face[0]], b=pts[face[1]], dv=pts[face[2]]; const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2], vx=dv[0]-a[0],vy=dv[1]-a[1],vz=dv[2]-a[2];
      let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx; const len=Math.hypot(nx,ny,nz)||1; nx/=len; ny/=len; nz/=len;
      let pd=nx*a[0]+ny*a[1]+nz*a[2]; if (nx*c[0]+ny*c[1]+nz*c[2]-pd > 0){ nx=-nx; ny=-ny; nz=-nz; }
      const toC=[c[0]-fc[0], c[1]-fc[1], c[2]-fc[2]]; const step=Math.max(Math.hypot(toC[0],toC[1],toC[2]), 0.01);
      if (tryJointMove(pts, face, cons, midline, [-nx,-ny,-nz], step*2, minVol, T, bounds)) moved=true;
      if (tryJointMove(pts, face, cons, midline, toC, step*2, minVol, T, bounds)) moved=true;
    }
    for (const e of T.edges) { const em=[(pts[e[0]][0]+pts[e[1]][0])/2,(pts[e[0]][1]+pts[e[1]][1])/2,(pts[e[0]][2]+pts[e[1]][2])/2]; const toC=[c[0]-em[0],c[1]-em[1],c[2]-em[2]]; if (tryJointMove(pts, e, cons, midline, toC, Math.max(Math.hypot(toC[0],toC[1],toC[2]),0.01)*2, minVol, T, bounds)) moved=true; }
    return moved;
  }

  function buildCtx(boneVerts, midline, pointCount, boneFaces) {
    pointCount = normalizePointCount(pointCount);
    const allCons = midline ? boneVerts.map(v => [Math.abs(v[0]), v[1], v[2]]) : boneVerts;
    const baseCons = allCons.length > 900 ? sampleVerts(allCons, 900) : allCons.slice();
    for (let ax=0; ax<3; ax++) { let lo=0, hi=0; for (let i=1;i<allCons.length;i++){ if(allCons[i][ax]<allCons[lo][ax]) lo=i; if(allCons[i][ax]>allCons[hi][ax]) hi=i; } baseCons.push(allCons[lo], allCons[hi]); }
    const min=[Infinity,Infinity,Infinity], max=[-Infinity,-Infinity,-Infinity];
    for (const v of allCons) for (let i=0;i<3;i++){ if(v[i]<min[i])min[i]=v[i]; if(v[i]>max[i])max[i]=v[i]; }
    for (let i=0;i<3;i++) if (max[i]-min[i]<1e-4){ min[i]-=0.01; max[i]+=0.01; }
    if (midline) min[0] = 0;
    const aabbVol = Math.max(1e-12, (max[0]-min[0])*(max[1]-min[1])*(max[2]-min[2]));
    const minVol = aabbVol * 1e-9;
    const cMid = [(min[0]+max[0])/2,(min[1]+max[1])/2,(min[2]+max[2])/2];
    const axes = pcaAxes(allCons),diagonal=Math.hypot(max[0]-min[0],max[1]-min[1],max[2]-min[2]);
    const proximityLimit={nearest:buildNearestIndex(allCons,boneFaces),max:Math.max(1e-6,diagonal*0.10)};
    let starts = [];
    const seam8 = new Set([0,3,4,7]);
    const tag = (pts,dynamicSeam=false) => { pts._seam = midline ? (pointCount===8&&!dynamicSeam ? new Set(seam8) : (pts._seam || new Set())) : new Set(); return pts; };
    if (pointCount === 8) {
      const aabbPts = tag([[min[0],min[1],min[2]],[max[0],min[1],min[2]],[max[0],max[1],min[2]],[min[0],max[1],min[2]],[min[0],min[1],max[2]],[max[0],min[1],max[2]],[max[0],max[1],max[2]],[min[0],max[1],max[2]]]);
      const jitters = midline ? [0.12, 0.30] : [0.10, 0.24];
      starts = [aabbPts];
      for (const t of jitters) { starts.push(tag(aabbPts.map((p,i) => { const out = [cMid[0]+(p[0]-cMid[0])*(1-t), cMid[1]+(p[1]-cMid[1])*(1-t), cMid[2]+(p[2]-cMid[2])*(1-t)]; if (midline && HEX_SEAM.has(i)) out[0]=0; return out; }))); }
      const obb = obbStart(allCons,[axes[0],axes[1],axes[2]]);
      starts.push(tag(midline?obb.map((p,i)=>{const o=p.slice();if(HEX_SEAM.has(i))o[0]=0;return o;}):obb));
      starts.push(tag(evenSeedPoints(allCons,axes,pointCount,midline,min,max,false),true));
    } else {
      const base = buildSeedPoints(allCons, axes, pointCount, midline, min, max);
      starts.push(base);
      const baseSeam = base._seam ? new Set(base._seam) : new Set();
      for (const t of [0.06, 0.12, 0.20, 0.30]) { const s = base.map((p,i) => { const out = [cMid[0]+(p[0]-cMid[0])*(1-t), cMid[1]+(p[1]-cMid[1])*(1-t), cMid[2]+(p[2]-cMid[2])*(1-t)]; if (midline && baseSeam.has(i)) out[0]=0; if (midline && out[0] < 0) out[0]=0; return out; }); s._seam = new Set(baseSeam); starts.push(s); }
      starts.push(evenSeedPoints(allCons,axes,pointCount,midline,min,max,false));
    }
    const validStarts = [];
    for (const s of starts) {
      const pts=clonePts(s),T=topoFor(pts,midline);
      if(isDegenerate(pts,undefined,T.tris)||maxViolation(pts,allCons,T.tris)>1e-4)repairContainment(pts,allCons,midline,null,T);
      const T2=topoFor(pts,midline);
      if(!isDegenerate(pts,undefined,T2.tris)&&maxViolation(pts,allCons,T2.tris)<=1e-3)validStarts.push(pts);
    }
    return { allCons, baseCons, minVol, starts: validStarts.length ? validStarts : [], pointCount, proximityLimit };
  }

  function solveFrom(startPts, ctx) {
    const { allCons, baseCons, minVol, midline, proximityLimit } = ctx;
    const pointCount = startPts.length;
    const order = Array.from({length: pointCount}, (_,i)=>i);
    const c0 = centroidOf(startPts);
    order.sort((a,b)=>{ const da=(startPts[a][0]-c0[0])**2+(startPts[a][1]-c0[1])**2+(startPts[a][2]-c0[2])**2; const db=(startPts[b][0]-c0[0])**2+(startPts[b][1]-c0[1])**2+(startPts[b][2]-c0[2])**2; return db-da; });
    const runPass = (target, cset, n, jp) => {
      for (let pass=0; pass<n; pass++) {
        let moved=false;
        for (const i of order) { const T=topoFor(target,midline); if (shrinkPoint(target,T.affected[i]||[],cset,i,midline,2,minVol,T,proximityLimit)) moved=true; }
        if(reviveInactivePoints(target,allCons,midline,proximityLimit))moved=true;
        if (jp && pass % 3 === 0) { const jc = cset.length > 1000 ? sampleVerts(cset, 1000) : cset; if (jointPass(target, jc, midline, minVol, proximityLimit)) moved=true; }
        if (!moved) break;
      }
    };
    const pts=clonePts(startPts);let cons=baseCons.slice();
    if (midline) { const Tm=topoFor(pts, midline); for (const i of Tm.seam) pts[i][0]=0; }
    reviveInactivePoints(pts,allCons,midline,proximityLimit);
    const shrinkAll = (n, jp) => { runPass(pts, cons, n, jp); uniformShrinkToFit(pts, cons, midline, minVol, topoFor(pts,midline)); runPass(pts, cons, Math.max(2, n-2), jp); };
    shrinkAll(10, true); repairContainment(pts, allCons, midline, null, null, proximityLimit);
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
      repairContainment(pts, allCons, midline, null, null, proximityLimit); shrinkAll(6, true); repairContainment(pts, allCons, midline, null, null, proximityLimit);
    }
    let bestLocal = clonePts(pts); let bestVol = hexVolume(bestLocal, topoFor(bestLocal,midline).tris);
    const accept = (cand) => {
      repairContainment(cand, cons, midline, null, topoFor(cand, midline), proximityLimit);
      uniformShrinkToFit(cand, cons, midline, minVol, topoFor(cand,midline));
      runPass(cand, cons, 4, false); repairContainment(cand, allCons, midline, null, null, proximityLimit);
      uniformShrinkToFit(cand, cons, midline, minVol, topoFor(cand,midline));
      const TT = topoFor(cand, midline); const v = hexVolume(cand, TT.tris);
      if (v < bestVol - 1e-9 && withinProximityLimit(cand,proximityLimit) && !isDegenerate(cand, minVol, TT.tris) && maxViolation(cand, allCons, TT.tris) <= 1e-4) { bestLocal = clonePts(cand); bestVol = v; for (let i=0;i<pts.length;i++) pts[i]=bestLocal[i]; return true; }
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
            const locked = new Set([idx]); repairContainment(cand, cons, midline, locked, topoFor(cand, midline), proximityLimit); repairContainment(cand, allCons, midline, locked, null, proximityLimit);
            for (let pass=0; pass<4; pass++) { let moved=false; const TT=topoFor(cand,midline); for (const i of order) { if (i===idx) continue; if (shrinkPoint(cand, TT.affected[i] || [], cons, i, midline, 1, minVol, TT, proximityLimit)) moved=true; } if (!moved) break; }
            accept(cand);
          }
        }
      }
    }
    const preFinal = clonePts(pts); runPass(pts, cons, 6, true); repairContainment(pts, allCons, midline, null, null, proximityLimit);
    uniformShrinkToFit(pts, cons, midline, minVol, topoFor(pts,midline)); runPass(pts, cons, 4, true); repairContainment(pts, allCons, midline, null, null, proximityLimit);
    const Tf = topoFor(pts, midline);
    if (!withinProximityLimit(pts,proximityLimit) || isDegenerate(pts, minVol, Tf.tris) || maxViolation(pts, allCons, Tf.tris) > 1e-3) { for (let i=0;i<pts.length;i++) pts[i]=preFinal[i]; repairContainment(pts, allCons, midline, null, null, proximityLimit); }
    const Tfin = topoFor(pts, midline);
    if (!withinProximityLimit(pts,proximityLimit) || isDegenerate(pts, minVol, Tfin.tris) || maxViolation(pts, allCons, Tfin.tris) > 1e-3) { const s0 = clonePts(startPts); repairContainment(s0, allCons, midline, null, null, proximityLimit); for(let i=0;i<pts.length;i++) pts[i]=s0[i]; }
    const Tfin2 = topoFor(pts, midline),beforeGradient=clonePts(pts),beforeGradientVol=hexVolume(pts,Tfin2.tris);
    for(let i=0;i<8&&volumeGradientPass(pts,allCons,midline,minVol,proximityLimit);i++){}
    const Tgrad=topoFor(pts,midline),gradVol=hexVolume(pts,Tgrad.tris);
    if(isDegenerate(pts,minVol,Tgrad.tris)||maxViolation(pts,allCons,Tgrad.tris)>1e-3||gradVol>beforeGradientVol+1e-10)for(let i=0;i<pts.length;i++)pts[i]=beforeGradient[i];
    const Tout=topoFor(pts,midline);
    return { pts, vol: hexVolume(pts, Tout.tris), ok: withinProximityLimit(pts,proximityLimit)&&maxViolation(pts, allCons, Tout.tris) <= 1e-3 && !isDegenerate(pts, minVol, Tout.tris) };
  }

  function clonePts(pts) { const out = pts.map(p=>p.slice()); if (pts._seam) out._seam = new Set(pts._seam); return out; }
  function extendBaselinePoints(points, count, midline, cons) {
    const pts=points.map(p=>p.slice());
    if(midline) pts._seam=new Set(HEX_SEAM);
    else pts._seam=new Set();
    const bounds=[[Infinity,-Infinity],[Infinity,-Infinity],[Infinity,-Infinity]];
    for(const p of pts)for(let k=0;k<3;k++){bounds[k][0]=Math.min(bounds[k][0],p[k]);bounds[k][1]=Math.max(bounds[k][1],p[k]);}
    const scale=Math.max(1e-6,...bounds.map(b=>b[1]-b[0]));
    while(pts.length<count){
      const T=topoFor(pts,midline),center=centroidOf(pts);
      const faces=T.tris.map(f=>{
        const a=pts[f[0]],b=pts[f[1]],c=pts[f[2]];
        const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
        let n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
        const area=Math.hypot(...n);if(area<1e-12)return null;n=n.map(x=>x/area);
        if((pts[f[0]][0]-center[0])*n[0]+(pts[f[0]][1]-center[1])*n[1]+(pts[f[0]][2]-center[2])*n[2]<0)n=n.map(x=>-x);
        const seam=midline&&f.every(i=>pts._seam.has(i));
        return {f,n,area,seam};
      }).filter(Boolean).sort((a,b)=>b.area-a.area);
      let added=false;
      for(const face of faces){
        if(face.seam)continue;
        const f=face.f,a=pts[f[0]],b=pts[f[1]],c=pts[f[2]];
        const base=[(a[0]+b[0]+c[0])/3,(a[1]+b[1]+c[1])/3,(a[2]+b[2]+c[2])/3];
        for(const factor of [1e-4,3e-4,1e-3]){
          const eps=scale*factor,cand=[base[0]+face.n[0]*eps,base[1]+face.n[1]*eps,base[2]+face.n[2]*eps];
          if(midline&&cand[0]<1e-7)continue;
          const test=pts.map(p=>p.slice());test.push(cand);test._seam=new Set(pts._seam);
          const TT=topoFor(test,midline);
          if(isDegenerate(test,undefined,TT.tris)||maxViolation(test,cons,TT.tris)>1e-5)continue;
          pts.push(cand);added=true;break;
        }
        if(added)break;
      }
      if(!added)throw new Error('Could not extend the fitted hull with another stable point.');
    }
    return pts;
  }

  function finalizeBest(best, midline, paddingPct, proximityLimit) {
    const pts=best.pts,c=centroidOf(pts),requested=Math.max(1,1+(Number(paddingPct)||0)/100),T=topoFor(pts,midline);
    const expand=s=>pts.map((p,i)=>{const out=[c[0]+(p[0]-c[0])*s,c[1]+(p[1]-c[1])*s,c[2]+(p[2]-c[2])*s];if(midline&&T.seam.has(i))out[0]=0;else if(midline&&out[0]<0)out[0]=0;return out;});
    let lo=1,hi=requested;if(withinProximityLimit(expand(hi),proximityLimit))return expand(hi);
    for(let i=0;i<24;i++){const mid=(lo+hi)/2;if(withinProximityLimit(expand(mid),proximityLimit))lo=mid;else hi=mid;}
    return expand(lo);
  }

  function makeExplorationStarts(candidate,ctx){
    if(!candidate?.pts?.length||candidate.pts.length<5||candidate.pts.length>16)return[];
    const axis=pcaAxes(ctx.allCons)[0],boneProj=ctx.allCons.map(p=>p[0]*axis[0]+p[1]*axis[1]+p[2]*axis[2]);
    const span=Math.max(...boneProj)-Math.min(...boneProj);if(span<1e-8)return[];
    const pointProj=candidate.pts.map(p=>p[0]*axis[0]+p[1]*axis[1]+p[2]*axis[2]);
    const starts=[];
    for(const side of [-1,1]){
      let idx=0;for(let i=1;i<pointProj.length;i++)if(side*pointProj[i]>side*pointProj[idx])idx=i;
      const pts=clonePts(candidate.pts),p=pts[idx],step=span*0.30;
      for(let k=0;k<3;k++)p[k]-=side*axis[k]*step;
      const seam=pts._seam&&pts._seam.has(idx);if(ctx.midline&&seam)p[0]=0;else if(ctx.midline&&p[0]<0)p[0]=0;
      starts.push(pts);
    }
    return starts;
  }
  function exploreCandidate(best,ctx){
    if(!best)return best;
    for(let round=0;round<3;round++){
      const before=best.vol;
      for(const start of makeExplorationStarts(best,ctx))best=chooseCandidate(best,solveFrom(start,ctx));
      if(best.vol>=before-1e-9)break;
    }
    return best;
  }
  function chooseCandidate(best,candidate){
    if(!candidate)return best;
    if(!best||(candidate.ok&&(!best.ok||candidate.vol<best.vol-1e-9))||(!best.ok&&candidate.vol<best.vol-1e-9))return candidate;
    return best;
  }
  function solveStarts(ctx,starts){
    let best=null;for(const start of starts){best=chooseCandidate(best,solveFrom(start,ctx));}return best;
  }
  function strictCandidate(candidate, ctx) {
    if (!candidate?.pts || candidate.pts.length !== ctx.pointCount) return false;
    const T = topoFor(candidate.pts, ctx.midline);
    return !isDegenerate(candidate.pts, ctx.minVol, T.tris) && maxViolation(candidate.pts, ctx.allCons, T.tris) <= 1e-5;
  }
  function fitHex(boneVerts, midline, paddingPct, pointCount, boneFaces, searchSeed = 0, searchAttempts = 10) {
    const pc=normalizePointCount(pointCount),ctx=buildCtx(boneVerts,midline,pc,boneFaces);ctx.midline=midline;
    if (pc < 8) {
      const points = G.fitSurfaceHull(ctx.allCons, pc, midline, ctx.proximityLimit,
        candidate => repairContainment(candidate, ctx.allCons, midline, null, null, null), searchAttempts, searchSeed);
      if (points) {
        const candidate = { pts: points, vol: hexVolume(points, topoFor(points, midline).tris), ok: true };
        if (strictCandidate(candidate, ctx)) return finalizeBest(candidate, midline, paddingPct, null);
      }
      if (pc === 6) throw new Error(`No contained ${pc}-point fit was found.`);
    }
    let best=solveStarts(ctx,ctx.starts);
    if(pc>8){
      const base=fitHex(boneVerts,midline,0,8,boneFaces),baseTopo=topoFor(base,midline),baseVol=hexVolume(base,baseTopo.tris);
      let fallback=null;
      try{const fallbackPts=extendBaselinePoints(base,pc,midline,ctx.allCons),T=topoFor(fallbackPts,midline);fallback={pts:fallbackPts,vol:hexVolume(fallbackPts,T.tris),ok:withinProximityLimit(fallbackPts,ctx.proximityLimit)&&!isDegenerate(fallbackPts,ctx.minVol,T.tris)&&maxViolation(fallbackPts,ctx.allCons,T.tris)<=1e-5};best=chooseCandidate(best,solveFrom(fallbackPts,ctx));}catch(e){}
      best=best&&best.ok&&best.vol<=baseVol+Math.max(1e-12,baseVol*1e-8)?best:(fallback||best);
    }
    if(!best?.ok)throw new Error(`No contained ${pc}-point fit was found.`);
    best=exploreCandidate(best,ctx);
    return finalizeBest(best,midline,paddingPct,ctx.proximityLimit);
  }

  async function fitHexParallel(boneVerts, midline, paddingPct, pointCount, boneFaces) {
    const wt=(()=>{try{return require('worker_threads');}catch(e){return null;}})();
    const os=(()=>{try{return require('os');}catch(e){return null;}})();
    if(!wt||!os||!wt.isMainThread)return fitHex(boneVerts,midline,paddingPct,pointCount,boneFaces);
    const pc=normalizePointCount(pointCount);
    if (pc < 8) {
      const workers = Math.max(1, Number(os.availableParallelism?.()) || os.cpus().length || 2);
      const attempts = Math.max(10, workers);
      const chunks = Array.from({length: workers}, (_, i) => Math.floor(attempts / workers) + (i < attempts % workers ? 1 : 0));
      const runSurface = (seed, count) => new Promise((resolve, reject) => {
        const worker = new wt.Worker(__filename, { workerData: { mode: 'fitSurface', boneVerts, midline, paddingPct, pointCount: pc, boneFaces, seed, attempts: count } });
        let result = null;
        worker.on('message', msg => { result = msg; });
        worker.on('error', reject);
        worker.on('exit', code => {
          if (code !== 0 || !result?.points) resolve(null);
          else resolve(result.points);
        });
      });
      const batches = (await Promise.all(chunks.map((count, i) => runSurface(i + 1, count)))).filter(Boolean);
      if (!batches.length) throw new Error('No parallel surface-fit worker found a valid fit.');
      const ctx = buildCtx(boneVerts, midline, pc, boneFaces), limit = ctx.proximityLimit;
      const distanceCost = pts => {
        const ds = pts.map(p => limit.nearest(p).distance), scale = Math.max(limit.max, 1e-8);
        const exp = d => Math.expm1(Math.min(40, 4 * (d / scale) ** 2));
        return scale * (ds.reduce((sum, d) => sum + exp(d), 0) / ds.length + 0.3 * exp(Math.max(...ds)));
      };
      return batches.reduce((best, candidate) => !best || distanceCost(candidate) < distanceCost(best) ? candidate : best, null);
    }
    const ctx=buildCtx(boneVerts,midline,pc,boneFaces),starts=ctx.starts;ctx.midline=midline;
    const baselinePromise=pc>8?fitHexParallel(boneVerts,midline,0,8,boneFaces).then(base=>({base}),error=>({error})):null;
    const cores=Math.max(1,Math.min(starts.length,(os.cpus().length||2))),chunks=Array.from({length:cores},()=>[]);
    starts.forEach((start,i)=>chunks[i%cores].push(start));
    const runChunk=chunk=>new Promise((resolve,reject)=>{
      const worker=new wt.Worker(__filename,{workerData:{mode:'solveStarts',boneVerts,midline,starts:chunk,pointCount:pc,boneFaces}});
      let out=null;worker.on('message',msg=>{out=msg;});worker.on('error',reject);
      worker.on('exit',code=>{if(code!==0)reject(new Error('worker exit '+code));else resolve(out);});
    });
    const results=await Promise.all(chunks.map(runChunk));let best=null;
    for(const result of results)if(result&&result.best)best=chooseCandidate(best,result.best);
    if(pc>8){
      const baseline=await baselinePromise;if(baseline.error)throw baseline.error;
      const baseTopo=topoFor(baseline.base,midline),baseVol=hexVolume(baseline.base,baseTopo.tris);
      let fallback=null;
      try{const fallbackPts=extendBaselinePoints(baseline.base,pc,midline,ctx.allCons),T=topoFor(fallbackPts,midline);fallback={pts:fallbackPts,vol:hexVolume(fallbackPts,T.tris),ok:withinProximityLimit(fallbackPts,ctx.proximityLimit)&&!isDegenerate(fallbackPts,ctx.minVol,T.tris)&&maxViolation(fallbackPts,ctx.allCons,T.tris)<=1e-5};best=chooseCandidate(best,solveFrom(fallbackPts,ctx));}catch(e){}
      best=best&&best.ok&&best.vol<=baseVol+Math.max(1e-12,baseVol*1e-8)?best:(fallback||best);
    }
    if(!best?.ok)throw new Error(`No contained ${pc}-point fit was found.`);
    for(let round=0;round<3;round++){
      const before=best.vol,trials=makeExplorationStarts(best,ctx);
      const explored=await Promise.all(trials.map(start=>runChunk([start])));
      for(const result of explored)if(result?.best)best=chooseCandidate(best,result.best);
      if(best.vol>=before-1e-9)break;
    }
    return finalizeBest(best,midline,paddingPct,ctx.proximityLimit);
  }

  const W = (typeof module !== 'undefined' && module.exports) ? require('./skeleton_fit_flesh_wrap.js') : SkeletonFitFleshWrap;
  const api = { fitHex: W.sync(fitHex), fitHexParallel: W.later(fitHexParallel), HEX_SEAM, normalizePointCount };

  if (typeof require !== 'undefined') {
    try {
      const wt = require('worker_threads');
      if (wt && !wt.isMainThread && wt.workerData?.mode === 'fitSurface') {
        const { boneVerts, midline, paddingPct, pointCount, boneFaces, seed, attempts } = wt.workerData;
        try {
          const points = fitHex(boneVerts, midline, paddingPct, pointCount, boneFaces, seed, attempts);
          wt.parentPort.postMessage({ points });
        } catch (error) { wt.parentPort.postMessage({ error: String(error && error.message || error) }); }
      } else if (wt && !wt.isMainThread && wt.workerData && wt.workerData.mode === 'solveStarts') {
        const { boneVerts, midline, starts, pointCount, boneFaces } = wt.workerData;
        const ctx = buildCtx(boneVerts, midline, pointCount, boneFaces); ctx.midline = midline;
        let best = null; for (const s of starts) best = chooseCandidate(best, solveFrom(s, ctx));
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
        const pts = await SkeletonFitFleshFit.fitHexParallel(verts, midline, paddingPct, pointCount, input.faces);
        process.stdout.write(JSON.stringify({ ok: true, points: pts }));
      } catch (e) { process.stdout.write(JSON.stringify({ ok: false, error: String(e && e.message || e) })); process.exit(1); }
    });
  })();
}
