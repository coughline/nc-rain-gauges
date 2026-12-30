import * as maplibregl from "./vendor/maplibre-gl.mjs";
import { $, number, plural, PHONE, LAYERS, get, water, relief, name, failed } from "./base.js";
import { readGrid } from "./grid.js";
import { Squares, STARTS, NEAR } from "./squares.js";

const STATE = [[-84.33, 33.84], [-75.45, 36.59]];
const TOWNS = [["Asheville", -82.55, 35.54], ["Boone", -81.67, 36.16], ["Charlotte", -80.84, 35.17], ["Greensboro", -79.79, 36.02], ["Raleigh", -78.64, 35.73],
  ["Fayetteville", -78.88, 35.0], ["Wilmington", -77.93, 34.18], ["Greenville", -77.37, 35.56], ["Elizabeth City", -76.25, 36.25]];
/** The map sits below the words, which float in open water. */
const room = () => PHONE ? 12 : { left: Math.round(innerWidth * 0.05), right: Math.round(innerWidth * 0.05), top: 250, bottom: 34 };

async function unpack(response) {
  const bytes = await response.arrayBuffer(), [a, b] = new Uint8Array(bytes, 0, 2);
  if (a !== 0x1f || b !== 0x8b) return bytes;    // some servers unzip it on the way
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

/** A distance in words. The map's gauges are blurred, so tenths of a mile would promise too much. */
const about = (tenths) => tenths < 10 ? "Less than a mile" : `About ${plural(Math.round(tenths / 10), "mile")}`;

async function start() {
  const [buffer, outline] = await Promise.all([get("data/nc.bin.gz", unpack), get("data/nc-outline.json", (r) => r.json())]);
  const grid = readGrid(buffer), { info } = grid, squares = new Squares(grid);
  const map = new maplibregl.Map({ ...water(room(), STATE), minZoom: 4.5, maxZoom: 12 });
  map.touchZoomRotate.disableRotation();
  if (innerWidth > 600) map.addControl(new maplibregl.NavigationControl({ showCompass: false }));
  await map.once("style.load");
  map.addSource("state", { type: "geojson", data: { type: "Feature", properties: {}, geometry: outline } });
  map.addLayer({ id: "state", type: "fill", source: "state", paint: { "fill-color": "#0a3a47" } });    // where nobody lives
  map.addLayer(squares);
  relief(map, outline, 0.3);
  map.addSource("gauges", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "MultiPoint", coordinates: info.dots } } });
  map.addLayer({ id: "gauges", type: "circle", source: "gauges", paint: { "circle-color": "#ffffff",
    "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 0.7, 7, 1.3, 10, 4], "circle-opacity": 0.9 } });
  name(map, TOWNS);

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
    $("limit-text").textContent = $("limit-label").textContent = plural(miles, "mile");
    // The scale dims with the map: every color inside the chosen distance goes back to teal.
    document.querySelectorAll(".steps i").forEach((step, i) => { step.style.background = (STARTS[i + 1] ?? Infinity) <= miles ? NEAR : LAYERS[i]; });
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
