'use strict';

const SkeletonFitGL = (() => {
  const { identity, multiply, translate, rotateX, rotateY, rotateZ, projectionMatrix, viewMatrix } = SkeletonFitCamera;
  const { updateGroundHeight, packGeometry, jointMarkerPoints } = SkeletonFitRig;
  const STATUE_TINT = [0.95, 0.92, 0.88];
  const STATUE_COLOR = [0.84, 0.60, 0.42];
  const scaleMatrix3 = (sx, sy, sz) => [sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0, 0, 0, 0, 1];

  function createRenderer(canvas) {
    const gl = canvas.getContext('webgl', { antialias: true, alpha: true, powerPreference: 'high-performance', depth: true });
    let program = null, attribs = null, uniform = null, gridBuffers = null, TRIANGLES = 0, LINES = 1, POINTS = 0;
    let overlay = null, overlayBuffers = null;
    function uploadOverlay(bodyId, data) {
      if (!gl || !data || !data.count) { overlay = null; return; }
      overlay = { bodyId, fill: data.fill, solid: data.solid, line: data.line };
      if (!overlayBuffers) overlayBuffers = { position: gl.createBuffer(), color: gl.createBuffer() };
      gl.bindBuffer(gl.ARRAY_BUFFER, overlayBuffers.position);
      gl.bufferData(gl.ARRAY_BUFFER, data.positions, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, overlayBuffers.color);
      gl.bufferData(gl.ARRAY_BUFFER, data.colors, gl.DYNAMIC_DRAW);
    }
    function clearOverlay() { overlay = null; }
    const bodyModel = body => multiply(translate(body.worldX, body.worldY, body.worldZ), multiply(rotateY(body.yaw * Math.PI / 180), rotateX(body.tilt * Math.PI / 180)));
    function drawJointLayer(body, projection, view, showJoints, ratio) {
      const markers = showJoints && body.markerCount, shapes = overlay && overlay.bodyId === body.id;
      if (!markers && !shapes) return;
      const model = bodyModel(body);
      gl.uniformMatrix4fv(uniform.model, false, new Float32Array(model));
      gl.uniformMatrix4fv(uniform.mvp, false, new Float32Array(multiply(projection, multiply(view, model))));
      gl.uniform3f(uniform.tint, 1, 1, 1);
      gl.uniform1f(uniform.flat, 1);
      gl.uniform1f(uniform.roundPoints, 0);
      gl.uniform1f(uniform.pointSize, 1);
      gl.depthMask(false);
      if (shapes) {
        const pass = (mode, first, count, alpha) => { if (count) { gl.uniform1f(uniform.alpha, alpha); gl.drawArrays(mode, first, count); } };
        const lines = overlay.fill + overlay.solid;
        bindAttributes(overlayBuffers.position, overlayBuffers.position, overlayBuffers.color);
        gl.disable(gl.DEPTH_TEST);
        pass(TRIANGLES, 0, overlay.fill, 0.2);
        pass(LINES, lines, overlay.line, 0.4);
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
        pass(TRIANGLES, 0, overlay.fill, 0.38);
        pass(LINES, lines, overlay.line, 1);
        gl.disable(gl.DEPTH_TEST);
        pass(TRIANGLES, overlay.fill, overlay.solid, 1);
      }
      if (markers) {
        gl.disable(gl.DEPTH_TEST);
        gl.uniform1f(uniform.alpha, 1);
        gl.uniform1f(uniform.roundPoints, 1);
        bindAttributes(body.markerBuffers.position, body.markerBuffers.normal, body.markerBuffers.color);
        const [from, to] = body.markerSmall, at = body.markerActive;
        for (const [first, count, size] of [[0, from, 10], [from, to - from, 6], [to, body.markerCount - to, 10], [at, at >= from && at < to ? 1 : 0, 10]]) {
          if (count <= 0) continue;
          gl.uniform1f(uniform.pointSize, size * ratio);
          gl.drawArrays(POINTS, first, count);
        }
      }
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LESS);
      gl.depthMask(true);
      gl.uniform1f(uniform.flat, 0);
    }

    function shader(type, source) {
      const result = gl.createShader(type);
      gl.shaderSource(result, source);
      gl.compileShader(result);
      if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(result));
      return result;
    }
    function createGroundGrid() {
      const positions = [], normals = [], colors = [], extent = 12;
      const addLine = (a, b, color) => { positions.push(...a, ...b); normals.push(0, 1, 0, 0, 1, 0); colors.push(...color, ...color); };
      for (let i = -extent; i <= extent; i++) {
        const color = i === 0 ? [0.61, 0.71, 0.80] : [0.84, 0.87, 0.89];
        addLine([-extent, -0.006, i], [extent, -0.006, i], color);
        addLine([i, -0.006, -extent], [i, -0.006, extent], color);
      }
      gridBuffers = { position: gl.createBuffer(), normal: gl.createBuffer(), color: gl.createBuffer(), count: positions.length / 3 };
      for (const [name, data] of [['position', positions], ['normal', normals], ['color', colors]]) {
        gl.bindBuffer(gl.ARRAY_BUFFER, gridBuffers[name]);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      }
    }
    function init() {
      if (!gl) throw new Error('This browser could not create a WebGL context. Try a browser with hardware acceleration enabled.');
      const vertex = shader(gl.VERTEX_SHADER, `
        attribute vec3 aPosition; attribute vec3 aNormal; attribute vec3 aColor;
        uniform mat4 uMvp; uniform mat4 uModel; uniform vec3 uTint; uniform float uPointSize; uniform float uAlpha;
        varying vec3 vNormal; varying vec3 vColor;
        void main(){ gl_Position=uMvp*vec4(aPosition,1.0); gl_PointSize=uPointSize; vNormal=mat3(uModel)*aNormal; vColor=aColor*uTint; }
      `);
      const fragment = shader(gl.FRAGMENT_SHADER, `
        precision mediump float; varying vec3 vNormal; varying vec3 vColor; uniform float uRoundPoints; uniform float uAlpha; uniform float uFlat;
        void main(){
          vec3 n=normalize(vNormal); if(!gl_FrontFacing)n=-n;
          vec3 light=normalize(vec3(-0.35,0.72,0.62));
          float diffuse=max(dot(n,light),0.0);
          float shade=uFlat>0.5?1.0:0.73+0.27*diffuse;
          if(uRoundPoints>0.5){ vec2 q=gl_PointCoord-vec2(0.5); if(dot(q,q)>0.25) discard; }
          gl_FragColor=vec4(vColor*shade,uAlpha);
        }
      `);
      program = gl.createProgram();
      gl.attachShader(program, vertex); gl.attachShader(program, fragment); gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      TRIANGLES = gl.TRIANGLES; LINES = gl.LINES; POINTS = gl.POINTS;
      gl.useProgram(program);
      attribs = { position: gl.getAttribLocation(program, 'aPosition'), normal: gl.getAttribLocation(program, 'aNormal'), color: gl.getAttribLocation(program, 'aColor') };
      uniform = {
        mvp: gl.getUniformLocation(program, 'uMvp'), model: gl.getUniformLocation(program, 'uModel'),
        tint: gl.getUniformLocation(program, 'uTint'), pointSize: gl.getUniformLocation(program, 'uPointSize'), roundPoints: gl.getUniformLocation(program, 'uRoundPoints'), alpha: gl.getUniformLocation(program, 'uAlpha'),
        flat: gl.getUniformLocation(program, 'uFlat')
      };
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.clearColor(0.965, 0.976, 0.986, 1);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      createGroundGrid();
    }
    function bindAttributes(positionBuffer, normalBuffer, colorBuffer) {
      for (const [location, buffer] of [[attribs.position, positionBuffer], [attribs.normal, normalBuffer], [attribs.color, colorBuffer]]) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 0, 0);
      }
    }
    function uploadBody(body, activeJoint) {
      const packed = packGeometry(body);
      if (!body.buffers) body.buffers = { position: gl.createBuffer(), normal: gl.createBuffer(), color: gl.createBuffer() };
      for (const [name, data] of [['position', packed.positions], ['normal', packed.normals], ['color', packed.colors]]) {
        gl.bindBuffer(gl.ARRAY_BUFFER, body.buffers[name]);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      }
      const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < packed.positions.length; i += 3) {
        for (let axis = 0; axis < 3; axis++) {
          min[axis] = Math.min(min[axis], packed.positions[i + axis]);
          max[axis] = Math.max(max[axis], packed.positions[i + axis]);
        }
      }
      body.meshBounds = { min, max };
      updateGroundHeight(body);
      body.drawCount = packed.vertexCount;
      const marker = jointMarkerPoints(body, activeJoint);
      if (!body.markerBuffers) body.markerBuffers = { position: gl.createBuffer(), normal: gl.createBuffer(), color: gl.createBuffer() };
      for (const [name, data] of [['position', marker.positions], ['normal', marker.normals], ['color', marker.colors]]) {
        gl.bindBuffer(gl.ARRAY_BUFFER, body.markerBuffers[name]);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      }
      body.markerCount = marker.count; body.markerSmall = marker.small; body.markerActive = marker.active;
    }
    function createFleshBuffers() {
      return { tri: { position: gl.createBuffer(), normal: gl.createBuffer(), color: gl.createBuffer() },
        line: { position: gl.createBuffer(), normal: gl.createBuffer(), color: gl.createBuffer() },
        dot: { position: gl.createBuffer(), normal: gl.createBuffer(), color: gl.createBuffer() } };
    }
    function disposeFlesh(body) {
      if (!gl || !body.fleshBuffers) return;
      for (const key of ['tri', 'line', 'dot']) for (const name of ['position', 'normal', 'color']) gl.deleteBuffer(body.fleshBuffers[key][name]);
      body.fleshBuffers = null;
    }
    function uploadFlesh(body, data) {
      body.fleshPoints = data ? data.points : null;
      updateGroundHeight(body);
      if (!gl) return;
      if (!data) { body.fleshCounts = null; return; }
      if (!body.fleshBuffers) body.fleshBuffers = createFleshBuffers();
      const put = (key, positions, normals, colors) => {
        for (const [name, arr] of [['position', positions], ['normal', normals], ['color', colors]]) {
          gl.bindBuffer(gl.ARRAY_BUFFER, body.fleshBuffers[key][name]);
          gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
        }
      };
      put('tri', data.triPositions, data.triNormals, data.triColors);
      put('line', data.linePositions, data.lineNormals, data.lineColors);
      put('dot', data.dotPositions, data.dotNormals, data.dotColors);
      body.fleshCounts = { tri: data.triCount, line: data.lineCount, dot: data.dotCount };
    }
    function disposeBody(body) {
      disposeFlesh(body);
      if (!gl || !body.buffers) return;
      gl.deleteBuffer(body.buffers.position); gl.deleteBuffer(body.buffers.normal); gl.deleteBuffer(body.buffers.color);
      if (body.markerBuffers) {
        gl.deleteBuffer(body.markerBuffers.position); gl.deleteBuffer(body.markerBuffers.normal); gl.deleteBuffer(body.markerBuffers.color);
      }
    }
    function uploadStatue(statue) {
      // Center vertices in the GPU position buffer so rotation/scale
      // naturally pivots around the object's geometric center. The source
      // vertex arrays are not modified.
      const ctr = statue.center || [0, 0, 0];
      let vertexCount = 0;
      for (const obj of statue.meshes) vertexCount += obj.faces.length * 3;
      const positions = new Float32Array(vertexCount * 3);
      const normals = new Float32Array(vertexCount * 3);
      const colors = new Float32Array(vertexCount * 3);
      const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      let cursor = 0;
      for (const obj of statue.meshes) {
        const vertices = obj.vertices;
        for (const face of obj.faces) {
          const q = face.map(index => vertices[index]);
          const a = q[0], b = q[1], cc = q[2];
          const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
          const vx = cc[0] - a[0], vy = cc[1] - a[1], vz = cc[2] - a[2];
          let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
          const length = Math.hypot(nx, ny, nz) || 1;
          nx /= length; ny /= length; nz /= length;
          for (const p of q) {
            positions[cursor] = p[0] - ctr[0]; normals[cursor] = nx; colors[cursor++] = STATUE_COLOR[0];
            positions[cursor] = p[1] - ctr[1]; normals[cursor] = ny; colors[cursor++] = STATUE_COLOR[1];
            positions[cursor] = p[2] - ctr[2]; normals[cursor] = nz; colors[cursor++] = STATUE_COLOR[2];
            for (let axis = 0; axis < 3; axis++) {
              min[axis] = Math.min(min[axis], p[axis] - ctr[axis]); max[axis] = Math.max(max[axis], p[axis] - ctr[axis]);
            }
          }
        }
      }
      if (!statue.buffers) statue.buffers = { position: gl.createBuffer(), normal: gl.createBuffer(), color: gl.createBuffer() };
      for (const [name, data] of [['position', positions], ['normal', normals], ['color', colors]]) {
        gl.bindBuffer(gl.ARRAY_BUFFER, statue.buffers[name]);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      }
      statue.meshBounds = { min, max };
      statue.drawCount = vertexCount;
    }
    function disposeStatue(statue) {
      if (!gl || !statue.buffers) return;
      gl.deleteBuffer(statue.buffers.position); gl.deleteBuffer(statue.buffers.normal); gl.deleteBuffer(statue.buffers.color);
      statue.buffers = null;
    }
    function drawFlesh(body, model, projection, view, selected, opacity, showPoints, showLinks) {
      const counts = body.fleshCounts;
      if (!counts || (!counts.tri && !counts.line && !counts.dot)) return;
      const alpha = Math.max(0, Math.min(1, Number.isFinite(opacity) ? opacity : 1));
      // Plain depth testing against the buffer the bodies filled: flesh is
      // hidden by bones it is behind and by flesh it is behind.
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      // At full opacity flesh is opaque and hides itself; below it, it blends so
      // you can see the bones through it, and stops writing depth so its own
      // pieces do not cut holes in each other.
      const transparent = alpha < 1;
      if (transparent) { gl.enable(gl.BLEND); gl.depthMask(false); }
      else { gl.disable(gl.BLEND); gl.depthMask(true); }
      gl.uniformMatrix4fv(uniform.model, false, new Float32Array(model));
      gl.uniformMatrix4fv(uniform.mvp, false, new Float32Array(multiply(projection, multiply(view, model))));
      gl.uniform3f(uniform.tint, 1, 1, 1);
      gl.uniform1f(uniform.alpha, alpha);
      if (counts.tri) {
        gl.uniform1f(uniform.pointSize, 1);
        gl.uniform1f(uniform.roundPoints, 0);
        bindAttributes(body.fleshBuffers.tri.position, body.fleshBuffers.tri.normal, body.fleshBuffers.tri.color);
        gl.drawArrays(TRIANGLES, 0, counts.tri);
      }
      if (counts.line && showLinks !== false) {
        gl.uniform1f(uniform.pointSize, 1);
        gl.uniform1f(uniform.roundPoints, 0);
        bindAttributes(body.fleshBuffers.line.position, body.fleshBuffers.line.normal, body.fleshBuffers.line.color);
        gl.drawArrays(LINES, 0, counts.line);
      }
      if (counts.dot && showPoints !== false) {
        gl.uniform1f(uniform.alpha, alpha);
        gl.uniform1f(uniform.pointSize, selected ? 12 : 9);
        gl.uniform1f(uniform.roundPoints, 1);
        bindAttributes(body.fleshBuffers.dot.position, body.fleshBuffers.dot.normal, body.fleshBuffers.dot.color);
        gl.drawArrays(POINTS, 0, counts.dot);
      }
      gl.depthFunc(gl.LESS);
      gl.depthMask(true);
      gl.enable(gl.BLEND);
    }
    function draw(bodies, statues, selectedId, selectedStatueId, showJoints, camera, fleshOpacity, showFleshPoints = true, showFleshLinks = true) {
      if (!gl || !program) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.floor(canvas.clientWidth * ratio));
      const height = Math.max(1, Math.floor(canvas.clientHeight * ratio));
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
      gl.viewport(0, 0, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const projection = projectionMatrix(width / height);
      const view = viewMatrix(camera);
      gl.useProgram(program);
      gl.uniformMatrix4fv(uniform.model, false, new Float32Array(identity()));
      gl.uniformMatrix4fv(uniform.mvp, false, new Float32Array(multiply(projection, view)));
      gl.uniform3f(uniform.tint, 1, 1, 1);
      // every pass states its own alpha: the grid is not part of the flesh and
      // must not inherit the flesh opacity from the previous frame
      gl.uniform1f(uniform.alpha, 1);
      gl.uniform1f(uniform.flat, 0);
      gl.uniform1f(uniform.pointSize, 1);
      gl.uniform1f(uniform.roundPoints, 0);
      bindAttributes(gridBuffers.position, gridBuffers.normal, gridBuffers.color);
      gl.drawArrays(LINES, 0, gridBuffers.count);
      for (const body of bodies) {
        if (!body.drawCount) continue;
        const model = bodyModel(body);
        gl.uniformMatrix4fv(uniform.model, false, new Float32Array(model));
        gl.uniformMatrix4fv(uniform.mvp, false, new Float32Array(multiply(projection, multiply(view, model))));
        gl.uniform3f(uniform.tint, ...(body.id === selectedId ? [1, 1, 1] : [0.79, 0.84, 0.88]));
        gl.uniform1f(uniform.alpha, 1);
        gl.uniform1f(uniform.pointSize, body.id === selectedId ? 9 : 7);
        gl.uniform1f(uniform.roundPoints, 0);
        bindAttributes(body.buffers.position, body.buffers.normal, body.buffers.color);
        gl.drawArrays(TRIANGLES, 0, body.drawCount);
        drawFlesh(body, model, projection, view, body.id === selectedId, fleshOpacity, showFleshPoints, showFleshLinks);
      }
      for (const statue of statues) {
        if (!statue.drawCount) continue;
        // Vertices are already centered in the buffer (uploadStatue
        // subtracts the object center), so rotation/scale naturally
        // pivots around the object's geometric center. Model matrix is
        // just: world position × rotation × scale.
        let model = scaleMatrix3(statue.scaleX, statue.scaleY, statue.scaleZ);   // S
        model = multiply(rotateX(statue.rotX * Math.PI / 180), model);           // Rx * S
        model = multiply(rotateY(statue.rotY * Math.PI / 180), model);           // Ry * Rx * S
        model = multiply(rotateZ(statue.rotZ * Math.PI / 180), model);           // Rz * Ry * Rx * S
        model = multiply(translate(statue.worldX, statue.worldY, statue.worldZ), model);  // Tw * Rz * Ry * Rx * S
        gl.uniformMatrix4fv(uniform.model, false, new Float32Array(model));
        gl.uniformMatrix4fv(uniform.mvp, false, new Float32Array(multiply(projection, multiply(view, model))));
        gl.uniform3f(uniform.tint, ...(selectedStatueId === statue.id ? [1, 1, 1] : STATUE_TINT));
        gl.uniform1f(uniform.alpha, statue.opacity);
        gl.uniform1f(uniform.pointSize, 1);
        gl.uniform1f(uniform.roundPoints, 0);
        bindAttributes(statue.buffers.position, statue.buffers.normal, statue.buffers.color);
        gl.drawArrays(TRIANGLES, 0, statue.drawCount);
      }
      const active = bodies.find(body => body.id === selectedId && body.drawCount);
      if (active) drawJointLayer(active, projection, view, showJoints, ratio);
    }

    return { init, uploadBody, uploadStatue, uploadFlesh, disposeBody, disposeStatue, draw, uploadOverlay, clearOverlay };
  }

  return { createRenderer };
})();
