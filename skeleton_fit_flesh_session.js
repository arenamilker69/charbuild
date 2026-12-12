'use strict';

// Flesh stores for this page session. Nothing is saved automatically: flesh
// leaves the page only through an explicit Save scene, and comes back through
// Restore scene.
const SkeletonFitFleshSession = (() => {
  function create(deps) {
    const { canvas, camera, getBody, getSource, uploadFlesh, draw, getSurfacePoint } = deps;
    let ui = null;
    const session = {
      stores: SkeletonFitFlesh.newStoreForSexes(),
      get ui() { return ui; }
    };
    session.storeFor = sex => session.stores[sex] || (session.stores[sex] = SkeletonFitFlesh.emptyStore());
    session.syncBody = body => {
      if (!body) return;
      const ids = ui && ui.sex() === body.sex ? ui.selected() : [];
      uploadFlesh(body, ids);
    };
    session.setStores = stores => {
      session.stores = stores;
      ui?.sync();
    };
    session.load = async () => {};
    // The body is about to be rebuilt at a new size. Flesh is stored in metres
    // from a bone centre, and the body does not scale uniformly, so the offsets
    // are rescaled by how much each bone grew.
    session.carryThrough = rebuild => {
      const before = getBody();
      const scales = before ? SkeletonFitFlesh.captureBoneScales(before) : null;
      const result = rebuild();
      const after = getBody();
      if (!scales || !after || after.id !== before.id) return result;
      const store = session.storeFor(after.sex);
      if (SkeletonFitFlesh.carryToBody(store, scales, after)) {
        ui?.sync();
        session.syncBody(after);
      }
      return result;
    };
    ui = SkeletonFitFleshUI.createFleshUI({
      canvas, camera, getBody, carryThrough: session.carryThrough, getStore: session.storeFor,
      setStore: (sex, store) => { session.stores[sex] = store; },
      onChange: () => {
        const body = getBody();
        if (body) session.syncBody(body);
        draw();
      },
      getSurfacePoint: (bone) => (getSurfacePoint ? getSurfacePoint(bone) : null),
      getSource: getSource ? sex => getSource(sex) : null
    });
    return session;
  }
  return { create };
})();

if (typeof module !== 'undefined') module.exports = SkeletonFitFleshSession;
