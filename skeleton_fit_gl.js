'use strict';

const SkeletonFitGL = (() => {
  const { identity, multiply, translate, rotateX, rotateY, projectionMatrix, viewMatrix } = SkeletonFitCamera;
  const { updateGroundHeight, packGeometry, jointMarkerPoints } = SkeletonFitRig;

  function createRenderer(canvas) {
    const gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    let program = null, attribs = null, uniform = null, gridBuffers = null;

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
        uniform mat4 uMvp; uniform mat4 uModel; uniform vec3 uTint; uniform float uPointSize;
        varying vec3 vNormal; varying vec3 vColor;
        void main(){ gl_Position=uMvp*vec4(aPosition,1.0); gl_PointSize=uPointSize; vNormal=mat3(uModel)*aNormal; vColor=aColor*uTint; }
      `);
      const fragment = shader(gl.FRAGMENT_SHADER, `
        precision mediump float; varying vec3 vNormal; varying vec3 vColor; uniform float uRoundPoints;
        void main(){
          vec3 n=normalize(vNormal); if(!gl_FrontFacing)n=-n;
          vec3 light=normalize(vec3(-0.35,0.72,0.62));
          float diffuse=max(dot(n,light),0.0);
          float shade=0.73+0.27*diffuse;
          if(uRoundPoints>0.5){ vec2 q=gl_PointCoord-vec2(0.5); if(dot(q,q)>0.25) discard; }
          gl_FragColor=vec4(vColor*shade,1.0);
        }
      `);
      program = gl.createProgram();
      gl.attachShader(program, vertex); gl.attachShader(program, fragment); gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      attribs = { position: gl.getAttribLocation(program, 'aPosition'), normal: gl.getAttribLocation(program, 'aNormal'), color: gl.getAttribLocation(program, 'aColor') };
      uniform = {
        mvp: gl.getUniformLocation(program, 'uMvp'), model: gl.getUniformLocation(program, 'uModel'),
        tint: gl.getUniformLocation(program, 'uTint'), pointSize: gl.getUniformLocation(program, 'uPointSize'), roundPoints: gl.getUniformLocation(program, 'uRoundPoints')
      };
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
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
      body.markerCount = marker.count;
    }
    function disposeBody(body) {
      if (!gl || !body.buffers) return;
      gl.deleteBuffer(body.buffers.position); gl.deleteBuffer(body.buffers.normal); gl.deleteBuffer(body.buffers.color);
      if (body.markerBuffers) {
        gl.deleteBuffer(body.markerBuffers.position); gl.deleteBuffer(body.markerBuffers.normal); gl.deleteBuffer(body.markerBuffers.color);
      }
    }
    function draw(bodies, selectedId, showJoints, camera) {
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
      gl.uniform1f(uniform.pointSize, 1);
      gl.uniform1f(uniform.roundPoints, 0);
      bindAttributes(gridBuffers.position, gridBuffers.normal, gridBuffers.color);
      gl.drawArrays(gl.LINES, 0, gridBuffers.count);
      for (const body of bodies) {
        if (!body.drawCount) continue;
        const model = multiply(translate(body.worldX, body.worldY, body.worldZ), multiply(rotateY(body.yaw * Math.PI / 180), rotateX(body.tilt * Math.PI / 180)));
        gl.uniformMatrix4fv(uniform.model, false, new Float32Array(model));
        gl.uniformMatrix4fv(uniform.mvp, false, new Float32Array(multiply(projection, multiply(view, model))));
        gl.uniform3f(uniform.tint, ...(body.id === selectedId ? [1, 1, 1] : [0.79, 0.84, 0.88]));
        gl.uniform1f(uniform.pointSize, body.id === selectedId ? 9 : 7);
        gl.uniform1f(uniform.roundPoints, 0);
        bindAttributes(body.buffers.position, body.buffers.normal, body.buffers.color);
        gl.drawArrays(gl.TRIANGLES, 0, body.drawCount);
        if (body.id === selectedId && showJoints && body.markerCount) {
          gl.uniform1f(uniform.roundPoints, 1);
          bindAttributes(body.markerBuffers.position, body.markerBuffers.normal, body.markerBuffers.color);
          gl.drawArrays(gl.POINTS, 0, body.markerCount);
        }
      }
    }

    return { init, uploadBody, disposeBody, draw };
  }

  return { createRenderer };
})();
