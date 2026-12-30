import * as maplibregl from "./vendor/maplibre-gl.mjs";
import { readGrid } from "./grid.js";
import { Squares } from "./squares.js";

const $ = (id) => document.getElementById(id);
const number = (n) => n.toLocaleString("en-US");
const plural = (n, word) => `${number(n)} ${word}${n === 1 ? "" : "s"}`;
const STATE = [[-84.4, 33.8], [-75.4, 36.65]];

async function get(url, read) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return read(response);
}
async function unpack(response) {
  const bytes = await response.arrayBuffer(), [a, b] = new Uint8Array(bytes, 0, 2);
  if (a !== 0x1f || b !== 0x8b) return bytes;    // some servers unzip it on the way
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

/** OpenFreeMap's light style, cut down to what helps here and recolored for a dark map. */
function darken(style) {
  const lines = { boundary_2: "#86a9b2", boundary_3: "#24505c", highway_motorway_inner: "#2f5d69", highway_major_inner: "#1f4854" };
  style.layers = style.layers.filter((l) => ["background", "water"].includes(l.id) || l.id in lines
    || /^label_(city|city_capital|town|village|state)$/.test(l.id));
  for (const l of style.layers) {
    if (l.id === "background") l.paint = { "background-color": "#0e333d" };
    else if (l.id === "water") l.paint = { "fill-color": "#071f27" };
    else if (l.id in lines) l.paint = { ...l.paint, "line-color": lines[l.id], "line-opacity": 1 };
    else l.paint = { "text-color": l.id === "label_state" ? "#9db9c0" : "#f4ece6", "text-halo-color": "#0a2a33", "text-halo-width": 1.4 };
  }
  return style;
}

/** A distance in words. The map's gauges are blurred, so tenths of a mile would promise too much. */
const about = (tenths) => tenths < 10 ? "Less than a mile" : `About ${plural(Math.round(tenths / 10), "mile")}`;

async function start() {
  const [buffer, style] = await Promise.all([get("data/nc.bin.gz", unpack),
    get("https://tiles.openfreemap.org/styles/positron", (r) => r.json())]);
  const grid = readGrid(buffer), { info } = grid, squares = new Squares(grid);
  const phone = matchMedia("(max-width: 800px)").matches;
  const map = new maplibregl.Map({ container: "map", style: darken(style), bounds: STATE, fitBoundsOptions: { padding: phone ? 8 : 30 },
    minZoom: 4.5, maxZoom: 12, maxPitch: 0, dragRotate: false, attributionControl: { compact: true }, cooperativeGestures: phone });
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }));
  map.addControl(new maplibregl.ScaleControl({ unit: "imperial" }));
  await map.once("style.load");    // don't wait for every basemap tile
  const labels = map.getStyle().layers.find((l) => l.type === "symbol")?.id;
  map.addLayer(squares, map.getStyle().layers.find((l) => l.type === "line")?.id ?? labels);
  map.addSource("gauges", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "MultiPoint", coordinates: info.dots } } });
  map.addLayer({ id: "gauges", type: "circle", source: "gauges", paint: { "circle-color": "#ffffff",
    "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 0.7, 7, 1.3, 10, 4], "circle-opacity": 0.9 } }, labels);

  const percent = (homes) => { const p = 100 * homes / info.homes; return `${p < 1 ? p.toFixed(1) : p < 10 ? p.toFixed(1) : Math.round(p)}%`; };
  $("middle").textContent = info.middle;
  $("gauge-count").textContent = number(info.gauges);
  for (const miles of [1, 2, 5, 10]) {
    const row = $("shares").insertRow();
    row.append(Object.assign(document.createElement("th"), { scope: "row", textContent: plural(miles, "mile") }));
    row.insertCell().textContent = number(info.beyond[miles]);
    row.insertCell().textContent = percent(info.beyond[miles]);
  }
  function light() {
    const miles = Number($("limit").value), homes = info.beyond[miles];
    $("share").textContent = percent(homes);
    $("homes").textContent = number(homes);
    $("limit-text").textContent = $("limit-label").textContent = $("legend-limit").textContent = plural(miles, "mile");
    $("near-text").textContent = `${plural(miles, "mile")} or closer`;
    $("limit").setAttribute("aria-valuetext", plural(miles, "mile"));
    squares.update(miles);
  }
  $("limit").addEventListener("input", light);
  document.querySelectorAll("[data-miles]").forEach((b) => b.addEventListener("click", () => { $("limit").value = b.dataset.miles; light(); }));

  const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, maxWidth: "240px" });
  const tell = ({ lngLat }) => {
    const i = grid.find(lngLat.lng, lngLat.lat);
    if (i === undefined) { popup.remove(); return; }
    popup.setLngLat(lngLat).setText(`${about(grid.tenths[i])} from a gauge. ${plural(grid.homes[i], "home")} in this square.`).addTo(map);
  };
  map.on("mousemove", tell);
  map.on("click", tell);    // for touch screens
  map.on("mouseout", () => popup.remove());

  light();
  document.querySelectorAll(".intro :disabled").forEach((control) => { control.disabled = false; });
  $("message").textContent = "";
}

start().catch((error) => {
  console.error(error);
  $("message").textContent = "The map didn’t load. Check your connection and reload the page.";
});
