'use strict';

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
    session.load = async () => {
      try {
        const response = await fetch('standard_flesh.json', { cache: 'no-store' });
        if (!response.ok) return false;
        const names = {};
        for (const sex of SkeletonFitFlesh.SEXES) names[sex] = (getSource && getSource(sex)?.rawMesh.objects.map(obj => obj.name)) || [];
        session.setStores(SkeletonFitFlesh.validateStore(await response.json(), names));
        return true;
      } catch (error) {
        console.warn('Standard flesh was not loaded: ' + error.message);
        return false;
      }
    };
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
