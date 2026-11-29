// The tactical map: MapLibre GL with a basemap built from the City's own road
// network (bundled, so it renders with no tile server and no signal), plus
// optional City 2023 orthophoto and ECCC snow radar overlays.
//
// Live City status is applied as per-segment feature-state, so a refresh
// changes a few hundred numbers instead of re-uploading geometry.

import maplibregl, { type Map as MLMap, type GeoJSONSource, type StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type * as GeoJSON from 'geojson';
import type { RoadsDoc, Stop } from '../data/schema.ts';
import type { LngLat } from '../core/geo.ts';
import { bboxOf } from '../core/geo.ts';
import { radarTileUrl } from '../intel/weather.ts';
import type { StopStatus } from '../data/events.ts';

const ORTHO = 'https://gisapps.barrie.ca/image/rest/services/Public/Barrie_Ortho_2023_10cm_Cache_WebMercator/MapServer/tile/{z}/{y}/{x}';

// Tactical palette. HUD green is the route and the target; amber is a
// customer note or a warning; red is blocked; cyan is a friendly unit (City
// trucks). Done driveways fade back into the map.
export const COLORS = {
  void: '#060908',
  road: '#1f2a25',
  roadSec: '#28362f',
  roadHi: '#33463c',
  casing: '#0a0f0d',
  label: '#8fa79a',
  hud: '#3dff7a',
  hudDim: '#1f7a42',
  amber: '#ffb000',
  done: '#4f6b5c',
  note: '#ffb000',
  blocked: '#ff3b30',
  city: '#3fd0ff',
  pendingFill: '#0b1410',
};

/** Camera framing for drive mode, in CSS pixels of the map container. */
export interface CamPadding {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

type FC = GeoJSON.FeatureCollection;

export interface MapApi {
  map: MLMap;
  ready: Promise<void>;
  setStops(stops: Stop[], status: Map<number, StopStatus>, next: number | null, order: number[]): void;
  setSpine(coords: LngLat[]): void;
  setTractor(pos: LngLat | null, heading: number | null, accuracy: number | null, stale?: boolean): void;
  setTrail(coords: LngLat[]): void;
  setBeacon(pos: LngLat | null, label: string): void;
  /** Drive camera: 'chase' 3-D behind the tractor, 'top' flat and wider. */
  chase(pos: LngLat, heading: number | null, mode: 'chase' | 'top', pad: CamPadding): void;
  /** Frame a set of points (tactical view), north up. */
  frame(points: LngLat[], pad: CamPadding): void;
  setServiceAges(serviced: Map<number, number>, opStart: number | null, now: number): void;
  setVehicles(trails: { vehicle: string; coords: LngLat[]; last: number }[], now: number): void;
  setImagery(on: boolean): void;
  setRadar(on: boolean, stamp: number): void;
  follow(pos: LngLat, heading: number | null, drive: boolean): void;
  overview(points: LngLat[], bottomPad?: number): void;
  resize(): void;
}

function style(): StyleSpecification {
  return {
    version: 8,
    glyphs: `${location.origin}/fonts/{fontstack}/{range}.pbf`,
    sources: {},
    layers: [{ id: 'bg', type: 'background', paint: { 'background-color': COLORS.void } }],
  };
}

export function createMap(container: HTMLElement, roads: RoadsDoc, stops: Stop[], onSourceError?: (source: string) => void): MapApi {
  const bb = bboxOf(stops.map((s) => s.target), 300);
  const map = new maplibregl.Map({
    container,
    style: style(),
    bounds: [bb.w, bb.s, bb.e, bb.n],
    attributionControl: false,
    pitchWithRotate: true,
    dragRotate: true,
    maxZoom: 21.5,
    minZoom: 11,
    fadeDuration: 0,
    // Battery: render only when something changes.
    renderWorldCopies: false,
  });
  map.touchZoomRotate.enableRotation();

  const roadFC: FC = {
    type: 'FeatureCollection',
    features: roads.segments.map((s) => ({
      type: 'Feature',
      id: s.id,
      properties: { id: s.id, name: s.name, cls: s.plowClass ?? 'X', route: s.plowRoute ?? 0 },
      geometry: s.lines.length === 1 ? { type: 'LineString', coordinates: s.lines[0] } : { type: 'MultiLineString', coordinates: s.lines },
    })),
  };

  const parcelsFC: FC = {
    type: 'FeatureCollection',
    features: stops.filter((s) => s.parcel).map((s) => ({ type: 'Feature', properties: { seq: s.seq }, geometry: { type: 'Polygon', coordinates: [s.parcel!] } })),
  };
  const drivewaysFC = (status?: Map<number, StopStatus>, next?: number | null): FC => ({
    type: 'FeatureCollection',
    features: stops.flatMap((s) =>
      s.driveways.map((d) => ({
        type: 'Feature' as const,
        properties: { seq: s.seq, st: s.seq === next ? 'next' : (status?.get(s.seq) ?? 'pending') },
        geometry: { type: 'Polygon' as const, coordinates: [d.polygon] },
      })),
    ),
  });

  map.on('error', (e: { sourceId?: string }) => {
    if (e.sourceId && onSourceError) onSourceError(e.sourceId);
  });
  let radarStamp = 0;

  const ready = new Promise<void>((resolve) => {
    map.on('load', () => {
      map.addSource('ortho', { type: 'raster', tiles: [ORTHO], tileSize: 256, minzoom: 11, maxzoom: 22, attribution: 'Imagery © City of Barrie (2023)' });
      map.addLayer({ id: 'ortho', type: 'raster', source: 'ortho', layout: { visibility: 'none' }, paint: { 'raster-opacity': 0.82, 'raster-brightness-max': 0.62, 'raster-saturation': -0.35, 'raster-contrast': 0.08 } });

      map.addSource('roads', { type: 'geojson', data: roadFC, promoteId: 'id' });
      map.addLayer({
        id: 'road-casing',
        type: 'line',
        source: 'roads',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': COLORS.casing, 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 12, 2, 16, 14, 19, 48, 21, 120] },
      });
      map.addLayer({
        id: 'road',
        type: 'line',
        source: 'roads',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['match', ['get', 'cls'], 'P', COLORS.roadHi, 'S', COLORS.roadSec, COLORS.road],
          'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 12, 1, 16, 10, 19, 40, 21, 104],
        },
      });
      // City service glow: brightest for the last 2 h, fading to 12 h; none otherwise.
      map.addLayer({
        id: 'road-service',
        type: 'line',
        source: 'roads',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': COLORS.city,
          'line-blur': ['interpolate', ['linear'], ['zoom'], 13, 1, 18, 6],
          'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 12, 1.5, 16, 5, 19, 14, 21, 30],
          'line-opacity': [
            'case',
            ['==', ['coalesce', ['feature-state', 'age'], -1], -1],
            0,
            ['interpolate', ['linear'], ['feature-state', 'age'], 0, 0.95, 120, 0.7, 480, 0.3, 720, 0.12, 721, 0],
          ],
        },
      });
      map.addLayer({
        id: 'road-label',
        type: 'symbol',
        source: 'roads',
        minzoom: 14.5,
        layout: {
          'symbol-placement': 'line',
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 15, 10, 19, 15],
          'text-letter-spacing': 0.18,
          'text-max-angle': 30,
          'symbol-spacing': 320,
        },
        paint: { 'text-color': COLORS.label, 'text-halo-color': COLORS.void, 'text-halo-width': 1.6 },
      });

      map.addSource('parcels', { type: 'geojson', data: parcelsFC });
      map.addLayer({ id: 'parcel', type: 'line', source: 'parcels', minzoom: 15.5, paint: { 'line-color': '#2f4a3c', 'line-width': 1, 'line-dasharray': [2, 2], 'line-opacity': 0.8 } });

      map.addSource('driveways', { type: 'geojson', data: drivewaysFC() });
      map.addLayer({
        id: 'driveway',
        type: 'fill',
        source: 'driveways',
        minzoom: 15,
        paint: {
          'fill-color': ['match', ['get', 'st'], 'next', COLORS.hud, 'done', COLORS.done, 'deferred', COLORS.note, 'blocked', COLORS.blocked, '#2a5a40'],
          'fill-opacity': ['match', ['get', 'st'], 'next', 0.45, 'done', 0.35, 0.4],
        },
      });
      map.addLayer({
        id: 'driveway-edge',
        type: 'line',
        source: 'driveways',
        minzoom: 15,
        paint: { 'line-color': ['match', ['get', 'st'], 'next', COLORS.hud, 'done', COLORS.done, '#3d8a5c'], 'line-width': ['match', ['get', 'st'], 'next', 2.5, 1] },
      });

      // The radar is a 1 km product: a few z9 tiles cover the whole city and
      // are stretched for closer zooms — far fewer requests to ECCC than one
      // per street-level tile, so far fewer chances for one to fail.
      map.addSource('radar', { type: 'raster', tiles: [radarTileUrl()], tileSize: 256, maxzoom: 9, attribution: 'Radar © ECCC' });
      map.addLayer({ id: 'radar', type: 'raster', source: 'radar', layout: { visibility: 'none' }, paint: { 'raster-opacity': 0.7, 'raster-fade-duration': 0, 'raster-resampling': 'nearest' } });

      // The tractor's own path tonight: a glowing trail, newest end brightest.
      map.addSource('trail', { type: 'geojson', data: empty(), lineMetrics: true });
      map.addLayer({
        id: 'trail',
        type: 'line',
        source: 'trail',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-width': ['interpolate', ['linear'], ['zoom'], 13, 2, 18, 7],
          'line-blur': 1,
          'line-gradient': ['interpolate', ['linear'], ['line-progress'], 0, 'rgba(255,176,0,0)', 0.6, 'rgba(255,176,0,0.3)', 1, 'rgba(255,214,120,0.85)'],
        },
      });

      map.addSource('vehicles', { type: 'geojson', data: empty() });
      map.addLayer({
        id: 'vehicle-halo',
        type: 'circle',
        source: 'vehicles',
        filter: ['==', ['geometry-type'], 'Point'],
        paint: { 'circle-radius': 20, 'circle-color': COLORS.city, 'circle-blur': 1, 'circle-opacity': ['interpolate', ['linear'], ['get', 'age'], 0, 0.45, 60, 0] },
      });
      map.addLayer({
        id: 'vehicle-trail',
        type: 'line',
        source: 'vehicles',
        filter: ['==', ['geometry-type'], 'LineString'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': COLORS.city, 'line-width': 3, 'line-dasharray': [1, 1.2], 'line-opacity': ['interpolate', ['linear'], ['get', 'age'], 0, 0.95, 60, 0.15] },
      });
      map.addLayer({
        id: 'vehicle',
        type: 'circle',
        source: 'vehicles',
        filter: ['==', ['geometry-type'], 'Point'],
        paint: { 'circle-radius': 7, 'circle-color': '#06222c', 'circle-stroke-color': COLORS.city, 'circle-stroke-width': 3, 'circle-opacity': ['interpolate', ['linear'], ['get', 'age'], 0, 1, 60, 0.35], 'circle-stroke-opacity': ['interpolate', ['linear'], ['get', 'age'], 0, 1, 60, 0.35] },
      });

      map.addSource('spine', { type: 'geojson', data: empty(), lineMetrics: true });
      map.addLayer({
        id: 'spine-glow',
        type: 'line',
        source: 'spine',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': COLORS.hud, 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 6, 18, 24], 'line-blur': 10, 'line-opacity': 0.28 },
      });
      map.addLayer({
        id: 'spine',
        type: 'line',
        source: 'spine',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-width': ['interpolate', ['linear'], ['zoom'], 13, 3, 18, 8],
          'line-gradient': ['interpolate', ['linear'], ['line-progress'], 0, 'rgba(61,255,122,1)', 0.45, 'rgba(61,255,122,0.85)', 1, 'rgba(61,255,122,0.15)'],
        },
      });
      // Direction chevrons along the path to the next targets.
      map.addImage('chev', chevron(), { pixelRatio: 2 });
      map.addLayer({
        id: 'spine-chev',
        type: 'symbol',
        source: 'spine',
        layout: { 'symbol-placement': 'line', 'symbol-spacing': 46, 'icon-image': 'chev', 'icon-size': ['interpolate', ['linear'], ['zoom'], 14, 0.55, 18, 1], 'icon-allow-overlap': true, 'icon-rotation-alignment': 'map' },
        paint: { 'icon-opacity': 0.95 },
      });

      map.addSource('stops', { type: 'geojson', data: empty() });
      map.addLayer({
        id: 'stop-dot',
        type: 'circle',
        source: 'stops',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 13, ['match', ['get', 'st'], 'next', 6, 3], 18, ['match', ['get', 'st'], 'next', 13, 9]],
          'circle-color': ['match', ['get', 'st'], 'next', COLORS.hud, 'done', COLORS.done, 'deferred', COLORS.note, 'blocked', COLORS.blocked, COLORS.pendingFill],
          'circle-stroke-color': ['match', ['get', 'st'], 'done', COLORS.done, 'deferred', COLORS.note, 'blocked', COLORS.blocked, 'next', '#eafff0', COLORS.hud],
          'circle-stroke-width': ['match', ['get', 'st'], 'next', 3, 'done', 1, 2],
          'circle-opacity': ['match', ['get', 'st'], 'done', 0.7, 1],
        },
      });
      map.addLayer({
        id: 'stop-label',
        type: 'symbol',
        source: 'stops',
        minzoom: 15,
        layout: {
          'text-field': ['to-string', ['get', 'seq']],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 15, 10, 19, 15],
          'text-offset': [0, -1.35],
          'text-allow-overlap': false,
          'symbol-sort-key': ['get', 'rank'],
        },
        paint: {
          'text-color': ['match', ['get', 'st'], 'next', COLORS.hud, 'done', COLORS.done, 'deferred', COLORS.note, 'blocked', COLORS.blocked, '#cfe9da'],
          'text-halo-color': COLORS.void,
          'text-halo-width': 2,
        },
      });

      map.addSource('tractor', { type: 'geojson', data: empty() });
      map.addLayer({
        id: 'tractor-acc',
        type: 'circle',
        source: 'tractor',
        paint: {
          'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 10, ['/', ['get', 'accPx10'], 1], 22, ['*', ['get', 'accPx10'], 4096]],
          'circle-color': COLORS.amber,
          'circle-opacity': 0.08,
          'circle-stroke-color': COLORS.amber,
          'circle-stroke-opacity': 0.35,
          'circle-stroke-width': 1,
          'circle-pitch-alignment': 'map',
        },
      });
      // Range rings at 50 m and 100 m around the tractor.
      for (const [id, m] of [['ring-50', 50], ['ring-100', 100]] as const) {
        map.addLayer({
          id,
          type: 'circle',
          source: 'tractor',
          paint: {
            'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 10, ['*', ['get', 'px10m'], m], 22, ['*', ['get', 'px10m'], m * 4096]],
            'circle-color': 'rgba(0,0,0,0)',
            'circle-stroke-color': COLORS.hud,
            'circle-stroke-width': 1,
            'circle-stroke-opacity': m === 50 ? 0.32 : 0.18,
            'circle-pitch-alignment': 'map',
          },
        });
      }
      resolve();
    });
  });

  // Tractor: a DOM marker so its chevron can rotate smoothly with CSS.
  const tractorEl = document.createElement('div');
  tractorEl.className = 'tractor';
  tractorEl.innerHTML = `<svg viewBox="0 0 56 56" width="52" height="52" aria-hidden="true"><circle cx="28" cy="28" r="26" fill="none" stroke="#3dff7a" stroke-opacity=".35" stroke-width="1.5" stroke-dasharray="3 5"/><path d="M28 5 L33 24 L48 33 L48 37 L33 33 L31 44 L37 48 L37 51 L28 49 L19 51 L19 48 L25 44 L23 33 L8 37 L8 33 L23 24 Z" fill="#3dff7a" stroke="#04130a" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
  const tractor = new maplibregl.Marker({ element: tractorEl, rotationAlignment: 'map', pitchAlignment: 'map' });
  let tractorOn = false;

  // Next-driveway beacon: a DOM marker so its rings can pulse in CSS (no
  // per-frame map repaints for an animation).
  const beaconEl = document.createElement('div');
  beaconEl.className = 'beacon';
  beaconEl.innerHTML = '<div class="ret"><i></i><i></i><i></i><i></i></div><b></b><span></span>';
  const beacon = new maplibregl.Marker({ element: beaconEl, anchor: 'center' });
  let beaconOn = false;

  const api: MapApi = {
    map,
    ready,
    setStops(all, status, next, order) {
      const rank = new Map(order.map((s, i) => [s, i]));
      const fc: FC = {
        type: 'FeatureCollection',
        features: all.map((s) => ({
          type: 'Feature',
          properties: { seq: s.seq, st: s.seq === next ? 'next' : (status.get(s.seq) ?? 'pending'), rank: s.seq === next ? -1 : (rank.get(s.seq) ?? 999) },
          geometry: { type: 'Point', coordinates: s.target },
        })),
      };
      void ready.then(() => {
        (map.getSource('stops') as GeoJSONSource).setData(fc);
        (map.getSource('driveways') as GeoJSONSource).setData(drivewaysFC(status, next));
      });
    },
    setSpine(coords) {
      void ready.then(() => {
        (map.getSource('spine') as GeoJSONSource).setData(
          coords.length >= 2 ? { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } }] } : empty(),
        );
      });
    },
    setTrail(coords) {
      void ready.then(() => {
        (map.getSource('trail') as GeoJSONSource).setData(
          coords.length >= 2 ? { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } }] } : empty(),
        );
      });
    },
    setBeacon(pos, label) {
      if (!pos) {
        if (beaconOn) beacon.remove();
        beaconOn = false;
        return;
      }
      beacon.setLngLat(pos);
      const span = beaconEl.querySelector('span')!;
      if (span.textContent !== label) span.textContent = label;
      if (!beaconOn) {
        beacon.addTo(map);
        beaconOn = true;
      }
    },
    setTractor(pos, heading, accuracy, stale = false) {
      if (!pos) {
        if (tractorOn) tractor.remove();
        tractorOn = false;
        return;
      }
      tractor.setLngLat(pos);
      tractor.setRotation(heading ?? 0);
      tractorEl.classList.toggle('no-heading', heading === null);
      tractorEl.classList.toggle('stale', stale);
      if (!tractorOn) {
        tractor.addTo(map);
        tractorOn = true;
      }
      void ready.then(() => {
        // radius in px at zoom 10 for `accuracy` metres at this latitude
        const mpp10 = (156543.03392 * Math.cos((pos[1] * Math.PI) / 180)) / 2 ** 10;
        (map.getSource('tractor') as GeoJSONSource).setData({
          type: 'FeatureCollection',
          features: [{ type: 'Feature', properties: { accPx10: (accuracy ?? 10) / mpp10, px10m: 1 / mpp10 }, geometry: { type: 'Point', coordinates: pos } }],
        });
      });
    },
    setServiceAges(serviced, opStart, now) {
      void ready.then(() => {
        for (const s of roads.segments) {
          const t = serviced.get(s.id);
          // Only show service inside the current operation (or the last 12 h).
          const relevant = t !== undefined && (opStart === null ? now - t < 12 * 3600_000 : t >= opStart);
          map.setFeatureState({ source: 'roads', id: s.id }, { age: relevant ? Math.max(0, (now - t!) / 60_000) : -1 });
        }
      });
    },
    setVehicles(trails, now) {
      const features: GeoJSON.Feature[] = [];
      for (const tr of trails) {
        const age = (now - tr.last) / 60_000;
        if (tr.coords.length >= 2) features.push({ type: 'Feature', properties: { age, v: tr.vehicle }, geometry: { type: 'LineString', coordinates: tr.coords } });
        features.push({ type: 'Feature', properties: { age, v: tr.vehicle }, geometry: { type: 'Point', coordinates: tr.coords[tr.coords.length - 1] } });
      }
      void ready.then(() => (map.getSource('vehicles') as GeoJSONSource).setData({ type: 'FeatureCollection', features }));
    },
    setImagery(on) {
      void ready.then(() => map.setLayoutProperty('ortho', 'visibility', on ? 'visible' : 'none'));
    },
    setRadar(on, stamp) {
      void ready.then(() => {
        map.setLayoutProperty('radar', 'visibility', on ? 'visible' : 'none');
        // New scan (or a retry): point the source at fresh tiles.
        if (on && stamp !== radarStamp) {
          radarStamp = stamp;
          (map.getSource('radar') as maplibregl.RasterTileSource).setTiles([`${radarTileUrl()}&_=${stamp}`]);
        }
      });
    },
    chase(pos, heading, mode, pad) {
      map.easeTo({
        center: pos,
        bearing: heading ?? map.getBearing(),
        pitch: mode === 'chase' ? 58 : 0,
        zoom: mode === 'chase' ? 17.6 : 16.4,
        padding: pad,
        duration: 900,
        easing: (t) => t * (2 - t),
        essential: true,
      });
    },
    frame(points, pad) {
      if (!points.length) return;
      map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
      const b = bboxOf(points, 40);
      map.fitBounds([b.w, b.s, b.e, b.n], { bearing: 0, pitch: 0, padding: pad, maxZoom: 18, duration: 900 });
    },
    follow(pos, heading, drive) {
      const h = container.clientHeight;
      map.easeTo({
        center: pos,
        bearing: drive && heading !== null ? heading : map.getBearing(),
        pitch: drive ? 52 : map.getPitch(),
        zoom: drive ? Math.max(map.getZoom(), 17.3) : Math.max(map.getZoom(), 16.5),
        padding: drive ? { top: h * 0.38, bottom: 0, left: 0, right: 0 } : { top: 0, bottom: h * 0.6, left: 0, right: 0 },
        duration: 900,
        easing: (t) => t * (2 - t),
        essential: true,
      });
    },
    overview(points, bottomPad = 0) {
      if (!points.length) return;
      // The drive camera's padding persists on the map; clear it or the
      // overview is pushed into a corner.
      map.stop();
      map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
      const b = bboxOf(points, 60);
      const top = Math.min(innerHeight * 0.3, 130);
      map.fitBounds([b.w, b.s, b.e, b.n], { bearing: 0, pitch: 0, padding: { top, left: 30, right: 140, bottom: 30 + bottomPad }, duration: 900 });
    },
    resize() {
      map.resize();
    },
  };
  return api;
}

/** A HUD chevron drawn once into an image for the route line. */
function chevron(): ImageData {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  g.strokeStyle = '#eafff0';
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(10, 6);
  g.lineTo(22, 16);
  g.lineTo(10, 26);
  g.stroke();
  return g.getImageData(0, 0, 32, 32);
}

function empty(): FC {
  return { type: 'FeatureCollection', features: [] };
}
