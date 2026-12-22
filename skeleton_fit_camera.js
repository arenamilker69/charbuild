'use strict';

const SkeletonFitCamera = (() => {
  const MIN_DISTANCE = 0.15;
  const MAX_DISTANCE = 25;
  const CLOSEST = 0.0001;
  const FOV = 0.67;
  const NEAR = 0.1;
  const FAR = 100;
  const BASE_SPEED = 0.75;
  const FAST_MULT = 4;
  const SCROLL_STEP = 0.18;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

  function identity() {
    return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  }
  function multiply(a, b) {
    const out = new Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
    }
    return out;
  }
  function translate(x, y, z) {
    const m = identity();
    m[12] = x; m[13] = y; m[14] = z;
    return m;
  }
  function rotateX(a) {
    const c = Math.cos(a), s = Math.sin(a);
    return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1];
  }
  function rotateY(a) {
    const c = Math.cos(a), s = Math.sin(a);
    return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
  }
  function rotateZ(a) {
    const c = Math.cos(a), s = Math.sin(a);
    return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  }
  function perspective(fov, aspect, near, far) {
    const f = 1 / Math.tan(fov * 0.5), nf = 1 / (near - far);
    return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
  }
  function lookAt(eyePos, centerPos, upVec) {
    const normalize = v => { const d = Math.hypot(...v) || 1; return v.map(x => x / d); };
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const z = normalize(eyePos.map((v, i) => v - centerPos[i]));
    const x = normalize(cross(upVec, z));
    const y = cross(z, x);
    return [
      x[0], y[0], z[0], 0,
      x[1], y[1], z[1], 0,
      x[2], y[2], z[2], 0,
      -x.reduce((s, v, i) => s + v * eyePos[i], 0),
      -y.reduce((s, v, i) => s + v * eyePos[i], 0),
      -z.reduce((s, v, i) => s + v * eyePos[i], 0),
      1
    ];
  }
  function rotatePoint(point, pivot, degrees) {
    let x = point[0] - pivot[0], y = point[1] - pivot[1], z = point[2] - pivot[2];
    const rx = degrees[0] * Math.PI / 180, ry = degrees[1] * Math.PI / 180, rz = degrees[2] * Math.PI / 180;
    let c = Math.cos(rx), s = Math.sin(rx); [y, z] = [y * c - z * s, y * s + z * c];
    c = Math.cos(ry); s = Math.sin(ry); [x, z] = [x * c + z * s, -x * s + z * c];
    c = Math.cos(rz); s = Math.sin(rz); [x, y] = [x * c - y * s, x * s + y * c];
    return [x + pivot[0], y + pivot[1], z + pivot[2]];
  }
  function basis(cam) {
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw);
    const forward = [-cp * sy, -sp, -cp * cy];
    const right = [cy, 0, -sy];
    const up = [
      right[1] * forward[2] - right[2] * forward[1],
      right[2] * forward[0] - right[0] * forward[2],
      right[0] * forward[1] - right[1] * forward[0]
    ];
    return { forward, right, up };
  }
  function orbitEye(cam) {
    const { forward } = basis(cam);
    return [
      cam.target[0] - forward[0] * cam.distance,
      cam.target[1] - forward[1] * cam.distance,
      cam.target[2] - forward[2] * cam.distance
    ];
  }
  function createCamera() {
    const cam = {
      yaw: 0.16, pitch: 0.10, distance: 4.1, target: [0, 0.86, 0],
      position: [0, 0, 0], freecam: false,
      start: [0.16, 0.10, 4.1, 0, 0.86, 0]
    };
    cam.position = orbitEye(cam);
    return cam;
  }
  function eye(cam) {
    return cam.freecam ? cam.position.slice() : orbitEye(cam);
  }
  function center(cam) {
    if (!cam.freecam) return cam.target.slice();
    const { forward } = basis(cam);
    return [cam.position[0] + forward[0], cam.position[1] + forward[1], cam.position[2] + forward[2]];
  }
  function viewMatrix(cam) {
    return lookAt(eye(cam), center(cam), [0, 1, 0]);
  }
  function projectionMatrix(aspect, cam) {
    const distance = cam ? cam.distance : 1, reach = Math.max(1, distance / MAX_DISTANCE);
    return perspective(FOV, aspect, NEAR * reach * Math.min(1, distance / 0.5), FAR * reach);
  }
  function projectPoint(cam, point, rect) {
    const width = Math.max(1, rect.width), height = Math.max(1, rect.height);
    const matrix = multiply(projectionMatrix(width / height, cam), viewMatrix(cam));
    const [x, y, z] = point;
    const clipX = matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12];
    const clipY = matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13];
    const clipW = matrix[3] * x + matrix[7] * y + matrix[11] * z + matrix[15];
    if (clipW <= 0) return null;
    return [rect.left + (clipX / clipW + 1) * 0.5 * width, rect.top + (1 - clipY / clipW) * 0.5 * height];
  }
  function screenRay(cam, x, y, rect) {
    const width = Math.max(1, rect.width), height = Math.max(1, rect.height);
    const { forward, right, up } = basis(cam);
    const eyePos = eye(cam);
    const tanHalf = Math.tan(FOV * 0.5);
    const nx = (2 * (x - rect.left) / width - 1) * tanHalf * width / height;
    const ny = (1 - 2 * (y - rect.top) / height) * tanHalf;
    const dir = forward.map((n, i) => n + nx * right[i] + ny * up[i]);
    const length = Math.hypot(...dir) || 1;
    return { eye: eyePos, dir: dir.map(n => n / length) };
  }
  function toggleFreecam(cam, focusDistanceFn) {
    if (!cam.freecam) {
      cam.position = orbitEye(cam);
      cam.freecam = true;
      return true;
    }
    const { forward } = basis(cam);
    const raw = typeof focusDistanceFn === 'function' ? focusDistanceFn(cam, forward) : cam.distance;
    const dist = clamp(Number.isFinite(raw) && raw > 0 ? raw : cam.distance, MIN_DISTANCE, MAX_DISTANCE);
    cam.distance = dist;
    cam.target = [
      cam.position[0] + forward[0] * dist,
      cam.position[1] + forward[1] * dist,
      cam.position[2] + forward[2] * dist
    ];
    cam.pitch = clamp(cam.pitch, -1.45, 1.45);
    cam.freecam = false;
    return false;
  }
  function stepFreecam(cam, keys, dt) {
    if (!cam.freecam || dt <= 0) return false;
    const { forward, right } = basis(cam);
    let mx = 0, my = 0, mz = 0;
    if (keys.w) { mx += forward[0]; my += forward[1]; mz += forward[2]; }
    if (keys.s) { mx -= forward[0]; my -= forward[1]; mz -= forward[2]; }
    if (keys.d) { mx += right[0]; my += right[1]; mz += right[2]; }
    if (keys.a) { mx -= right[0]; my -= right[1]; mz -= right[2]; }
    if (keys.space) my += 1;
    if (keys.ctrl) my -= 1;
    const len = Math.hypot(mx, my, mz);
    if (len < 1e-8) return false;
    const speed = BASE_SPEED * (keys.shift ? FAST_MULT : 1);
    const scale = (speed * dt) / Math.max(1, len);
    cam.position[0] += mx * scale;
    cam.position[1] += my * scale;
    cam.position[2] += mz * scale;
    return true;
  }
  function stepForward(cam, steps, shiftKey) {
    const { forward } = basis(cam);
    const dist = steps * SCROLL_STEP * (shiftKey ? FAST_MULT : 1);
    cam.position[0] += forward[0] * dist;
    cam.position[1] += forward[1] * dist;
    cam.position[2] += forward[2] * dist;
  }
  function normalizeWheelPixels(deltaY, deltaMode) {
    if (deltaMode === 1) return deltaY * 33;
    if (deltaMode === 2) return deltaY * 400;
    return deltaY;
  }
  function wheelMove(cam, deltaY, deltaMode, shiftKey) {
    const pixels = normalizeWheelPixels(deltaY, deltaMode);
    if (!pixels) return;
    if (cam.freecam) {
      stepForward(cam, clamp(-pixels / 100, -2.5, 2.5), shiftKey);
      return;
    }
    cam.distance = Math.max(CLOSEST, cam.distance * Math.exp(pixels * 0.0007));
  }
  function dragRotate(cam, dx, dy) {
    const maxPitch = cam.freecam ? 1.54 : 1.45;
    const yawRate = cam.freecam ? 0.0045 : 0.0065;
    const pitchRate = cam.freecam ? 0.0038 : 0.005;
    cam.yaw -= dx * yawRate;
    cam.pitch = clamp(cam.pitch + dy * pitchRate, -maxPitch, maxPitch);
  }
  function dragPan(cam, dx, dy, viewportHeight) {
    const { right, up } = basis(cam);
    const refDist = cam.freecam ? Math.max(1.5, Math.hypot(
      cam.position[0] - cam.target[0],
      cam.position[1] - cam.target[1],
      cam.position[2] - cam.target[2]
    )) : cam.distance;
    const scale = refDist / Math.max(200, viewportHeight);
    if (cam.freecam) {
      cam.position[0] -= dx * scale * right[0] - dy * scale * up[0];
      cam.position[1] -= dx * scale * right[1] - dy * scale * up[1];
      cam.position[2] -= dx * scale * right[2] - dy * scale * up[2];
      return;
    }
    cam.target[0] -= dx * scale * right[0];
    cam.target[2] -= dx * scale * right[2];
    cam.target[1] += dy * scale;
  }
  function fitBounds(cam, boxes, aspect) {
    if (!boxes.length) return;
    const min = [0, 1, 2].map(axis => Math.min(...boxes.map(box => box.min[axis])));
    const max = [0, 1, 2].map(axis => Math.max(...boxes.map(box => box.max[axis])));
    const spans = max.map((value, axis) => value - min[axis]);
    cam.target = min.map((value, axis) => (value + max[axis]) * 0.5);
    const tan = Math.tan(FOV * 0.5);
    const projectedWidth = Math.abs(Math.cos(cam.yaw)) * spans[0] + Math.abs(Math.sin(cam.yaw)) * spans[2];
    const projectedHeight = Math.abs(Math.cos(cam.pitch)) * spans[1] + Math.abs(Math.sin(cam.pitch)) * spans[2];
    const horizontal = projectedWidth / (2 * tan * Math.max(0.5, aspect));
    const vertical = projectedHeight / (2 * tan);
    const need = Math.max(horizontal, vertical);
    cam.distance = (need < 0.7 ? need * 2.4 / 0.7 : Math.max(2.4, need)) * 1.2;
    cam.position = orbitEye(cam);
  }
  function reset(cam) {
    [cam.yaw, cam.pitch, cam.distance, cam.target[0], cam.target[1], cam.target[2]] = cam.start;
    cam.position = orbitEye(cam);
  }
  function isTextEditingTarget(target) {
    if (!target || typeof target.tagName !== 'string') return false;
    if (target.isContentEditable) return true;
    const tag = target.tagName.toUpperCase();
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT') {
      const type = (target.type || 'text').toLowerCase();
      return !['range', 'checkbox', 'radio', 'button', 'submit', 'file'].includes(type);
    }
    return false;
  }
  function createKeyController(cam, options) {
    const keys = { w: false, a: false, s: false, d: false, space: false, ctrl: false, shift: false };
    let raf = 0, lastTime = 0;
    const rafFn = options.requestAnimationFrame || (cb => requestAnimationFrame(cb));
    const cancelFn = options.cancelAnimationFrame || (id => cancelAnimationFrame(id));
    const nowFn = options.now || (() => performance.now());
    const hasMove = () => keys.w || keys.a || keys.s || keys.d || keys.space || keys.ctrl;
    function clear() {
      keys.w = keys.a = keys.s = keys.d = keys.space = keys.ctrl = keys.shift = false;
      if (raf) { cancelFn(raf); raf = 0; }
      lastTime = 0;
    }
    function frame(now) {
      raf = 0;
      if (!cam.freecam || !hasMove()) { lastTime = 0; return; }
      const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : (1 / 60);
      lastTime = now;
      if (stepFreecam(cam, keys, dt)) options.onDraw();
      raf = rafFn(frame);
    }
    function ensureLoop() {
      if (!cam.freecam || raf || !hasMove()) return;
      lastTime = nowFn();
      raf = rafFn(frame);
    }
    function handleKeyDown(event) {
      if (event.metaKey || event.altKey || isTextEditingTarget(event.target)) return false;
      const k = (event.key || '').toLowerCase();
      if (k === 'f' && !event.ctrlKey) {
        if (event.preventDefault) event.preventDefault();
        if (!event.repeat) options.onToggle();
        return true;
      }
      if (!cam.freecam) return false;
      keys.shift = Boolean(event.shiftKey);
      let handled = false;
      if (k === 'w') { keys.w = true; handled = true; }
      else if (k === 'a') { keys.a = true; handled = true; }
      else if (k === 's') { keys.s = true; handled = true; }
      else if (k === 'd') { keys.d = true; handled = true; }
      else if (event.code === 'Space' || event.key === ' ') { keys.space = true; handled = true; }
      else if (event.key === 'Control' || event.code === 'ControlLeft' || event.code === 'ControlRight') { keys.ctrl = true; handled = true; }
      else if (event.key === 'Shift' || event.code === 'ShiftLeft' || event.code === 'ShiftRight') { keys.shift = true; handled = true; }
      if (handled) {
        if (event.preventDefault) event.preventDefault();
        ensureLoop();
      }
      return handled;
    }
    function handleKeyUp(event) {
      if (cam.freecam && lastTime && hasMove()) {
        const now = nowFn();
        const dt = Math.min((now - lastTime) / 1000, 0.05);
        if (dt > 0 && stepFreecam(cam, keys, dt)) options.onDraw();
        lastTime = now;
      }
      const k = (event.key || '').toLowerCase();
      keys.shift = Boolean(event.shiftKey);
      if (event.key === 'Control' || event.code === 'ControlLeft' || event.code === 'ControlRight') keys.ctrl = Boolean(event.ctrlKey);
      else if (!event.ctrlKey) keys.ctrl = false;
      if (k === 'w') keys.w = false;
      else if (k === 'a') keys.a = false;
      else if (k === 's') keys.s = false;
      else if (k === 'd') keys.d = false;
      else if (event.code === 'Space' || event.key === ' ') keys.space = false;
      if (!hasMove()) {
        if (raf) { cancelFn(raf); raf = 0; }
        lastTime = 0;
      }
    }
    return { keys, clear, handleKeyDown, handleKeyUp };
  }

  return {
    MIN_DISTANCE, MAX_DISTANCE, CLOSEST, FOV, NEAR, FAR, BASE_SPEED, FAST_MULT, SCROLL_STEP,
    identity, multiply, translate, rotateX, rotateY, rotateZ, perspective, lookAt, rotatePoint,
    basis, orbitEye, createCamera, eye, center, viewMatrix, projectionMatrix,
    projectPoint, screenRay, toggleFreecam, stepFreecam, stepForward, wheelMove,
    dragRotate, dragPan, fitBounds, reset, isTextEditingTarget, createKeyController
  };
})();

if (typeof module !== 'undefined') module.exports = SkeletonFitCamera;
