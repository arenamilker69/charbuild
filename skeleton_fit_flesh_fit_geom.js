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
  function buildNearestIndex(points,faces) {
    const closest=(p,a,b,c)=>{
      const sub=(x,y)=>[x[0]-y[0],x[1]-y[1],x[2]-y[2]],dot=(x,y)=>x[0]*y[0]+x[1]*y[1]+x[2]*y[2],add=(x,y,t)=>[x[0]+y[0]*t,x[1]+y[1]*t,x[2]+y[2]*t];
      const ab=sub(b,a),ac=sub(c,a),ap=sub(p,a),d1=dot(ab,ap),d2=dot(ac,ap);if(d1<=0&&d2<=0)return a;
      const bp=sub(p,b),d3=dot(ab,bp),d4=dot(ac,bp);if(d3>=0&&d4<=d3)return b;
      const vc=d1*d4-d3*d2;if(vc<=0&&d1>=0&&d3<=0)return add(a,ab,d1/(d1-d3));
      const cp=sub(p,c),d5=dot(ab,cp),d6=dot(ac,cp);if(d6>=0&&d5<=d6)return c;
      const vb=d5*d2-d1*d6;if(vb<=0&&d2>=0&&d6<=0)return add(a,ac,d2/(d2-d6));
      const va=d3*d6-d5*d4;if(va<=0&&d4-d3>=0&&d5-d6>=0)return add(b,sub(c,b),(d4-d3)/((d4-d3)+(d5-d6)));
      const inv=1/(va+vb+vc),v=vb*inv,w=vc*inv;return [a[0]+ab[0]*v+ac[0]*w,a[1]+ab[1]*v+ac[1]*w,a[2]+ab[2]*v+ac[2]*w];
    };
    if(!faces?.length){
      const build=items=>{if(!items.length)return null;const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(const i of items)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],points[i][k]);hi[k]=Math.max(hi[k],points[i][k]);}let axis=0;for(let k=1;k<3;k++)if(hi[k]-lo[k]>hi[axis]-lo[axis])axis=k;items.sort((a,b)=>points[a][axis]-points[b][axis]);const mid=items.length>>1,index=items[mid];return{index,axis,lo,hi,left:build(items.slice(0,mid)),right:build(items.slice(mid+1))};};
      const root=build(points.map((_,i)=>i));return point=>{let best=Infinity,bestIndex=-1;const visit=node=>{if(!node)return;let box=0;for(let k=0;k<3;k++){const d=Math.max(node.lo[k]-point[k],0,point[k]-node.hi[k]);box+=d*d;}if(box>best)return;const p=points[node.index],d=(point[0]-p[0])**2+(point[1]-p[1])**2+(point[2]-p[2])**2;if(d<best){best=d;bestIndex=node.index;}const delta=point[node.axis]-p[node.axis],near=delta<0?node.left:node.right,far=delta<0?node.right:node.left;visit(near);visit(far);};visit(root);return{distance:Math.sqrt(best),point:points[bestIndex]};};
    }
    const tris=faces.filter(f=>f.length>=3).map(f=>[points[f[0]],points[f[1]],points[f[2]]]),center=t=>[0,1,2].map(k=>(t[0][k]+t[1][k]+t[2][k])/3);
    const build=items=>{const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(const i of items)for(const p of tris[i])for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],p[k]);hi[k]=Math.max(hi[k],p[k]);}if(items.length<=8)return{lo,hi,items};let axis=0;for(let k=1;k<3;k++)if(hi[k]-lo[k]>hi[axis]-lo[axis])axis=k;items.sort((a,b)=>center(tris[a])[axis]-center(tris[b])[axis]);const mid=items.length>>1;return{lo,hi,left:build(items.slice(0,mid)),right:build(items.slice(mid))};};
    const root=build(tris.map((_,i)=>i));
    return point=>{let best=Infinity,hit=null;const boxDist=node=>{let d=0;for(let k=0;k<3;k++){const x=Math.max(node.lo[k]-point[k],0,point[k]-node.hi[k]);d+=x*x;}return d;};const visit=node=>{if(!node||boxDist(node)>best)return;if(node.items){for(const i of node.items){const t=tris[i],q=closest(point,...t),d=(point[0]-q[0])**2+(point[1]-q[1])**2+(point[2]-q[2])**2;if(d<best){best=d;hit=q;}}return;}const a=node.left,b=node.right;if(boxDist(a)<boxDist(b)){visit(a);visit(b);}else{visit(b);visit(a);}};visit(root);return{distance:Math.sqrt(best),point:hit};};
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
  function evenSeedPoints(cons,axes,pointCount,midline,min,max,expand=true){
    const dirs=[];
    if(pointCount%2===0){
      const half=pointCount/2,golden=Math.PI*(3-Math.sqrt(5));
      for(let i=0;i<half;i++){const y=(i+0.5)/half,r=Math.sqrt(1-y*y),a=i*golden,d=[Math.cos(a)*r,y,Math.sin(a)*r];dirs.push(d,d.map(x=>-x));}
    }else dirs.push(...fibonacciSphere(pointCount));
    return buildSeedPoints(cons,axes,pointCount,midline,min,max,dirs,expand);
  }
  function buildSeedPoints(allCons, axes, pointCount, midline, min, max, directions = null, expand=true) {
    if (pointCount === 8 && !directions) return null;
    const ext = [Math.max(1e-4,(max[0]-min[0])/2), Math.max(1e-4,(max[1]-min[1])/2), Math.max(1e-4,(max[2]-min[2])/2)];
    let dirs = directions || fibonacciSphere(pointCount);
    dirs = dirs.map(d => { let p=[0,0,0]; for (let k=0;k<3;k++){ const scale=directions?1:ext[k]; p[0]+=axes[k][0]*d[k]*scale; p[1]+=axes[k][1]*d[k]*scale; p[2]+=axes[k][2]*d[k]*scale; } const l=Math.hypot(p[0],p[1],p[2])||1; return [p[0]/l,p[1]/l,p[2]/l]; });
    const offset=Math.max(1e-5,Math.hypot(max[0]-min[0],max[1]-min[1],max[2]-min[2])*0.002);
    const pts = dirs.map(dir => { let best=-Infinity,support=allCons[0]; for(const v of allCons){const d=v[0]*dir[0]+v[1]*dir[1]+v[2]*dir[2];if(d>best){best=d;support=v;}} const out=[support[0]+dir[0]*offset,support[1]+dir[1]*offset,support[2]+dir[2]*offset]; if (midline && out[0] < 0) out[0] = 0; return out; });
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
    if (expand && maxViolation(pts, allCons, T0.tris) > 1e-5) {
      let hi=1; for (let g=0;g<30;g++){ const cand=uniformExpand(pts,hi,midline,T0); const TT=topoFor(cand,midline); if (maxViolation(cand,allCons,TT.tris)<=1e-5 && !isDegenerate(cand,undefined,TT.tris)){ for(let i=0;i<pts.length;i++) pts[i]=cand[i]; break; } hi*=1.4; if(hi>300) break; }
    }
    return pts;
  }
  function fitSurfaceHull(points, count, midline, limit, finalize = null, attempts = 10, seedOffset = 0) {
    let state = (2166136261 ^ count ^ Math.imul(seedOffset, 0x9e3779b1)) >>> 0;
    const stride = Math.max(1, Math.floor(points.length / 64));
    for (let i = 0; i < points.length; i += stride) for (let k = 0; k < 3; k++) state = Math.imul(state ^ Math.round(points[i][k] * 1e6), 16777619) >>> 0;
    const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
    const support = dir => {
      let best = -Infinity, point = null;
      for (const p of points) { const d = p[0] * dir[0] + p[1] * dir[1] + p[2] * dir[2]; if (d > best) { best = d; point = p; } }
      return point;
    };
    const score = pts => maxViolation(pts, points, topoFor(pts, midline).tris);
    const surfaceStats = pts => {
      const hits = pts.map(p => limit.nearest(p));
      return { hits, mean: hits.reduce((sum, hit) => sum + hit.distance, 0) / Math.max(1, hits.length), max: Math.max(0, ...hits.map(hit => hit.distance)) };
    };
    const exponentialDistanceCost = stats => {
      const scale = Math.max(limit.max, 1e-8);
      const exp = distance => Math.expm1(Math.min(40, 4 * (distance / scale) ** 2));
      const mean = stats.hits.reduce((sum, hit) => sum + exp(hit.distance), 0) / Math.max(1, stats.hits.length);
      return scale * (mean + 0.3 * exp(stats.max));
    };
    const penalty = (violation, stats, initial) => {
      const progress = 1 - Math.min(1, violation / Math.max(initial, 1e-8));
      return violation + (0.03 + 0.35 * progress * progress) * exponentialDistanceCost(stats);
    };
    const applySurfacePenalty = (pts, radius) => {
      for (let i = 0; i < pts.length; i++) {
        if (midline && pts._seam?.has(i)) { pts[i][0] = 0; continue; }
        if (midline && pts[i][0] < 0) pts[i][0] = 0;
        const hit = limit.nearest(pts[i]);
        if (hit.distance > radius) {
          const penalizedRadius = radius + (hit.distance - radius) * 0.03;
          pts[i] = hit.point.map((x, k) => x + (pts[i][k] - x) * penalizedRadius / hit.distance);
        }
        if (midline && pts[i][0] < 0) pts[i][0] = 0;
      }
      return pts;
    };
    const repair = initial => {
      let pts = initial.map(p => p.slice());
      if (initial._seam) pts._seam = new Set(initial._seam);
      const seamCount = midline ? Math.min(count - 2, Math.max(3, Math.floor(count / 3))) : 0;
      if (midline) {
        const seam = pts.map((p, i) => ({ i, x: p[0] })).sort((a, b) => a.x - b.x).slice(0, seamCount);
        pts._seam = new Set(seam.map(x => x.i));
        for (const x of seam) pts[x.i][0] = 0;
      }
      const clip = p => { if (midline && p[0] < 0) p[0] = 0; return p; };
      let current = score(pts), initialScore = Math.max(current, 1e-8);
      while (current > 1e-5) {
        const topo = topoFor(pts, midline), center = centroidOf(pts), grad = pts.map(() => [0, 0, 0]), uses = pts.map(() => 0), surface = surfaceStats(pts);
        for (const face of topo.tris) {
          const [ia, ib, ic] = face, a = pts[ia], b = pts[ib], c = pts[ic];
          const u = b.map((x, k) => x - a[k]), v = c.map((x, k) => x - a[k]);
          let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
          const len = Math.hypot(...n); if (len < 1e-12) continue;
          n = n.map(x => x / len); let d = n[0] * a[0] + n[1] * a[1] + n[2] * a[2];
          if (n[0] * center[0] + n[1] * center[1] + n[2] * center[2] > d) { n = n.map(x => -x); d = -d; }
          let worst = 0;
          for (const p of points) worst = Math.max(worst, n[0] * p[0] + n[1] * p[1] + n[2] * p[2] - d);
          if (worst > 1e-5) for (const i of face) { for (let k = 0; k < 3; k++) grad[i][k] += n[k] * worst; uses[i]++; }
        }
        const progress = 1 - Math.min(1, current / initialScore), beta = current;
        let best = null, alpha = Infinity;
        for (const pull of [0, .12]) for (const step of [1, .7, .5, .35, .25, .15, .08, .04]) {
          const cand = pts.map((p, i) => clip(p.map((x, k) => x + step * ((uses[i] ? grad[i][k] / uses[i] : 0) + pull * (surface.hits[i].point[k] - x)))));
          if (pts._seam) cand._seam = new Set(pts._seam);
          applySurfacePenalty(cand, limit.max * (1 + 0.35 * progress));
          if (pts._seam) for (const i of pts._seam) cand[i][0] = 0;
          const value = score(cand);
          if (value >= beta - 1e-8 || value >= alpha) continue;
          const cost = penalty(value, surfaceStats(cand), initialScore);
          if (cost < alpha) { best = cand; alpha = cost; }
        }
        if (!best) break;
        pts = best; current = score(pts);
      }
      while (current <= 1e-5) {
        const stats = surfaceStats(pts), currentCost = penalty(current, stats, initialScore);
        let best = null, bestCost = currentCost;
        for (const step of [.8, .5, .3, .18, .1, .05]) {
          const cand = pts.map((p, i) => clip(pts._seam?.has(i) ? p.slice() : p.map((x, k) => x + step * (stats.hits[i].point[k] - x))));
          if (pts._seam) { cand._seam = new Set(pts._seam); for (const i of pts._seam) cand[i][0] = 0; }
          const topo = topoFor(cand, midline), value = score(cand);
          if (value > 1e-5 || isDegenerate(cand, undefined, topo.tris)) continue;
          const cost = penalty(value, surfaceStats(cand), initialScore);
          if (cost < bestCost - 1e-9) { best = cand; bestCost = cost; }
        }
        if (!best) break;
        pts = best; current = score(pts);
      }
      {
        const nodeFor = points => {
          const violation = score(points), stats = surfaceStats(points);
          return { pts: points, violation, stats, cost: penalty(violation, stats, initialScore) };
        };
        let bestNode = nodeFor(pts), frontier = [bestNode];
        const visited = new Set();
        const stateKey = points => points.map(p => p.map(x => x.toFixed(5)).join(',')).join('|');
        visited.add(stateKey(pts));
        while (frontier.length) {
          const next = [];
          for (const parent of frontier) {
            const alpha = parent.cost, beta = 1e-5;
            for (let branch = 0; branch < 20; branch++) {
              const cand = parent.pts.map(p => p.slice()), moves = 1 + Math.floor(random() * Math.min(3, count));
              const chosen = new Set();
              while (chosen.size < moves) chosen.add(Math.floor(random() * count));
              for (const i of chosen) {
                if (midline && parent.pts._seam?.has(i)) continue;
                const p = cand[i], hit = parent.stats.hits[i], z = random() * 2 - 1, angle = random() * Math.PI * 2, r = Math.sqrt(1 - z * z);
                const randomDir = [r * Math.cos(angle), r * Math.sin(angle), z], pull = random() * 0.8, step = 0.05 + random() * 0.65;
                cand[i] = p.map((x, k) => clip(x + step * (pull * (hit.point[k] - x) + randomDir[k] * limit.max * 0.12)));
              }
              if (parent.pts._seam) { cand._seam = new Set(parent.pts._seam); for (const i of cand._seam) cand[i][0] = 0; }
              applySurfacePenalty(cand, limit.max * 1.35);
              if (parent.pts._seam) for (const i of cand._seam) cand[i][0] = 0;
              let topo = topoFor(cand, midline), violation = score(cand);
              if (violation > beta && finalize && !isDegenerate(cand, undefined, topo.tris)) {
                finalize(cand);
                topo = topoFor(cand, midline); violation = maxViolation(cand, points, topo.tris);
              }
              if (violation > beta || isDegenerate(cand, undefined, topo.tris)) continue;
              const stats = surfaceStats(cand), cost = penalty(violation, stats, initialScore);
              if (cost >= alpha - 1e-9) continue;
              const key = stateKey(cand); if (visited.has(key)) continue; visited.add(key);
              const node = { pts: cand, violation, stats, cost };
              next.push(node);
              if (node.cost < bestNode.cost) bestNode = node;
            }
          }
          next.sort((a, b) => a.cost - b.cost);
          frontier = next.slice(0, 20);
        }
        pts = bestNode.pts;
      }
      const topo = topoFor(pts, midline);
      if (isDegenerate(pts, undefined, topo.tris) || topo.affected.some(x => !x.length)) return null;
      return pts;
    };
    const seeds = [], seen = new Set();
    for (let run = 0; run < attempts; run++) {
      const pts = [], keys = new Set();
      for (let i = 0; i < count; i++) {
        const z = random() * 2 - 1, angle = random() * Math.PI * 2, r = Math.sqrt(1 - z * z), p = support([r * Math.cos(angle), r * Math.sin(angle), z]);
        const key = p.join(','); if (keys.has(key)) break; keys.add(key); pts.push(p.slice());
      }
      if (pts.length !== count) continue;
      const topo = topoFor(pts, midline);
      if (topo.tris.length < 4 || topo.affected.some(x => !x.length)) continue;
      const key = pts.map(p => p.join(',')).sort().join('|'); if (seen.has(key)) continue; seen.add(key);
      seeds.push({ pts, score: score(pts) });
    }
    seeds.sort((a, b) => a.score - b.score);
    let best = null, bestCost = Infinity;
    for (const seed of seeds.slice(0, Math.min(finalize ? 16 : 24, seeds.length))) {
      const candidate = repair(seed.pts);
      if (!candidate) continue;
      if (finalize) {
        finalize(candidate);
        const topo = topoFor(candidate, midline);
        if (maxViolation(candidate, points, topo.tris) > 1e-5 || isDegenerate(candidate, undefined, topo.tris)) continue;
        const refined = refineSurfaceHull(candidate, points, midline, limit);
        for (let i = 0; i < candidate.length; i++) candidate[i] = refined[i];
      }
      const cost = penalty(score(candidate), surfaceStats(candidate), seed.score);
      if (cost < bestCost) { best = candidate; bestCost = cost; }
    }
    return best;
  }

  function refineSurfaceHull(pts, constraints, midline, limit) {
    let current = pts.map(p => p.slice());
    if (pts._seam) current._seam = new Set(pts._seam);
    const measure = points => {
      const topo = topoFor(points, midline), violation = maxViolation(points, constraints, topo.tris);
      const hits = points.map(p => limit.nearest(p)), distances = hits.map(hit => hit.distance);
      const max = Math.max(...distances), scale = Math.max(limit.max, 1e-8);
      const exp = distance => Math.expm1(Math.min(40, 4 * (distance / scale) ** 2));
      const cost = scale * (distances.reduce((sum, distance) => sum + exp(distance), 0) / distances.length + 0.3 * exp(max));
      return { topo, violation, hits, cost };
    };
    while (true) {
      const base = measure(current);
      let best = null, bestCost = base.cost;
      const penaltyWeight = 1 + 1 / Math.max(1e-5, base.violation + 1e-5);
      for (let i = 0; i < current.length; i++) {
        if (midline && current._seam?.has(i)) continue;
        const p = current[i], hit = base.hits[i];
        for (const step of [.8, .5, .3, .18, .1, .05, .02]) {
          const candidate = current.map(x => x.slice());
          candidate[i] = p.map((x, k) => x + step * (hit.point[k] - x));
          if (midline && candidate[i][0] < 0) candidate[i][0] = 0;
          if (current._seam) candidate._seam = new Set(current._seam);
          const result = measure(candidate);
          if (result.violation > 1e-5 || isDegenerate(candidate, undefined, result.topo.tris)) continue;
          const cost = result.cost + penaltyWeight * result.violation;
          if (cost < bestCost - 1e-9) { best = candidate; bestCost = cost; }
        }
      }
      if (!best) break;
      current = best;
    }
    return current;
  }
  return { HEX_QUADS, HEX_TRIS, HEX_AFFECTED, HEX_SEAM, normalizePointCount, sampleVerts, centroidOf, hexVolume, isDegenerate, containsAll, buildHullTopo, makeTopo, topoFor, maxViolation, uniformExpand, uniformShrinkToFit, cornerInward, pcaAxes, obbStart, fibonacciSphere, projectExtent, evenSeedPoints, buildSeedPoints, buildNearestIndex, fitSurfaceHull, refineSurfaceHull };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = SkeletonFitFleshGeom;
else if (typeof globalThis !== 'undefined') globalThis.SkeletonFitFleshGeom = SkeletonFitFleshGeom;
