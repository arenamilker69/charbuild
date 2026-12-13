'use strict';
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
  function hexVolume(pts) {
    const c = centroidOf(pts);
    let vol = 0;
    for (let t=0; t<HEX_TRIS.length; t++) {
      const f=HEX_TRIS[t], a=pts[f[0]], b=pts[f[1]], d=pts[f[2]];
      const ax=a[0]-c[0],ay=a[1]-c[1],az=a[2]-c[2];
      const bx=b[0]-c[0],by=b[1]-c[1],bz=b[2]-c[2];
      const dx=d[0]-c[0],dy=d[1]-c[1],dz=d[2]-c[2];
      vol += Math.abs(ax*(by*dz-bz*dy)+ay*(bz*dx-bx*dz)+az*(bx*dy-by*dx)) / 6;
    }
    return vol;
  }
  function isDegenerate(pts, minVol) {
    const c = centroidOf(pts);
    let vol = 0, sign = 0;
    for (let t=0; t<HEX_TRIS.length; t++) {
      const f=HEX_TRIS[t], a=pts[f[0]], b=pts[f[1]], d=pts[f[2]];
      const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2];
      const vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
      let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
      const nlen=Math.hypot(nx,ny,nz);
      if (nlen < 1e-9) return true;
      const ax=a[0]-c[0],ay=a[1]-c[1],az=a[2]-c[2];
      const bx=b[0]-c[0],by=b[1]-c[1],bz=b[2]-c[2];
      const dx=d[0]-c[0],dy=d[1]-c[1],dz=d[2]-c[2];
      const sv = ax*(by*dz-bz*dy)+ay*(bz*dx-bx*dz)+az*(bx*dy-by*dx);
      vol += Math.abs(sv) / 6;
      if (Math.abs(sv) < 1e-12) return true;
      const s = sv > 0 ? 1 : -1;
      if (sign === 0) sign = s; else if (s !== sign) return true;
      nx/=nlen; ny/=nlen; nz/=nlen;
      let dd=nx*a[0]+ny*a[1]+nz*a[2];
      const cdist = nx*c[0]+ny*c[1]+nz*c[2]-dd;
      if (Math.abs(cdist) < 1e-7) return true;
      if (cdist > 0){ nx=-nx; ny=-ny; nz=-nz; dd=-dd; }
      for (let i=0;i<8;i++) {
        if (f[0]===i||f[1]===i||f[2]===i) continue;
        if (nx*pts[i][0]+ny*pts[i][1]+nz*pts[i][2]-dd > 1e-4) return true;
      }
    }
    if (minVol && vol < minVol) return true;
    return vol < 1e-12;
  }
  function containsAll(pts, affected, cons, idx, cand) {
    const old=pts[idx]; pts[idx]=cand;
    const c=centroidOf(pts);
    let ok=true;
    for (let k=0;k<affected.length && ok;k++) {
      const f=HEX_TRIS[affected[k]], a=pts[f[0]], b=pts[f[1]], d=pts[f[2]];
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
  function cornerInward(pts, idx) {
    const c = centroidOf(pts);
    const n = [0,0,0];
    for (const q of HEX_QUADS) {
      if (q.indexOf(idx) === -1) continue;
      const a=pts[q[0]], b=pts[q[1]], d=pts[q[2]];
      const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2];
      const vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
      let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
      const len=Math.hypot(nx,ny,nz)||1; nx/=len; ny/=len; nz/=len;
      let dd=nx*a[0]+ny*a[1]+nz*a[2];
      if (nx*c[0]+ny*c[1]+nz*c[2]-dd > 0){ nx=-nx; ny=-ny; nz=-nz; }
      n[0]-=nx; n[1]-=ny; n[2]-=nz;
    }
    return n;
  }
  function shrinkPoint(pts, affected, cons, idx, midline, passes, minVol) {
    const seam = midline && HEX_SEAM.has(idx);
    const startPt = pts[idx].slice();
    let bestPt = startPt.slice();
    let bestVol = hexVolume(pts);
    for (let pass = 0; pass < passes; pass++) {
      const c = centroidOf(pts);
      const p = pts[idx];
      const toC = [c[0]-p[0], c[1]-p[1], c[2]-p[2]];
      const step = Math.hypot(toC[0],toC[1],toC[2]) || 0.01;
      const dirs = [];
      dirs.push(toC);
      dirs.push(cornerInward(pts, idx));
      const adj = new Set();
      for (const q of HEX_QUADS) {
        const pos = q.indexOf(idx); if (pos === -1) continue;
        adj.add(q[(pos+1)%4]); adj.add(q[(pos+3)%4]);
      }
      for (const j of adj) dirs.push([pts[j][0]-p[0], pts[j][1]-p[1], pts[j][2]-p[2]]);
      for (let j=0;j<8;j++) if (j!==idx && !adj.has(j)) dirs.push([pts[j][0]-p[0], pts[j][1]-p[1], pts[j][2]-p[2]]);
      for (let ax=0; ax<3; ax++) {
        if (seam && ax === 0) continue;
        const d1=[0,0,0]; d1[ax]=step; dirs.push(d1);
        const d2=[0,0,0]; d2[ax]=-step; dirs.push(d2);
      }
      let moved = false;
      for (const dir of dirs) {
        let d = dir.slice();
        if (seam) d[0] = 0;
        const dl = Math.hypot(d[0],d[1],d[2]);
        if (dl < 1e-9) continue;
        d = [d[0]/dl*step, d[1]/dl*step, d[2]/dl*step];
        const test = [p[0]+d[0]*0.01, p[1]+d[1]*0.01, p[2]+d[2]*0.01];
        if (seam) test[0]=0;
        if (!containsAll(pts,affected,cons,idx,test)) continue;
        let lo2=0, hi2=4;
        for (let it=0; it<12; it++) {
          const mid=(lo2+hi2)/2;
          const cand=[p[0]+d[0]*mid, p[1]+d[1]*mid, p[2]+d[2]*mid];
          if (seam) cand[0]=0;
          if (containsAll(pts,affected,cons,idx,cand)) lo2=mid; else hi2=mid;
        }
        const cand=[p[0]+d[0]*lo2, p[1]+d[1]*lo2, p[2]+d[2]*lo2];
        if (seam) cand[0]=0;
        pts[idx]=cand;
        const vol = hexVolume(pts);
        const deg = isDegenerate(pts, minVol);
        pts[idx]=p;
        if (!deg && vol < bestVol - 1e-12) { bestVol = vol; bestPt = cand; moved = true; }
      }
      pts[idx] = bestPt;
      if (!moved) break;
    }
    pts[idx] = bestPt;
    return Math.abs(bestPt[0]-startPt[0])+Math.abs(bestPt[1]-startPt[1])+Math.abs(bestPt[2]-startPt[2]) > 1e-6;
  }
  function maxViolation(pts, cons) {
    const c = centroidOf(pts);
    let worst = 0;
    for (let vi=0; vi<cons.length; vi++) {
      const v=cons[vi];
      for (let t=0; t<HEX_TRIS.length; t++) {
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
    return worst;
  }
  function uniformExpand(pts, scale, midline) {
    const c = centroidOf(pts);
    return pts.map((p,i) => {
      if (midline && HEX_SEAM.has(i)) return [0, c[1]+(p[1]-c[1])*scale, c[2]+(p[2]-c[2])*scale];
      return [c[0]+(p[0]-c[0])*scale, c[1]+(p[1]-c[1])*scale, c[2]+(p[2]-c[2])*scale];
    });
  }
  function uniformShrinkToFit(pts, cons, midline, minVol) {
    if (maxViolation(pts, cons) > 1e-5 || isDegenerate(pts, minVol)) return false;
    let lo = 0.2, hi = 1.0, best = null;
    for (let it=0; it<22; it++) {
      const mid = (lo+hi)/2;
      const cand = uniformExpand(pts, mid, midline);
      if (!isDegenerate(cand, minVol) && maxViolation(cand, cons) <= 1e-5) { hi=mid; best=cand; }
      else lo=mid;
    }
    if (!best || hexVolume(best) >= hexVolume(pts) - 1e-12) return false;
    for (let i=0;i<8;i++) pts[i]=best[i];
    return true;
  }
  function repairContainment(pts, allCons, midline, locked) {
    const margin = 1e-5;
    for (let pass = 0; pass < 40; pass++) {
      const c = centroidOf(pts);
      let anyBad = false;
      for (let t = 0; t < HEX_TRIS.length; t++) {
        const f=HEX_TRIS[t], a=pts[f[0]], b=pts[f[1]], d=pts[f[2]];
        const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2];
        const vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
        let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
        const len=Math.hypot(nx,ny,nz); if(len<1e-12) continue;
        nx/=len; ny/=len; nz/=len;
        let dd=nx*a[0]+ny*a[1]+nz*a[2];
        if (nx*c[0]+ny*c[1]+nz*c[2]-dd > 0){ nx=-nx; ny=-ny; nz=-nz; dd=-dd; }
        let worst = margin;
        for (let vi=0; vi<allCons.length; vi++) {
          const v=allCons[vi];
          const dist = nx*v[0]+ny*v[1]+nz*v[2]-dd;
          if (dist > worst) worst = dist;
        }
        if (worst <= margin) continue;
        anyBad = true;
        const push = worst - margin + 0.001;
        const movable = f.filter(pi => !locked || !locked.has(pi));
        const targets = movable.length ? movable : f;
        let bestPi = -1, bestVol = Infinity, bestPt = null;
        for (const pi of targets) {
          const old = pts[pi].slice();
          const cand = [old[0]+nx*push, old[1]+ny*push, old[2]+nz*push];
          if (midline && HEX_SEAM.has(pi)) cand[0]=0;
          pts[pi] = cand;
          const vol = hexVolume(pts);
          const bad = isDegenerate(pts);
          pts[pi] = old;
          if (!bad && vol < bestVol) { bestVol=vol; bestPi=pi; bestPt=cand; }
        }
        const oldAll = targets.map(pi => pts[pi].slice());
        for (let k=0;k<targets.length;k++) {
          const pi=targets[k], o=oldAll[k];
          pts[pi] = [o[0]+nx*push, o[1]+ny*push, o[2]+nz*push];
          if (midline && HEX_SEAM.has(pi)) pts[pi][0]=0;
        }
        const volAll = hexVolume(pts);
        const allBad = isDegenerate(pts);
        for (let k=0;k<targets.length;k++) pts[targets[k]] = oldAll[k];
        if (!allBad && volAll < bestVol) {
          for (let k=0;k<targets.length;k++) {
            const pi=targets[k], o=oldAll[k];
            pts[pi] = [o[0]+nx*push, o[1]+ny*push, o[2]+nz*push];
            if (midline && HEX_SEAM.has(pi)) pts[pi][0]=0;
          }
        } else if (bestPi >= 0) {
          pts[bestPi] = bestPt;
        } else if (!allBad) {
          for (let k=0;k<targets.length;k++) {
            const pi=targets[k], o=oldAll[k];
            pts[pi] = [o[0]+nx*push, o[1]+ny*push, o[2]+nz*push];
            if (midline && HEX_SEAM.has(pi)) pts[pi][0]=0;
          }
        } else {
          for (const pi of targets) {
            const old = pts[pi].slice();
            const cand = [old[0]+nx*push, old[1]+ny*push, old[2]+nz*push];
            if (midline && HEX_SEAM.has(pi)) cand[0]=0;
            pts[pi] = cand;
            if (!isDegenerate(pts)) { break; }
            pts[pi] = old;
          }
        }
      }
      if (!anyBad) { if (!isDegenerate(pts)) return; }
    }
    if (maxViolation(pts, allCons) > 1e-5 || isDegenerate(pts)) {
      let hi = 1;
      for (let g=0; g<30; g++) {
        const cand = uniformExpand(pts, hi, midline);
        if (!isDegenerate(cand) && maxViolation(cand, allCons) <= 1e-5) {
          let lo2=1, hi2=hi;
          for (let it=0; it<24; it++) { const mv=(lo2+hi2)/2; const c2=uniformExpand(pts,mv,midline); if (!isDegenerate(c2) && maxViolation(c2,allCons)<=1e-5) hi2=mv; else lo2=mv; }
          const best = uniformExpand(pts, hi2, midline);
          for(let i=0;i<8;i++) pts[i]=best[i];
          return;
        }
        hi *= 1.4; if (hi > 200) break;
      }
    }
  }
  function tryJointMove(pts, indices, cons, midline, dir, maxStep, minVol) {
    const before = indices.map(i => pts[i].slice());
    const baseVol = hexVolume(pts);
    let d = dir.slice();
    const dl = Math.hypot(d[0],d[1],d[2]);
    if (dl < 1e-12) return false;
    d = [d[0]/dl*maxStep, d[1]/dl*maxStep, d[2]/dl*maxStep];
    const perPt = indices.map(i => { const dd=d.slice(); if (midline && HEX_SEAM.has(i)) dd[0]=0; return dd; });
    const testOk = () => {
      const c = centroidOf(pts);
      for (let t=0;t<HEX_TRIS.length;t++) {
        const f=HEX_TRIS[t], a=pts[f[0]], b=pts[f[1]], dv=pts[f[2]];
        const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2], vx=dv[0]-a[0],vy=dv[1]-a[1],vz=dv[2]-a[2];
        let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
        const len=Math.hypot(nx,ny,nz); if (len<1e-12) return false;
        nx/=len; ny/=len; nz/=len;
        let pd=nx*a[0]+ny*a[1]+nz*a[2];
        if (nx*c[0]+ny*c[1]+nz*c[2]-pd > 0){ nx=-nx; ny=-ny; nz=-nz; pd=-pd; }
        for (let i=0;i<cons.length;i++) { const v=cons[i]; if (nx*v[0]+ny*v[1]+nz*v[2]-pd > 1e-5) return false; }
      }
      return true;
    };
    for (let k=0;k<indices.length;k++) pts[indices[k]] = [before[k][0]+perPt[k][0]*0.002, before[k][1]+perPt[k][1]*0.002, before[k][2]+perPt[k][2]*0.002];
    if (!testOk()) { for (let k=0;k<indices.length;k++) pts[indices[k]]=before[k]; return false; }
    let lo=0, hi=1;
    for (let g=0; g<5; g++) { for (let k=0;k<indices.length;k++) pts[indices[k]]=[before[k][0]+perPt[k][0]*hi*2, before[k][1]+perPt[k][1]*hi*2, before[k][2]+perPt[k][2]*hi*2]; if (testOk()) hi*=2; else break; }
    for (let it=0; it<14; it++) { const mid=(lo+hi)/2; for (let k=0;k<indices.length;k++) pts[indices[k]]=[before[k][0]+perPt[k][0]*mid, before[k][1]+perPt[k][1]*mid, before[k][2]+perPt[k][2]*mid]; if (testOk()) lo=mid; else hi=mid; }
    for (let k=0;k<indices.length;k++) pts[indices[k]] = [before[k][0]+perPt[k][0]*lo, before[k][1]+perPt[k][1]*lo, before[k][2]+perPt[k][2]*lo];
    if (!isDegenerate(pts, minVol) && hexVolume(pts) < baseVol - 1e-12) return true;
    for (let k=0;k<indices.length;k++) pts[indices[k]]=before[k];
    return false;
  }
  function jointPass(pts, cons, midline, minVol) {
    let moved = false;
    const c = centroidOf(pts);
    for (const q of HEX_QUADS) {
      const fc = [0,0,0]; for (const i of q) { fc[0]+=pts[i][0]; fc[1]+=pts[i][1]; fc[2]+=pts[i][2]; }
      fc[0]/=4; fc[1]/=4; fc[2]/=4;
      const a=pts[q[0]], b=pts[q[1]], dv=pts[q[2]];
      const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2], vx=dv[0]-a[0],vy=dv[1]-a[1],vz=dv[2]-a[2];
      let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
      const len=Math.hypot(nx,ny,nz)||1; nx/=len; ny/=len; nz/=len;
      let pd=nx*a[0]+ny*a[1]+nz*a[2];
      if (nx*c[0]+ny*c[1]+nz*c[2]-pd > 0){ nx=-nx; ny=-ny; nz=-nz; }
      const toC = [c[0]-fc[0], c[1]-fc[1], c[2]-fc[2]];
      const step = Math.max(Math.hypot(toC[0],toC[1],toC[2]), 0.01);
      if (tryJointMove(pts, q, cons, midline, [-nx,-ny,-nz], step*2, minVol)) moved=true;
      if (tryJointMove(pts, q, cons, midline, toC, step*2, minVol)) moved=true;
    }
    const edges = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
    for (const e of edges) {
      const em=[(pts[e[0]][0]+pts[e[1]][0])/2,(pts[e[0]][1]+pts[e[1]][1])/2,(pts[e[0]][2]+pts[e[1]][2])/2];
      const toC=[c[0]-em[0],c[1]-em[1],c[2]-em[2]];
      if (tryJointMove(pts, e, cons, midline, toC, Math.max(Math.hypot(toC[0],toC[1],toC[2]),0.01)*2, minVol)) moved=true;
    }
    return moved;
  }

  function pcaAxes(verts) {
    let mx=0,my=0,mz=0; for(const v of verts){mx+=v[0];my+=v[1];mz+=v[2];}
    const n=verts.length||1; mx/=n; my/=n; mz/=n;
    let xx=0,xy=0,xz=0,yy=0,yz=0,zz=0;
    for(const v of verts){ const dx=v[0]-mx,dy=v[1]-my,dz=v[2]-mz; xx+=dx*dx; xy+=dx*dy; xz+=dx*dz; yy+=dy*dy; yz+=dy*dz; zz+=dz*dz; }
    xx/=n; xy/=n; xz/=n; yy/=n; yz/=n; zz/=n;
    let a=[[xx,xy,xz],[xy,yy,yz],[xz,yz,zz]];
    let vv=[[1,0,0],[0,1,0],[0,0,1]];
    for(let it=0;it<24;it++){
      let p=0,q=1,maxv=Math.abs(a[0][1]);
      if(Math.abs(a[0][2])>maxv){maxv=Math.abs(a[0][2]);p=0;q=2;}
      if(Math.abs(a[1][2])>maxv){maxv=Math.abs(a[1][2]);p=1;q=2;}
      if(maxv<1e-12) break;
      const phi=0.5*Math.atan2(2*a[p][q], a[q][q]-a[p][p]);
      const cs=Math.cos(phi), sn=Math.sin(phi);
      for(let i=0;i<3;i++){ if(i===p||i===q) continue; const aip=a[i][p],aiq=a[i][q]; a[i][p]=cs*aip-sn*aiq; a[p][i]=a[i][p]; a[i][q]=sn*aip+cs*aiq; a[q][i]=a[i][q]; }
      const app=a[p][p],aqq=a[q][q],apq=a[p][q];
      a[p][p]=cs*cs*app-2*sn*cs*apq+sn*sn*aqq; a[q][q]=sn*sn*app+2*sn*cs*apq+cs*cs*aqq; a[p][q]=0; a[q][p]=0;
      for(let i=0;i<3;i++){ const vip=vv[i][p],viq=vv[i][q]; vv[i][p]=cs*vip-sn*viq; vv[i][q]=sn*vip+cs*viq; }
    }
    const axes=[0,1,2].map(i=>({val:a[i][i], ax:[vv[0][i],vv[1][i],vv[2][i]]}));
    axes.sort((A,B)=>B.val-A.val);
    return axes.map(x=>x.ax);
  }
  function obbStart(cons, axes) {
    const mins=[Infinity,Infinity,Infinity], maxs=[-Infinity,-Infinity,-Infinity];
    for (const v of cons) for (let k=0;k<3;k++){ const d=v[0]*axes[k][0]+v[1]*axes[k][1]+v[2]*axes[k][2]; if(d<mins[k])mins[k]=d; if(d>maxs[k])maxs[k]=d; }
    for (let i=0;i<3;i++) if (maxs[i]-mins[i]<1e-4){ mins[i]-=0.01; maxs[i]+=0.01; }
    const bit = (a,b,c) => (a?1:0) | (b?2:0) | (c?4:0);
    const order = [bit(0,0,0), bit(1,0,0), bit(1,1,0), bit(0,1,0), bit(0,0,1), bit(1,0,1), bit(1,1,1), bit(0,1,1)];
    return order.map(mask => {
      const p=[0,0,0];
      for (let k=0;k<3;k++){ const val=(mask&(1<<k))?maxs[k]:mins[k]; p[0]+=axes[k][0]*val; p[1]+=axes[k][1]*val; p[2]+=axes[k][2]*val; }
      return p;
    });
  }
  function buildCtx(boneVerts, midline) {
    const allCons = midline ? boneVerts.map(v => [Math.abs(v[0]), v[1], v[2]]) : boneVerts;
    const baseCons = allCons.length > 900 ? sampleVerts(allCons, 900) : allCons.slice();
    for (let ax=0; ax<3; ax++) {
      let lo=0, hi=0;
      for (let i=1;i<allCons.length;i++){ if(allCons[i][ax]<allCons[lo][ax]) lo=i; if(allCons[i][ax]>allCons[hi][ax]) hi=i; }
      baseCons.push(allCons[lo], allCons[hi]);
    }
    const min=[Infinity,Infinity,Infinity], max=[-Infinity,-Infinity,-Infinity];
    for (const v of allCons) for (let i=0;i<3;i++){ if(v[i]<min[i])min[i]=v[i]; if(v[i]>max[i])max[i]=v[i]; }
    for (let i=0;i<3;i++) if (max[i]-min[i]<1e-4){ min[i]-=0.01; max[i]+=0.01; }
    if (midline) min[0] = 0;
    const aabbVol = Math.max(1e-12, (max[0]-min[0])*(max[1]-min[1])*(max[2]-min[2]));
    const aabbPts = [[min[0],min[1],min[2]],[max[0],min[1],min[2]],[max[0],max[1],min[2]],[min[0],max[1],min[2]],[min[0],min[1],max[2]],[max[0],min[1],max[2]],[max[0],max[1],max[2]],[min[0],max[1],max[2]]];
    const minVol = aabbVol * 0.10;
    const cMid = [(min[0]+max[0])/2,(min[1]+max[1])/2,(min[2]+max[2])/2];
    const jitters = midline ? [0.06, 0.12, 0.20, 0.30] : [0.05, 0.10, 0.16, 0.24, 0.32];
    const starts = [aabbPts];
    for (const t of jitters) {
      starts.push(aabbPts.map((p,i) => {
        const out = [cMid[0]+(p[0]-cMid[0])*(1-t), cMid[1]+(p[1]-cMid[1])*(1-t), cMid[2]+(p[2]-cMid[2])*(1-t)];
        if (midline && HEX_SEAM.has(i)) out[0]=0;
        return out;
      }));
    }
    const axes = pcaAxes(allCons);
    const axisSets = [[axes[0],axes[1],axes[2]],[axes[1],axes[2],axes[0]],[axes[2],axes[0],axes[1]]];
    for (const axSet of axisSets) {
      let obb = obbStart(allCons, axSet);
      if (midline) obb = obb.map((p,i) => { const o=p.slice(); if (HEX_SEAM.has(i)) o[0]=0; return o; });
      starts.push(obb);
    }
    return { allCons, baseCons, minVol, aabbPts, starts };
  }

  function solveFrom(startPts, ctx) {
    const { allCons, baseCons, minVol, aabbPts, midline } = ctx;
    const order = [0,4,3,7,1,5,2,6];
    const runPass = (target, cset, n, jp) => {
      for (let pass=0; pass<n; pass++) {
        let moved=false;
        for (const i of order) { if (shrinkPoint(target, HEX_AFFECTED[i], cset, i, midline, 2)) moved=true; }
        if (jp && pass % 3 === 0) { const jc = cset.length > 1000 ? sampleVerts(cset, 1000) : cset; if (jointPass(target, jc, midline, minVol)) moved=true; }
        if (!moved) break;
      }
    };
    const pts = startPts.map(p=>p.slice());
    let cons = baseCons.slice();
    if (midline) for (const i of HEX_SEAM) pts[i][0]=0;
    const shrinkAll = (n, jp) => { runPass(pts, cons, n, jp); uniformShrinkToFit(pts, cons, midline, minVol); runPass(pts, cons, Math.max(2, n-2), jp); };
    shrinkAll(10, true);
    repairContainment(pts, allCons, midline);
    for (let round=0; round<3; round++) {
      const viol = []; const cc = centroidOf(pts);
      for (let t=0;t<HEX_TRIS.length;t++) {
        const f=HEX_TRIS[t], a=pts[f[0]], b=pts[f[1]], d=pts[f[2]];
        const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2], vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
        let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx; const len=Math.hypot(nx,ny,nz); if(len<1e-12) continue;
        nx/=len; ny/=len; nz/=len; let dd=nx*a[0]+ny*a[1]+nz*a[2];
        if (nx*cc[0]+ny*cc[1]+nz*cc[2]-dd > 0){ nx=-nx; ny=-ny; nz=-nz; dd=-dd; }
        for (let vi=0; vi<allCons.length; vi++) { const vv=allCons[vi]; if (nx*vv[0]+ny*vv[1]+nz*vv[2]-dd > 1e-5) viol.push(vv); }
      }
      if (viol.length === 0) break;
      for (const v of viol) cons.push(v);
      if (cons.length > 3000) cons = sampleVerts(cons, 2000).concat(viol.slice(-300));
      repairContainment(pts, allCons, midline); shrinkAll(6, true); repairContainment(pts, allCons, midline);
    }
    let bestLocal = pts.map(p=>p.slice());
    let bestVol = hexVolume(bestLocal);
    const accept = (cand) => {
      repairContainment(cand, cons, midline);
      uniformShrinkToFit(cand, cons, midline, minVol);
      runPass(cand, cons, 4, false);
      repairContainment(cand, allCons, midline);
      uniformShrinkToFit(cand, cons, midline, minVol);
      const v = hexVolume(cand);
      if (v < bestVol - 1e-9 && !isDegenerate(cand, minVol) && maxViolation(cand, allCons) <= 1e-4) { bestLocal = cand.map(pp=>pp.slice()); bestVol = v; for (let i=0;i<8;i++) pts[i]=bestLocal[i]; return true; }
      return false;
    };
    for (let round=0; round<2; round++) {
      for (let attempt=0; attempt<8; attempt++) {
        const idx = (attempt + round*3) % 8;
        const cc = centroidOf(bestLocal), p = bestLocal[idx];
        const toC = [cc[0]-p[0], cc[1]-p[1], cc[2]-p[2]];
        const tl = Math.hypot(toC[0],toC[1],toC[2]) || 0.01;
        const dom = [0,1,2].sort((a,b)=>Math.abs(toC[b])-Math.abs(toC[a]));
        const axisDir = [0,0,0]; axisDir[dom[0]] = toC[dom[0]];
        for (const dir of [toC, axisDir]) {
          const dl = Math.hypot(dir[0],dir[1],dir[2]) || 0.01;
          for (const sc of [0.04, 0.10, 0.22, 0.40]) {
            const cand = bestLocal.map(q=>q.slice());
            cand[idx] = [p[0]+dir[0]/dl*tl*sc, p[1]+dir[1]/dl*tl*sc, p[2]+dir[2]/dl*tl*sc];
            if (midline && HEX_SEAM.has(idx)) cand[idx][0]=0;
            const locked = new Set([idx]);
            repairContainment(cand, cons, midline, locked); repairContainment(cand, allCons, midline, locked);
            for (let pass=0; pass<4; pass++) { let moved=false; for (const i of order) { if (i===idx) continue; if (shrinkPoint(cand, HEX_AFFECTED[i], cons, i, midline, 1, minVol)) moved=true; } if (!moved) break; }
            accept(cand);
          }
        }
      }
    }
    const preFinal = pts.map(p=>p.slice());
    runPass(pts, cons, 6, true); repairContainment(pts, allCons, midline);
    uniformShrinkToFit(pts, cons, midline, minVol);
    runPass(pts, cons, 4, true); repairContainment(pts, allCons, midline);
    if (isDegenerate(pts, minVol) || maxViolation(pts, allCons) > 1e-3) { for (let i=0;i<8;i++) pts[i]=preFinal[i]; repairContainment(pts, allCons, midline); }
    if (isDegenerate(pts, minVol) || maxViolation(pts, allCons) > 1e-3) { for (let i=0;i<8;i++) pts[i]=aabbPts[i]; }
    return { pts, vol: hexVolume(pts), ok: maxViolation(pts, allCons) <= 1e-3 && !isDegenerate(pts, minVol) };
  }

  function finalizeBest(best, midline, paddingPct) {
    const pts = best.pts;
    const c = centroidOf(pts);
    const s = 1 + (Number(paddingPct)||0)/100;
    return pts.map((p,i) => {
      const out = [c[0]+(p[0]-c[0])*s, c[1]+(p[1]-c[1])*s, c[2]+(p[2]-c[2])*s];
      if (midline && HEX_SEAM.has(i)) out[0] = 0;
      return out;
    });
  }

  function fitHex(boneVerts, midline, paddingPct) {
    const ctx = buildCtx(boneVerts, midline);
    ctx.midline = midline;
    let best = null;
    for (const s of ctx.starts) {
      const cand = solveFrom(s, ctx);
      if (!best || (cand.ok && cand.vol < best.vol - 1e-9)) best = cand;
    }
    return finalizeBest(best, midline, paddingPct);
  }

  async function fitHexParallel(boneVerts, midline, paddingPct) {
    const wt = (() => { try { return require('worker_threads'); } catch (e) { return null; } })();
    const os = (() => { try { return require('os'); } catch (e) { return null; } })();
    if (!wt || !os || !wt.isMainThread) return fitHex(boneVerts, midline, paddingPct);
    const ctx = buildCtx(boneVerts, midline);
    const starts = ctx.starts;
    const cores = Math.max(1, Math.min(starts.length, (os.cpus().length || 2)));
    const chunks = Array.from({length: cores}, () => []);
    starts.forEach((s, i) => chunks[i % cores].push(s));
    const runChunk = (chunk) => new Promise((resolve, reject) => {
      const worker = new wt.Worker(__filename, {
        workerData: { mode: 'solveStarts', boneVerts, midline, starts: chunk }
      });
      let out = null;
      worker.on('message', (msg) => { out = msg; });
      worker.on('error', reject);
      worker.on('exit', (code) => { if (code !== 0) reject(new Error('worker exit ' + code)); else resolve(out); });
    });
    const results = await Promise.all(chunks.map(runChunk));
    let best = null;
    for (const r of results) {
      if (!r || !r.best) continue;
      if (!best || (r.best.ok && r.best.vol < best.vol - 1e-9)) best = r.best;
    }
    if (!best) return fitHex(boneVerts, midline, paddingPct);
    return finalizeBest(best, midline, paddingPct);
  }

  const api = { fitHex, fitHexParallel, HEX_SEAM };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (typeof module !== 'undefined') {
    module.exports = api;
  }
  // Node worker entry
  if (typeof require !== 'undefined') {
    try {
      const wt = require('worker_threads');
      if (wt && !wt.isMainThread && wt.workerData && wt.workerData.mode === 'solveStarts') {
        const { boneVerts, midline, starts } = wt.workerData;
        const ctx = buildCtx(boneVerts, midline);
        ctx.midline = midline;
        let best = null;
        for (const s of starts) {
          const cand = solveFrom(s, ctx);
          if (!best || (cand.ok && cand.vol < best.vol - 1e-9)) best = cand;
        }
        wt.parentPort.postMessage({ best });
      }
    } catch (e) { /* browser/no worker_threads */ }
  }

  return api;
})();

if (typeof module !== 'undefined') module.exports = SkeletonFitFleshFit;
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) {
  (async () => {
    const arg = process.argv[2];
    if (arg !== '--solve') return;
    try {
      const wt = require('worker_threads');
      if (wt && !wt.isMainThread) return;
    } catch (e) {}
    let buf = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', chunk => { buf += chunk; });
    process.stdin.on('end', async () => {
      try {
        const input = JSON.parse(buf);
        const verts = input.verts || input.boneVerts;
        const midline = Boolean(input.midline);
        const paddingPct = Number(input.paddingPct) || 0;
        const pts = await SkeletonFitFleshFit.fitHexParallel(verts, midline, paddingPct);
        process.stdout.write(JSON.stringify({ ok: true, points: pts }));
      } catch (e) {
        process.stdout.write(JSON.stringify({ ok: false, error: String(e && e.message || e) }));
        process.exit(1);
      }
    });
  })();
}

