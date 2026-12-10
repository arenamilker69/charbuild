'use strict';

// Session glue for flesh: keeps the per-sex stores, wires the popup, and saves
// to the project server plus a browser-storage backup.
const SkeletonFitFleshSession = (() => {
  function create(deps) {
    const { canvas, camera, getBody, getSource, uploadFlesh, draw, getSurfacePoint } = deps;
    let ui = null, saveTimer = 0;
    const session = {
      stores: SkeletonFitFlesh.newStoreForSexes(),
      get ui() { return ui; }
    };
    session.storeFor = sex => session.stores[sex] || (session.stores[sex] = SkeletonFitFlesh.emptyStore());
    const storage = () => {
      try { return window.localStorage || null; } catch { return null; }
    };
    session.syncBody = body => {
      if (!body) return;
      const ids = ui && ui.sex() === body.sex ? ui.selected() : [];
      uploadFlesh(body, ids);
    };
    session.setStores = stores => {
      session.stores = stores;
      ui?.sync();
    };
    session.persist = () => {
      const local = storage();
      if (local) SkeletonFitFlesh.saveStore(local, session.stores);
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        fetch('api/flesh', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ flesh: SkeletonFitFlesh.serialize(session.stores) })
        }).catch(() => {});
      }, 400);
    };
    session.load = async () => {
      const namesBySex = {};
      for (const sex of SkeletonFitFlesh.SEXES) namesBySex[sex] = getSource(sex)?.rawMesh.objects.map(obj => obj.name) || [];
      let raw = null;
      try {
        const response = await fetch('api/flesh');
        if (response.ok) raw = (await response.json())?.flesh || null;
      } catch { raw = null; }
      if (!raw) {
        const local = storage();
        if (local) raw = SkeletonFitFlesh.loadStore(local);
      }
      if (!raw) return;
      try {
        session.stores = SkeletonFitFlesh.validateStore(raw, namesBySex);
      } catch {
        session.stores = SkeletonFitFlesh.newStoreForSexes();
      }
      ui?.sync();
    };
    ui = SkeletonFitFleshUI.createFleshUI({
      canvas, camera, getBody, getStore: session.storeFor,
      setStore: (sex, store) => { session.stores[sex] = store; },
      onChange: () => {
        const body = getBody();
        if (body) session.syncBody(body);
        session.persist();
        draw();
      },
      getSurfacePoint: () => (getSurfacePoint ? getSurfacePoint() : null)
    });
    return session;
  }
  return { create };
})();

if (typeof module !== 'undefined') module.exports = SkeletonFitFleshSession;
