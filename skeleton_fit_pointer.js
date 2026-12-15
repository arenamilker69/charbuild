'use strict';

const SkeletonFitPointer = (() => {
  function bind(deps) {
    const { canvas, camera, statues, fleshUI, jointsUI, box, draw, selecting, boxSelectBones, clickMarker, clickScene, afterWheel, fast } = deps;
    let drag = null;
    function showBox(x1, y1, x2, y2) {
      const rect = canvas.getBoundingClientRect();
      box.hidden = false;
      box.style.left = `${Math.min(x1, x2) - rect.left}px`;
      box.style.top = `${Math.min(y1, y2) - rect.top}px`;
      box.style.width = `${Math.abs(x2 - x1)}px`;
      box.style.height = `${Math.abs(y2 - y1)}px`;
    }
    canvas.addEventListener('contextmenu', event => event.preventDefault());
    canvas.addEventListener('pointerdown', event => {
      if (event.button < 0 || event.button > 2) return;
      event.preventDefault();
      canvas.focus({ preventScroll: true });
      const left = event.button === 0;
      const start = (mode, axis) => {
        drag = { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, button: event.button, mode, axis, additive: event.shiftKey, moved: false };
        canvas.setPointerCapture(event.pointerId);
      };
      if (left && statues.gizmoOn() && statues.selected()) {
        const axis = statues.hitAxis(event.clientX, event.clientY, camera, canvas);
        const ring = axis ? null : statues.hitRing(event.clientX, event.clientY, camera, canvas);
        if (axis || ring) { start(axis ? 'statue-axis' : 'statue-ring', axis || ring); return; }
      }
      start(left && jointsUI.isPickActive() ? 'pick-joint' : left && fleshUI.isOpen() ? 'pick'
        : event.button === 1 || (left && event.shiftKey && !camera.freecam && !selecting()) ? 'pan' : left && selecting() ? 'select' : 'orbit');
    });
    canvas.addEventListener('pointermove', event => {
      if (!drag) {
        if (statues.gizmoOn()) {
          const axis = statues.hitAxis(event.clientX, event.clientY, camera, canvas);
          const ring = axis ? null : statues.hitRing(event.clientX, event.clientY, camera, canvas);
          statues.setHover(axis ? 'axis-' + axis : ring ? 'ring-' + ring : null);
          canvas.style.cursor = axis || ring ? 'grab' : '';
        }
        return;
      }
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      drag.x = event.clientX; drag.y = event.clientY;
      if (Math.hypot(drag.x - drag.startX, drag.y - drag.startY) >= 4) drag.moved = true;
      if (drag.mode === 'select' || drag.mode === 'pick') { if (drag.moved) showBox(drag.startX, drag.startY, drag.x, drag.y); return; }
      if (drag.mode === 'statue-axis' || drag.mode === 'statue-ring') {
        const move = drag.mode === 'statue-axis' ? statues.moveAlongAxis : statues.rotateAboutAxis;
        move(statues.selected(), drag.axis, [drag.x - dx, drag.y - dy], [drag.x, drag.y], camera, canvas);
        drag.moved = true;
        return;
      }
      if (drag.mode === 'pan') SkeletonFitCamera.dragPan(camera, dx, dy, canvas.clientHeight);
      else SkeletonFitCamera.dragRotate(camera, dx, dy);
      draw();
    });
    canvas.addEventListener('pointerup', event => {
      if (!drag) return;
      const done = drag, x = event.clientX, y = event.clientY;
      drag = null;
      box.hidden = true;
      if (done.button !== 0 || done.mode === 'statue-axis' || done.mode === 'statue-ring') return;
      if (done.moved) {
        if (done.mode === 'select') boxSelectBones(done.startX, done.startY, x, y, done.additive);
        else if (done.mode === 'pick') fleshUI.selectPointsInBox(done.startX, done.startY, x, y, done.additive);
      } else if (done.mode === 'pick-joint') jointsUI.pickAt(x, y);
      else if (!fleshUI.pickPoint(x, y, done.additive) && !clickMarker(x, y)) clickScene(x, y, done.additive);
    });
    canvas.addEventListener('pointercancel', () => { box.hidden = true; drag = null; });
    canvas.addEventListener('wheel', event => {
      event.preventDefault();
      SkeletonFitCamera.wheelMove(camera, event.deltaY, event.deltaMode, event.shiftKey || fast());
      afterWheel();
      draw();
    }, { passive: false });
  }
  return { bind };
})();

if (typeof module !== 'undefined') module.exports = SkeletonFitPointer;
