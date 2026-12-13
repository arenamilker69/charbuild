'use strict';
const SkeletonFitFleshGeom = (() => {
  const HEX_QUADS = [[0,1,2,3],[4,7,6,5],[0,4,5,1],[3,2,6,7],[0,3,7,4],[1,5,6,2]];
  const HEX_TRIS = [];
  for (const q of HEX_QUADS) { HEX_TRIS.push([q[0],q[1],q[2]],[q[0],q[2],q[3]]); }
  const HEX_AFFECTED = Array.from({length:8}, () => []);
  for (let t=0;t<HEX_TRIS.length;t++) for (const p of HEX_TRIS[t]) { if (!HEX_AFFECTED[p].includes(t)) HEX_AFFECTED[p].push(t); }
  const HEX_SEAM = new Set([0,3,4,7]);
  function normalizePointCount(n) { const v = Number(n); if (!Number.isFinite(v)) return 8; return Math.max(4, Math.floor(v)); }
  function sampleVerts(verts, maxN) {
    if (verts.length <= maxN) return verts;
    const step = Math.ceil(verts.length / maxN);
    const out = []; for (let i = 0; i < verts.length; i += step) out.push(verts[i]); return out;
  }
  function centroidOf(pts) { const c=[0,0,0]; for (const p of pts) { c[0]+=p[0]; c[1]+=p[1]; c[2]+=p[2]; } const n=pts.length||1; return [c[0]/n,c[1]/n,c[2]/n]; }
  function hexVolume(pts, tris) {
    const T = tris || HEX_TRIS; const c = centroidOf(pts); let vol = 0;
    for (let t=0; t<T.length; t++) {
      const f=T[t], a=pts[f[0]], b=pts[f[1]], d=pts[f[2]];
      const ax=a[0]-c[0],ay=a[1]-c[1],az=a[2]-c[2];
      const bx=b[0]-c[0],by=b[1]-c[1],bz=b[2]-c[2];
      const dx=d[0]-c[0],dy=d[1]-c[1],dz=d[2]-c[2];
      vol += Math.abs(ax*(by*dz-bz*dy)+ay*(bz*dx-bx*dz)+az*(bx*dy-by*dx)) / 6;
    }
    return vol;
  }
  function isDegenerate(pts, minVol, tris) {
    const T = tris || HEX_TRIS; const c = centroidOf(pts); let vol = 0, sign = 0;
    for (let t=0; t<T.length; t++) {
      const f=T[t], a=pts[f[0]], b=pts[f[1]], d=pts[f[2]];
      const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2];
      const vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
      let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
      const nlen=Math.hypot(nx,ny,nz); if (nlen < 1e-9) return true;
      const ax=a[0]-c[0],ay=a[1]-c[1],az=a[2]-c[2];
      const bx=b[0]-c[0],by=b[1]-c[1],bz=b[2]-c[2];
      const dx=d[0]-c[0],dy=d[1]-c[1],dz=d[2]-c[2];
      const sv = ax*(by*dz-bz*dy)+ay*(bz*dx-bx*dz)+az*(bx*dy-by*dx);
      vol += Math.abs(sv) / 6;
      if (Math.abs(sv) < 1e-12) return true;
      const s = sv > 0 ? 1 : -1; if (sign === 0) sign = s; else if (s !== sign) return true;
      nx/=nlen; ny/=nlen; nz/=nlen;
      let dd=nx*a[0]+ny*a[1]+nz*a[2];
      const cdist = nx*c[0]+ny*c[1]+nz*c[2]-dd;
      if (Math.abs(cdist) < 1e-7) return true;
      if (cdist > 0){ nx=-nx; ny=-ny; nz=-nz; dd=-dd; }
      for (let i=0;i<pts.length;i++) { if (f[0]===i||f[1]===i||f[2]===i) continue; if (nx*pts[i][0]+ny*pts[i][1]+nz*pts[i][2]-dd > 1e-4) return true; }
    }
    if (minVol && vol < minVol) return true;
    return vol < 1e-12;
  }
  function containsAll(pts, affected, cons, idx, cand, tris) {
    const T = tris || HEX_TRIS; const old=pts[idx]; pts[idx]=cand; const c=centroidOf(pts); let ok=true;
    for (let k=0;k<affected.length && ok;k++) {
      const f=T[affected[k]], a=pts[f[0]], b=pts[f[1]], d=pts[f[2]];
      const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2]; const vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
      let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx; const len=Math.hypot(nx,ny,nz);
      if (len<1e-12){ ok=false; break; }
      nx/=len; ny/=len; nz/=len; let dd=nx*a[0]+ny*a[1]+nz*a[2];
      if (nx*c[0]+ny*c[1]+nz*c[2]-dd > 0){ nx=-nx; ny=-ny; nz=-nz; dd=-dd; }
      for (let i=0;i<cons.length;i++) { const v=cons[i]; if (nx*v[0]+ny*v[1]+nz*v[2]-dd > 1e-5) { ok=false; break; } }
    }
    pts[idx]=old; return ok;
  }
  function buildHullTopo(pts) {
    const n = pts.length; const raw = []; const eps = 1e-7;
    for (let i=0;i<n;i++) for (let j=i+1;j<n;j++) for (let k=j+1;k<n;k++) {
      const a=pts[i], b=pts[j], c=pts[k];
      const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2]; const vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
      let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx; const len=Math.hypot(nx,ny,nz); if (len < 1e-9) continue;
      nx/=len; ny/=len; nz/=len; const d=nx*a[0]+ny*a[1]+nz*a[2];
      let pos=false, neg=false;
      for (let m=0;m<n;m++) { if (m===i||m===j||m===k) continue; const dist=nx*pts[m][0]+ny*pts[m][1]+nz*pts[m][2]-d; if (dist>eps) pos=true; else if (dist<-eps) neg=true; if (pos&&neg) break; }
      if (pos&&neg) continue;
      let tri=[i,j,k], nn=[nx,ny,nz], dd=d;
      if (neg) { tri=[i,k,j]; nn=[-nx,-ny,-nz]; dd=-d; }
      raw.push({tri, n:nn, d:dd});
    }
    // merge coplanar faces
    const planes = [];
    const planeKey = (n,d) => {
      const s = d < 0 ? -1 : 1;
      return `${(n[0]*s).toFixed(5)},${(n[1]*s).toFixed(5)},${(n[2]*s).toFixed(5)},${(d*s).toFixed(5)}`;
    };
    for (const f of raw) {
      const key = planeKey(f.n, f.d);
      let pl = planes.find(p => p.key === key);
      if (!pl) { pl = {key, n:f.n, d:f.d, pts:new Set()}; planes.push(pl); }
      pl.pts.add(f.tri[0]); pl.pts.add(f.tri[1]); pl.pts.add(f.tri[2]);
    }
    const tris = [];
    for (const pl of planes) {
      const ids = Array.from(pl.pts);
      if (ids.length < 3) continue;
      if (ids.length === 3) { tris.push(ids); continue; }
      // fan triangulate around centroid-projected order
      const c=[0,0,0]; for(const id of ids){ c[0]+=pts[id][0]; c[1]+=pts[id][1]; c[2]+=pts[id][2]; } c[0]/=ids.length; c[1]/=ids.length; c[2]/=ids.length;
      // build local 2D basis on plane
      const nn=pl.n;
      let ux=[1,0,0]; if (Math.abs(nn[0])>0.9) ux=[0,1,0];
      // orthogonalize
      const dotu = ux[0]*nn[0]+ux[1]*nn[1]+ux[2]*nn[2];
      ux=[ux[0]-dotu*nn[0], ux[1]-dotu*nn[1], ux[2]-dotu*nn[2]];
      const ul=Math.hypot(ux[0],ux[1],ux[2])||1; ux=[ux[0]/ul,ux[1]/ul,ux[2]/ul];
      const vx=[nn[1]*ux[2]-nn[2]*ux[1], nn[2]*ux[0]-nn[0]*ux[2], nn[0]*ux[1]-nn[1]*ux[0]];
      const sorted = ids.slice().sort((a,b)=>{
        const da=[pts[a][0]-c[0],pts[a][1]-c[1],pts[a][2]-c[2]];
        const db=[pts[b][0]-c[0],pts[b][1]-c[1],pts[b][2]-c[2]];
        const aa=Math.atan2(da[0]*vx[0]+da[1]*vx[1]+da[2]*vx[2], da[0]*ux[0]+da[1]*ux[1]+da[2]*ux[2]);
        const ab=Math.atan2(db[0]*vx[0]+db[1]*vx[1]+db[2]*vx[2], db[0]*ux[0]+db[1]*ux[1]+db[2]*ux[2]);
        return aa-ab;
      });
      for (let i=1;i+1<sorted.length;i++) {
        const tri=[sorted[0], sorted[i], sorted[i+1]];
        // ensure winding matches plane normal
        const a=pts[tri[0]], b=pts[tri[1]], cv=pts[tri[2]];
        const bx=b[0]-a[0],by=b[1]-a[1],bz=b[2]-a[2]; const cxv=cv[0]-a[0],cyv=cv[1]-a[1],czv=cv[2]-a[2];
        const tnx=by*czv-bz*cyv, tny=bz*cxv-bx*czv, tnz=bx*cyv-by*cxv;
        if (tnx*nn[0]+tny*nn[1]+tnz*nn[2] < 0) tris.push([tri[0],tri[2],tri[1]]);
        else tris.push(tri);
      }
    }
    const edgeSet = new Set(); const edges = [];
    for (const f of tris) { const pairs=[[f[0],f[1]],[f[1],f[2]],[f[2],f[0]]]; for (const e of pairs){ const a=Math.min(e[0],e[1]), b=Math.max(e[0],e[1]); const key=a+','+b; if(!edgeSet.has(key)){ edgeSet.add(key); edges.push([a,b]); } } }
    const affected = Array.from({length:n}, ()=>[]); for (let t=0;t<tris.length;t++) for (const p of tris[t]) { if (!affected[p].includes(t)) affected[p].push(t); }
    const adjacency = Array.from({length:n}, ()=>new Set()); for (const e of edges){ adjacency[e[0]].add(e[1]); adjacency[e[1]].add(e[0]); }
    return { tris, edges, affected, adjacency: adjacency.map(s=>Array.from(s)), faces: tris };
  }
  function makeTopo(pts, midline, fixedSeam) {
    const topo = buildHullTopo(pts);
    if (midline) {
      topo.seam = fixedSeam ? new Set(fixedSeam) : (pts._seam ? new Set(pts._seam) : (() => { const s=new Set(); for (let i=0;i<pts.length;i++) { if (Math.abs(pts[i][0]) < 1e-6) s.add(i); } return s; })());
    } else {
      topo.seam = new Set();
    }
    return topo;
  }
  function topoFor(pts, midline, fixedSeam) { return makeTopo(pts, midline, fixedSeam); }
  function maxViolation(pts, cons, tris) {
    const T = tris || HEX_TRIS; const c = centroidOf(pts); let worst = 0;
    for (let vi=0; vi<cons.length; vi++) {
      const v=cons[vi];
      for (let t=0; t<T.length; t++) {
        const f=T[t], a=pts[f[0]], b=pts[f[1]], d=pts[f[2]];
        const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2]; const vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
        let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx; const len=Math.hypot(nx,ny,nz); if(len<1e-12) continue;
        nx/=len; ny/=len; nz/=len; let dd=nx*a[0]+ny*a[1]+nz*a[2];
        if (nx*c[0]+ny*c[1]+nz*c[2]-dd > 0){ nx=-nx; ny=-ny; nz=-nz; dd=-dd; }
        const dist = nx*v[0]+ny*v[1]+nz*v[2]-dd; if (dist > worst) worst = dist;
      }
    }
    return worst;
  }
  function uniformExpand(pts, scale, midline, topo) {
    const c = centroidOf(pts); const seam = topo ? topo.seam : (midline ? (pts._seam || HEX_SEAM) : HEX_SEAM);
    const out = pts.map((p,i) => {
      if (midline && seam.has(i)) return [0, c[1]+(p[1]-c[1])*scale, c[2]+(p[2]-c[2])*scale];
      const o = [c[0]+(p[0]-c[0])*scale, c[1]+(p[1]-c[1])*scale, c[2]+(p[2]-c[2])*scale];
      if (midline && o[0] < 0) o[0] = 0;
      return o;
    });
    if (pts._seam) out._seam = new Set(pts._seam);
    return out;
  }
  function uniformShrinkToFit(pts, cons, midline, minVol, topo) {
    const tris = topo ? topo.tris : HEX_TRIS;
    if (maxViolation(pts, cons, tris) > 1e-5 || isDegenerate(pts, minVol, tris)) return false;
    let lo = 0.2, hi = 1.0, best = null;
    for (let it=0; it<22; it++) { const mid = (lo+hi)/2; const cand = uniformExpand(pts, mid, midline, topo); if (!isDegenerate(cand, minVol, tris) && maxViolation(cand, cons, tris) <= 1e-5) { hi=mid; best=cand; } else lo=mid; }
    if (!best || hexVolume(best, tris) >= hexVolume(pts, tris) - 1e-12) return false;
    for (let i=0;i<pts.length;i++) pts[i]=best[i]; return true;
  }
  function cornerInward(pts, idx, tris, affectedIdx) {
    const c = centroidOf(pts); const n = [0,0,0];
    if (affectedIdx && tris) {
      for (const ti of affectedIdx) { const f = tris[ti]; const a=pts[f[0]], b=pts[f[1]], d=pts[f[2]]; const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2]; const vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2]; let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx; const len=Math.hypot(nx,ny,nz)||1; nx/=len; ny/=len; nz/=len; let dd=nx*a[0]+ny*a[1]+nz*a[2]; if (nx*c[0]+ny*c[1]+nz*c[2]-dd > 0){ nx=-nx; ny=-ny; nz=-nz; } n[0]-=nx; n[1]-=ny; n[2]-=nz; }
      return n;
    }
    for (const q of HEX_QUADS) { if (q.indexOf(idx) === -1) continue; const a=pts[q[0]], b=pts[q[1]], d=pts[q[2]]; const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2]; const vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2]; let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx; const len=Math.hypot(nx,ny,nz)||1; nx/=len; ny/=len; nz/=len; let dd=nx*a[0]+ny*a[1]+nz*a[2]; if (nx*c[0]+ny*c[1]+nz*c[2]-dd > 0){ nx=-nx; ny=-ny; nz=-nz; } n[0]-=nx; n[1]-=ny; n[2]-=nz; }
    return n;
  }
  function pcaAxes(verts) {
    let mx=0,my=0,mz=0; for(const v of verts){mx+=v[0];my+=v[1];mz+=v[2];} const n=verts.length||1; mx/=n; my/=n; mz/=n;
    let xx=0,xy=0,xz=0,yy=0,yz=0,zz=0; for(const v of verts){ const dx=v[0]-mx,dy=v[1]-my,dz=v[2]-mz; xx+=dx*dx; xy+=dx*dy; xz+=dx*dz; yy+=dy*dy; yz+=dy*dz; zz+=dz*dz; }
    xx/=n; xy/=n; xz/=n; yy/=n; yz/=n; zz/=n;
    let a=[[xx,xy,xz],[xy,yy,yz],[xz,yz,zz]]; let vv=[[1,0,0],[0,1,0],[0,0,1]];
    for(let it=0;it<24;it++){
      let p=0,q=1,maxv=Math.abs(a[0][1]); if(Math.abs(a[0][2])>maxv){maxv=Math.abs(a[0][2]);p=0;q=2;} if(Math.abs(a[1][2])>maxv){maxv=Math.abs(a[1][2]);p=1;q=2;} if(maxv<1e-12) break;
      const phi=0.5*Math.atan2(2*a[p][q], a[q][q]-a[p][p]); const cs=Math.cos(phi), sn=Math.sin(phi);
      for(let i=0;i<3;i++){ if(i===p||i===q) continue; const aip=a[i][p],aiq=a[i][q]; a[i][p]=cs*aip-sn*aiq; a[p][i]=a[i][p]; a[i][q]=sn*aip+cs*aiq; a[q][i]=a[i][q]; }
      const app=a[p][p],aqq=a[q][q],apq=a[p][q]; a[p][p]=cs*cs*app-2*sn*cs*apq+sn*sn*aqq; a[q][q]=sn*sn*app+2*sn*cs*apq+cs*cs*aqq; a[p][q]=0; a[q][p]=0;
      for(let i=0;i<3;i++){ const vip=vv[i][p],viq=vv[i][q]; vv[i][p]=cs*vip-sn*viq; vv[i][q]=sn*vip+cs*viq; }
    }
    const axes=[0,1,2].map(i=>({val:a[i][i], ax:[vv[0][i],vv[1][i],vv[2][i]]})); axes.sort((A,B)=>B.val-A.val); return axes.map(x=>x.ax);
  }
  function obbStart(cons, axes) {
    const mins=[Infinity,Infinity,Infinity], maxs=[-Infinity,-Infinity,-Infinity];
    for (const v of cons) for (let k=0;k<3;k++){ const d=v[0]*axes[k][0]+v[1]*axes[k][1]+v[2]*axes[k][2]; if(d<mins[k])mins[k]=d; if(d>maxs[k])maxs[k]=d; }
    for (let i=0;i<3;i++) if (maxs[i]-mins[i]<1e-4){ mins[i]-=0.01; maxs[i]+=0.01; }
    const bit = (a,b,c) => (a?1:0) | (b?2:0) | (c?4:0);
    const order = [bit(0,0,0), bit(1,0,0), bit(1,1,0), bit(0,1,0), bit(0,0,1), bit(1,0,1), bit(1,1,1), bit(0,1,1)];
    return order.map(mask => { const p=[0,0,0]; for (let k=0;k<3;k++){ const val=(mask&(1<<k))?maxs[k]:mins[k]; p[0]+=axes[k][0]*val; p[1]+=axes[k][1]*val; p[2]+=axes[k][2]*val; } return p; });
  }
  function fibonacciSphere(n) {
    const out=[]; const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i=0;i<n;i++) { const t = n<=1 ? 0.5 : i/(n-1); const y = 1 - 2*t; const r = Math.sqrt(Math.max(0, 1-y*y)); const th = golden * i; out.push([Math.cos(th)*r, y, Math.sin(th)*r]); }
    return out;
  }
  function projectExtent(cons, dir) { let mx = -Infinity; for (let i=0;i<cons.length;i++) { const v=cons[i]; const d=v[0]*dir[0]+v[1]*dir[1]+v[2]*dir[2]; if (d>mx) mx=d; } return mx; }
  function buildSeedPoints(allCons, axes, pointCount, midline, min, max) {
    if (pointCount === 8) return null;
    const c = [(min[0]+max[0])/2,(min[1]+max[1])/2,(min[2]+max[2])/2];
    const ext = [Math.max(1e-4,(max[0]-min[0])/2), Math.max(1e-4,(max[1]-min[1])/2), Math.max(1e-4,(max[2]-min[2])/2)];
    let dirs = fibonacciSphere(pointCount);
    dirs = dirs.map(d => { let p=[0,0,0]; for (let k=0;k<3;k++){ p[0]+=axes[k][0]*d[k]*ext[k]; p[1]+=axes[k][1]*d[k]*ext[k]; p[2]+=axes[k][2]*d[k]*ext[k]; } const l=Math.hypot(p[0],p[1],p[2])||1; return [p[0]/l,p[1]/l,p[2]/l]; });
    const pts = dirs.map(dir => { let e = projectExtent(allCons, dir); const dc = c[0]*dir[0]+c[1]*dir[1]+c[2]*dir[2]; const need = e - dc; const m = Math.max(need, 0.01) * 1.01 + 0.005; const out = [c[0]+dir[0]*m, c[1]+dir[1]*m, c[2]+dir[2]*m]; if (midline && out[0] < 0) out[0] = 0; return out; });
    if (midline) {
      const sorted = pts.map((p,i)=>({i,x:Math.abs(p[0])})).sort((a,b)=>a.x-b.x);
      const seamCount = Math.max(3, Math.floor(pointCount/3));
      const seam = new Set();
      for (let s=0;s<seamCount && s<sorted.length;s++) { pts[sorted[s].i][0]=0; seam.add(sorted[s].i); }
      for (let i=0;i<pts.length;i++) { if (pts[i][0] < 0) pts[i][0]=0; }
      pts._seam = seam;
    } else {
      pts._seam = new Set();
    }
    const T0 = topoFor(pts, midline);
    if (maxViolation(pts, allCons, T0.tris) > 1e-5) {
      let hi=1; for (let g=0;g<30;g++){ const cand=uniformExpand(pts,hi,midline,T0); const TT=topoFor(cand,midline); if (maxViolation(cand,allCons,TT.tris)<=1e-5 && !isDegenerate(cand,undefined,TT.tris)){ for(let i=0;i<pts.length;i++) pts[i]=cand[i]; break; } hi*=1.4; if(hi>300) break; }
    }
    return pts;
  }
  return { HEX_QUADS, HEX_TRIS, HEX_AFFECTED, HEX_SEAM, normalizePointCount, sampleVerts, centroidOf, hexVolume, isDegenerate, containsAll, buildHullTopo, makeTopo, topoFor, maxViolation, uniformExpand, uniformShrinkToFit, cornerInward, pcaAxes, obbStart, fibonacciSphere, projectExtent, buildSeedPoints };
})();
if (typeof module !== 'undefined') module.exports = SkeletonFitFleshGeom;
