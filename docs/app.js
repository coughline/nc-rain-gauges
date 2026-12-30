import * as maplibregl from "./vendor/maplibre-gl.mjs";
import { $, number, plural, PHONE, get, darkStyle, failed } from "./base.js";
import { readGrid } from "./grid.js";
import { Squares } from "./squares.js";

const STATE = [[-84.4, 33.8], [-75.4, 36.65]];

async function unpack(response) {
  const bytes = await response.arrayBuffer(), [a, b] = new Uint8Array(bytes, 0, 2);
  if (a !== 0x1f || b !== 0x8b) return bytes;    // some servers unzip it on the way
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

/** A distance in words. The map's gauges are blurred, so tenths of a mile would promise too much. */
const about = (tenths) => tenths < 10 ? "Less than a mile" : `About ${plural(Math.round(tenths / 10), "mile")}`;

async function start() {
  const [buffer, style] = await Promise.all([get("data/nc.bin.gz", unpack), darkStyle()]);
  const grid = readGrid(buffer), { info } = grid, squares = new Squares(grid);
  const map = new maplibregl.Map({ container: "map", style, bounds: STATE, fitBoundsOptions: { padding: PHONE ? 8 : 30 },
    minZoom: 4.5, maxZoom: 12, maxPitch: 0, dragRotate: false, attributionControl: { compact: true }, cooperativeGestures: PHONE });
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

start().catch(failed);
