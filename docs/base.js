// What both maps share: loading, and the cut-paper look of the Terrain style guide.
import { Marker } from "./vendor/maplibre-gl.mjs";

export const $ = (id) => document.getElementById(id);
export const number = (n) => n.toLocaleString("en-US");
export const plural = (n, word) => `${number(n)} ${word}${n === 1 ? "" : "s"}`;
export const PHONE = matchMedia("(max-width: 1000px)").matches;

export const DEEP = "#0e4a5a", INK = "#12333c";
/** Terrain's eight colors, low to high: teal, mist, sage, sand, ochre, clay, rust, snow. */
export const LAYERS = ["#2f8491", "#7fbdb4", "#d3ddb0", "#efd595", "#e2ab62", "#c97a45", "#a4523a", "#f4ece6"];
export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

export async function get(url, read) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return read(response);
}

/** Settings for a map that floats in open water, with no background map. */
export const water = (room, bounds) => ({ container: "map", bounds, fitBoundsOptions: { padding: room },
  style: { version: 8, sources: {}, layers: [{ id: "sea", type: "background", paint: { "background-color": DEEP } }] },
  maxPitch: 0, dragRotate: false, scrollZoom: false, attributionControl: false, cooperativeGestures: PHONE });

const mercatorY = (lat) => Math.asinh(Math.tan(lat * Math.PI / 180));

/**
 * Shaded hills over the paper, trimmed to the outline, and the whole sheet's shadow on the water.
 * Light comes from the top left. The map works without the hills if they don't load.
 */
export function relief(map, outline, strength) {
  map.addSource("hills", { type: "raster-dem", tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
    encoding: "terrarium", tileSize: 256, maxzoom: 11 });
  map.addLayer({ id: "hills", type: "hillshade", source: "hills", paint: { "hillshade-illumination-direction": 315, "hillshade-shadow-color": "#062a34",
    "hillshade-highlight-color": "#ffffff", "hillshade-accent-color": "#062a34", "hillshade-exaggeration": strength } });

  const parts = outline.type === "Polygon" ? [outline.coordinates] : outline.coordinates, rings = parts.map((p) => p[0]);
  const world = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]];
  map.addSource("around", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [world, ...rings] } } });
  map.addLayer({ id: "around", type: "fill", source: "around", paint: { "fill-color": DEEP } });

  const lons = rings.flat().map((p) => p[0]), ys = rings.flat().map((p) => mercatorY(p[1]));
  const west = lons.reduce((a, b) => Math.min(a, b)), east = lons.reduce((a, b) => Math.max(a, b));
  const south = ys.reduce((a, b) => Math.min(a, b)), north = ys.reduce((a, b) => Math.max(a, b));
  const W = 1500, E = 40, scale = W / (east - west), H = Math.round((north - south) * 180 / Math.PI * scale);
  const canvas = Object.assign(document.createElement("canvas"), { width: W + 2 * E, height: H + 2 * E }), draw = canvas.getContext("2d"), shape = new Path2D();
  for (const ring of rings) {
    ring.forEach(([lon, lat], i) => shape[i ? "lineTo" : "moveTo"](E + (lon - west) * scale, E + (north - mercatorY(lat)) * 180 / Math.PI * scale));
    shape.closePath();
  }
  draw.save(); draw.shadowColor = "rgb(6 42 52 / 0.6)"; draw.shadowBlur = 9; draw.shadowOffsetX = 8; draw.shadowOffsetY = 10; draw.fill(shape); draw.restore();
  draw.globalCompositeOperation = "destination-out"; draw.fill(shape);
  const lat = (y) => Math.atan(Math.sinh(y)) * 180 / Math.PI, dx = E / scale, dy = E / scale * Math.PI / 180;
  map.addSource("shadow", { type: "canvas", canvas, animate: false, coordinates: [[west - dx, lat(north + dy)], [east + dx, lat(north + dy)], [east + dx, lat(south - dy)], [west - dx, lat(south - dy)]] });
  map.addLayer({ id: "shadow", type: "raster", source: "shadow", paint: { "raster-fade-duration": 0 } });
}

/** Town names, in ink with a pale edge so they read on every color. */
export function name(map, towns) {
  if (PHONE) return;
  for (const [text, lon, lat] of towns) {
    new Marker({ element: Object.assign(document.createElement("div"), { className: "town", textContent: text }) }).setLngLat([lon, lat]).addTo(map);
  }
}

export function failed(error) {
  console.error(error);
  $("message").textContent = "The map didn’t load. Check your connection and reload the page.";
}
