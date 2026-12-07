import type L from 'leaflet';

/**
 * Leaflet throws "Cannot read properties of undefined (reading '_leaflet_pos')"
 * when a view change (fitBounds / flyTo / setView / invalidateSize) or a pending
 * zoom/pan animation runs on a map that has already been removed (e.g. after
 * React unmount, Strict Mode double-mount, or switching tabs) or whose
 * container is hidden / not attached to the DOM yet.
 *
 * These helpers guard every such call.
 */
export function isMapAlive(map: L.Map | null | undefined): map is L.Map {
  if (!map) return false;
  const m = map as unknown as {
    _mapPane?: HTMLElement;
    _container?: HTMLElement;
    _loaded?: boolean;
  };
  if (!m._mapPane || !m._container) return false;
  if (!m._container.isConnected) return false;
  return true;
}

function hasSize(map: L.Map): boolean {
  try {
    const size = map.getSize();
    return size.x > 0 && size.y > 0;
  } catch {
    return false;
  }
}

export function safeFitBounds(
  map: L.Map | null | undefined,
  bounds: L.LatLngBoundsExpression,
  options?: L.FitBoundsOptions
): void {
  if (!isMapAlive(map)) return;
  try {
    const animate = hasSize(map) ? options?.animate : false;
    map.fitBounds(bounds, { ...options, animate });
  } catch (err) {
    console.warn('[leaflet-safe] fitBounds skipped:', err);
  }
}

export function safeFlyTo(
  map: L.Map | null | undefined,
  latlng: L.LatLngExpression,
  zoom?: number,
  options?: L.ZoomPanOptions
): void {
  if (!isMapAlive(map)) return;
  try {
    if (!hasSize(map)) {
      map.setView(latlng, zoom ?? map.getZoom(), { animate: false });
      return;
    }
    map.flyTo(latlng, zoom, options);
  } catch (err) {
    console.warn('[leaflet-safe] flyTo skipped:', err);
  }
}

export function safeSetView(
  map: L.Map | null | undefined,
  latlng: L.LatLngExpression,
  zoom?: number,
  options?: L.ZoomPanOptions
): void {
  if (!isMapAlive(map)) return;
  try {
    const animate = hasSize(map) ? options?.animate : false;
    map.setView(latlng, zoom ?? map.getZoom(), { ...options, animate });
  } catch (err) {
    console.warn('[leaflet-safe] setView skipped:', err);
  }
}

export function safeInvalidateSize(map: L.Map | null | undefined): void {
  if (!isMapAlive(map)) return;
  try {
    map.invalidateSize();
  } catch (err) {
    console.warn('[leaflet-safe] invalidateSize skipped:', err);
  }
}

/**
 * Stop running animations & listeners, then remove the map safely.
 *
 * Note: Leaflet's `map.remove()` cancels flyTo/pan animations but NOT the
 * pending zoom-animation timer (`setTimeout(_onZoomTransitionEnd, 250)`
 * scheduled by fitBounds/setView/zoom). When that timer fires after removal,
 * `_mapPane` is gone and Leaflet crashes with
 * "Cannot read properties of undefined (reading '_leaflet_pos')".
 * We neutralise those internal callbacks before removing the map.
 */
export function safeRemoveMap(map: L.Map | null | undefined): void {
  if (!map) return;
  try {
    map.stop();
  } catch {
    /* ignore */
  }
  const internal = map as unknown as Record<string, unknown>;
  const noop = () => {};
  internal._animatingZoom = false;
  internal._onZoomTransitionEnd = noop;
  internal._catchTransitionEnd = noop;
  internal._resetView = noop;
  internal._move = noop;
  internal._moveEnd = noop;
  internal._onPanTransitionStep = noop;
  internal._onPanTransitionEnd = noop;
  try {
    map.off();
    map.remove();
  } catch (err) {
    console.warn('[leaflet-safe] remove skipped:', err);
  }
}
