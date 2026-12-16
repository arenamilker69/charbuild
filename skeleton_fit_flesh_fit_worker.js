'use strict';

// Browser fallback for parallel low-point fits. Each worker owns an independent
// randomized search lineage; the caller assigns lineages across detected cores.
importScripts('skeleton_fit_flesh_fit_geom.js', 'skeleton_fit_flesh_wrap.js', 'skeleton_fit_flesh_fit.js');

self.onmessage = event => {
  const { verts, faces, midline, paddingPct, pointCount, seed, attempts } = event.data;
  try {
    const points = SkeletonFitFleshFit.fitHex(verts, midline, paddingPct, pointCount, faces, seed, attempts);
    self.postMessage({ points });
  } catch (error) {
    self.postMessage({ error: String(error && error.message || error) });
  }
};
