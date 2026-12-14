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
      ui?.resetHistory();
      ui?.sync();
    };
    session.load = async () => {};
    ui = SkeletonFitFleshUI.createFleshUI({
      canvas, camera, getBody, getStore: session.storeFor,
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
