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
    const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
    const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
    const n=pts.length,affected=Array.from({length:n},()=>[]),adj=Array.from({length:n},()=>new Set());
    if(n<4)return{tris:[],edges:[],affected,adjacency:adj.map(s=>Array.from(s)),faces:[]};
    const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
    for(const p of pts)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],p[k]);hi[k]=Math.max(hi[k],p[k]);}
    const scale=Math.max(1e-9,Math.hypot(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2]));
    const eps=Math.max(1e-10,scale*1e-8),areaEps=scale*scale*1e-12;
    let i0=0;for(let i=1;i<n;i++)if(pts[i][0]<pts[i0][0])i0=i;
    let i1=-1,best=-1;for(let i=0;i<n;i++){const d=dot(sub(pts[i],pts[i0]),sub(pts[i],pts[i0]));if(d>best){best=d;i1=i;}}
    if(best<=eps*eps)return{tris:[],edges:[],affected,adjacency:adj.map(s=>Array.from(s)),faces:[]};
    let i2=-1;best=-1;const line=sub(pts[i1],pts[i0]),lineLen=Math.hypot(...line);
    for(let i=0;i<n;i++){const cr=cross(line,sub(pts[i],pts[i0]));const d=Math.hypot(...cr)/lineLen;if(d>best){best=d;i2=i;}}
    if(best<=eps)return{tris:[],edges:[],affected,adjacency:adj.map(s=>Array.from(s)),faces:[]};
    const baseN=cross(sub(pts[i1],pts[i0]),sub(pts[i2],pts[i0])),baseLen=Math.hypot(...baseN);let i3=-1;best=-1;
    for(let i=0;i<n;i++){const d=Math.abs(dot(baseN,sub(pts[i],pts[i0])))/baseLen;if(d>best){best=d;i3=i;}}
    if(best<=eps)return{tris:[],edges:[],affected,adjacency:adj.map(s=>Array.from(s)),faces:[]};
    const inside=[0,1,2].map(k=>(pts[i0][k]+pts[i1][k]+pts[i2][k]+pts[i3][k])/4);
    const makeFace=(a,b,c)=>{
      let nn=cross(sub(pts[b],pts[a]),sub(pts[c],pts[a])),len=Math.hypot(...nn);if(len<=areaEps)return null;
      nn=nn.map(x=>x/len);if(dot(nn,sub(inside,pts[a]))>0){const t=b;b=c;c=t;nn=nn.map(x=>-x);}
      return{a,b,c,n:nn,d:dot(nn,pts[a])};
    };
    let faces=[[i0,i1,i2],[i0,i3,i1],[i1,i3,i2],[i2,i3,i0]].map(f=>makeFace(...f)).filter(Boolean);
    const initial=new Set([i0,i1,i2,i3]);
    for(let pi=0;pi<n;pi++){
      if(initial.has(pi))continue;
      const visible=new Set();for(let fi=0;fi<faces.length;fi++){const f=faces[fi];if(dot(f.n,pts[pi])-f.d>eps)visible.add(fi);}
      if(!visible.size)continue;
      const edgeMap=new Map();
      for(let fi=0;fi<faces.length;fi++){
        const f=faces[fi];for(const [a,b] of [[f.a,f.b],[f.b,f.c],[f.c,f.a]]){const key=Math.min(a,b)+','+Math.max(a,b);let arr=edgeMap.get(key);if(!arr){arr=[];edgeMap.set(key,arr);}arr.push(fi);}
      }
      const horizon=[];
      for(const fi of visible){const f=faces[fi];for(const [a,b] of [[f.a,f.b],[f.b,f.c],[f.c,f.a]]){
        const linked=edgeMap.get(Math.min(a,b)+','+Math.max(a,b))||[];
        if(linked.some(other=>!visible.has(other)))horizon.push([a,b]);
      }}
      faces=faces.filter((_,fi)=>!visible.has(fi));
      for(const [a,b] of horizon){const f=makeFace(a,b,pi);if(f)faces.push(f);}
    }
    const tris=faces.map(f=>[f.a,f.b,f.c]),edgeSet=new Set(),edges=[];
    for(const f of tris)for(const [a,b] of [[f[0],f[1]],[f[1],f[2]],[f[2],f[0]]]){
      const x=Math.min(a,b),y=Math.max(a,b),key=x+','+y;if(!edgeSet.has(key)){edgeSet.add(key);edges.push([x,y]);}
    }
    for(let t=0;t<tris.length;t++)for(const p of tris[t])affected[p].push(t);
    for(const e of edges){adj[e[0]].add(e[1]);adj[e[1]].add(e[0]);}
    return{tris,edges,affected,adjacency:adj.map(s=>Array.from(s)),faces:tris};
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
    const T = tris || HEX_TRIS, c = centroidOf(pts), planes=[]; let worst=0;
    for(let t=0;t<T.length;t++){
      const f=T[t],a=pts[f[0]],b=pts[f[1]],d=pts[f[2]];
      const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];
      let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;const len=Math.hypot(nx,ny,nz);if(len<1e-12)continue;
      nx/=len;ny/=len;nz/=len;let dd=nx*a[0]+ny*a[1]+nz*a[2];
      if(nx*c[0]+ny*c[1]+nz*c[2]-dd>0){nx=-nx;ny=-ny;nz=-nz;dd=-dd;}
      planes.push([nx,ny,nz,dd]);
    }
    for(let vi=0;vi<cons.length;vi++){const v=cons[vi];for(const p of planes){const dist=p[0]*v[0]+p[1]*v[1]+p[2]*v[2]-p[3];if(dist>worst)worst=dist;}}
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
  function featureDirections(n, kind, phase, tilt) {
    const phi = Number(phase) || 0, angle = Number.isFinite(tilt) ? tilt : 0.55, out = [];
    if (kind === 'elongated') {
      const transverse=Math.sin(angle),axial=Math.cos(angle);
      if(n>=6&&n%2===0){
        const pairs=n/2;
        for(let i=0;i<pairs;i++){const a=phi+2*Math.PI*i/pairs,c=Math.cos(a),s=Math.sin(a);out.push([axial,transverse*c,transverse*s],[-axial,transverse*c,transverse*s]);}
      }else{
        out.push([1,0,0],[-1,0,0]);
        const pairs=Math.floor((n-2)/2);
        for(let i=0;i<pairs;i++){const a=phi+Math.PI*i/pairs,c=Math.cos(a),s=Math.sin(a);out.push([axial,transverse*c,transverse*s],[-axial,transverse*c,transverse*s]);}
        while(out.length<n){const a=phi+out.length*2.399963229728653;out.push([0,Math.cos(a),Math.sin(a)]);}
      }
    } else if (kind === 'flat') {
      out.push([0,0,1],[0,0,-1]);
      const pairs=Math.floor((n-2)/2), planar=Math.cos(angle), vertical=Math.sin(angle);
      for(let i=0;i<pairs;i++){const a=phi+Math.PI*i/pairs,c=Math.cos(a),s=Math.sin(a);out.push([planar*c,planar*s,vertical],[planar*c,planar*s,-vertical]);}
      while(out.length<n){const a=phi+out.length*2.399963229728653;out.push([Math.cos(a),Math.sin(a),0]);}
    } else {
      const ca=Math.cos(phi),sa=Math.sin(phi);
      for(const d of fibonacciSphere(n))out.push([d[0],d[1]*ca-d[2]*sa,d[1]*sa+d[2]*ca]);
    }
    return out.slice(0,n);
  }
  function triangularPrismStart(cons,axes){
    if(cons.length<4)return null;
    const axis=axes[0],u=axes[1],v=axes[2],samples=cons.map(p=>({t:p[0]*axis[0]+p[1]*axis[1]+p[2]*axis[2],x:p[0]*u[0]+p[1]*u[1]+p[2]*u[2],y:p[0]*v[0]+p[1]*v[1]+p[2]*v[2]}));
    const step=Math.PI/12,count=24,wrap=a=>((a%(2*Math.PI))+2*Math.PI)%(2*Math.PI);
    const evaluate=input=>{
      const angles=input.map(wrap).sort((a,b)=>a-b),gaps=[angles[1]-angles[0],angles[2]-angles[1],2*Math.PI+angles[0]-angles[2]];
      if(gaps.some(g=>g>=Math.PI-1e-6))return null;
      const dirs=angles.map(a=>[Math.cos(a),Math.sin(a)]),support=dirs.map(n=>Math.max(...samples.map(p=>p.x*n[0]+p.y*n[1])));
      const intersect=(i,j)=>{const x=dirs[i],y=dirs[j],d=x[0]*y[1]-x[1]*y[0];if(Math.abs(d)<1e-8)return null;return[(support[i]*y[1]-x[1]*support[j])/d,(x[0]*support[j]-support[i]*y[0])/d];};
      const points=[intersect(0,1),intersect(1,2),intersect(2,0)];if(points.some(p=>!p))return null;
      if(points.some(q=>dirs.some((n,i)=>q[0]*n[0]+q[1]*n[1]>support[i]+1e-7)))return null;
      const area=Math.abs(points[0][0]*points[1][1]-points[0][1]*points[1][0]+points[1][0]*points[2][1]-points[1][1]*points[2][0]+points[2][0]*points[0][1]-points[2][1]*points[0][0])/2;
      return {angles,points,area};
    };
    let best=null;
    for(let i=0;i<count;i++)for(let j=i+1;j<count;j++)for(let k=j+1;k<count;k++){
      const test=evaluate([i*step,j*step,k*step]);if(test&&(!best||test.area<best.area))best=test;
    }
    for(let delta=step/2;delta>=step/16;delta/=2){
      const center=best.angles.slice();let local=best;
      for(const a of [-1,0,1])for(const b of [-1,0,1])for(const c of [-1,0,1]){const test=evaluate([center[0]+a*delta,center[1]+b*delta,center[2]+c*delta]);if(test&&test.area<local.area)local=test;}
      best=local;
    }
    if(!best)return null;
    const lo=Math.min(...samples.map(p=>p.t)),hi=Math.max(...samples.map(p=>p.t));
    const bounds=[[Infinity,-Infinity],[Infinity,-Infinity],[Infinity,-Infinity]];for(const p of cons)for(let a=0;a<3;a++){bounds[a][0]=Math.min(bounds[a][0],p[a]);bounds[a][1]=Math.max(bounds[a][1],p[a]);}
    const pad=Math.max(1e-6,Math.hypot(...bounds.map(b=>b[1]-b[0]))*1e-5),out=[];
    for(const q of best.points)for(const t of [lo-pad,hi+pad])out.push([u[0]*q[0]+v[0]*q[1]+axis[0]*t,u[1]*q[0]+v[1]*q[1]+axis[1]*t,u[2]*q[0]+v[2]*q[1]+axis[2]*t]);
    return out;
  }
  function evenSeedPoints(cons,axes,pointCount,midline,min,max){
    let dirs=[];
    if(pointCount===6)dirs=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
    else if(pointCount===8)for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1])dirs.push([x,y,z]);
    else if(pointCount%2===0){
      const half=pointCount/2,golden=Math.PI*(3-Math.sqrt(5));
      for(let i=0;i<half;i++){const y=(i+0.5)/half,r=Math.sqrt(1-y*y),a=i*golden,d=[Math.cos(a)*r,y,Math.sin(a)*r];dirs.push(d,d.map(x=>-x));}
    }else dirs=fibonacciSphere(pointCount);
    return buildSeedPoints(cons,axes,pointCount,midline,min,max,dirs);
  }
  function buildSeedPoints(allCons, axes, pointCount, midline, min, max, directions = null) {
    if (pointCount === 8 && !directions) return null;
    const c = [(min[0]+max[0])/2,(min[1]+max[1])/2,(min[2]+max[2])/2];
    const ext = [Math.max(1e-4,(max[0]-min[0])/2), Math.max(1e-4,(max[1]-min[1])/2), Math.max(1e-4,(max[2]-min[2])/2)];
    let dirs = directions || fibonacciSphere(pointCount);
    dirs = dirs.map(d => { let p=[0,0,0]; for (let k=0;k<3;k++){ const scale=directions?1:ext[k]; p[0]+=axes[k][0]*d[k]*scale; p[1]+=axes[k][1]*d[k]*scale; p[2]+=axes[k][2]*d[k]*scale; } const l=Math.hypot(p[0],p[1],p[2])||1; return [p[0]/l,p[1]/l,p[2]/l]; });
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
  return { HEX_QUADS, HEX_TRIS, HEX_AFFECTED, HEX_SEAM, normalizePointCount, sampleVerts, centroidOf, hexVolume, isDegenerate, containsAll, buildHullTopo, makeTopo, topoFor, maxViolation, uniformExpand, uniformShrinkToFit, cornerInward, pcaAxes, obbStart, fibonacciSphere, featureDirections, projectExtent, triangularPrismStart, evenSeedPoints, buildSeedPoints };
})();
if (typeof module !== 'undefined') module.exports = SkeletonFitFleshGeom;
