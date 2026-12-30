import * as maplibregl from "./vendor/maplibre-gl.mjs";
import { $, PHONE, LAYERS as COLORS, rgb, get, water, relief, name, failed } from "./base.js";
import { toGrid } from "./grid.js";
import { fit, score, BIG } from "./rain.js";

const PICKS = 20;
const inches = (n) => `${n.toFixed(1)} inches`;
const mercatorY = (lat) => Math.asinh(Math.tan(lat * Math.PI / 180));
// Terrain's eight colors, low to high. Each starts at this many inches.
const LEVELS = [0, 7.5, 10, 12.5, 15, 17.5, 20, 25];
const LAYERS = COLORS.map(rgb);
const SHADE = [6, 42, 52];
const TOWNS = [["Asheville", -82.551, 35.540], ["Boone", -81.675, 36.162], ["Murphy", -84.034, 35.033], ["Hendersonville", -82.461, 35.264],
  ["Morganton", -81.685, 35.690], ["Sparta", -81.121, 36.450], ["Waynesville", -82.989, 35.434]];
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The rain as sheets of cut paper: one flat layer per color, each with a soft shadow down and to the right. */
class Picture {
  constructor(outline) {
    const ring = outline.coordinates[0], lons = ring.map((p) => p[0]), lats = ring.map((p) => p[1]);
    const [west, east, south, north] = [Math.min(...lons), Math.max(...lons), Math.min(...lats), Math.max(...lats)];
    const top = mercatorY(north), tall = top - mercatorY(south), wide = (east - west) * Math.PI / 180;
    this.bounds = [[west, south], [east, north]];
    this.w = 1500; this.h = Math.round(this.w * tall / wide);
    const lat = (v) => Math.atan(Math.sinh(v)) * 180 / Math.PI;
    this.corners = [[west, north], [east, north], [east, south], [west, south]];
    this.canvas = Object.assign(document.createElement("canvas"), { width: this.w, height: this.h });
    this.cols = 200; this.rows = Math.round(200 * tall / wide);
    this.spots = [];
    for (let r = 0; r <= this.rows; r++) for (let c = 0; c <= this.cols; c++) {
      const [x, y2] = toGrid(west + c / this.cols * (east - west), lat(top - r / this.rows * tall));
      this.spots.push([x / 1000, y2 / 1000]);
    }
  }
  /** Work out the rain on a grid. */
  measure(map) { return Float32Array.from(this.spots, ([x, y]) => map.at(x, y)); }
  draw(values) {
    const { w, h, cols, rows } = this, sheet = this.canvas.getContext("2d"), image = sheet.createImageData(w, h), out = new Uint32Array(image.data.buffer);
    const across = Float32Array.from({ length: w }, (_, x) => x / w * cols), at = new Float32Array(w * h);
    for (let y = 0, i = 0; y < h; y++) {
      const v = y / h * rows, r = v | 0, fy = v - r;
      for (let x = 0; x < w; x++, i++) {
        const u = across[x], c = u | 0, fx = u - c, k = r * (cols + 1) + c, d = k + cols + 1;
        at[i] = (values[k] * (1 - fx) + values[k + 1] * fx) * (1 - fy) + (values[d] * (1 - fx) + values[d + 1] * fx) * fy;
      }
    }
    const DX = 7, DY = 9;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      const v = at[i]; let b = 0;
      while (b < 7 && v >= LEVELS[b + 1]) b++;
      let [red, green, blue] = LAYERS[b];
      if (b < 7) {
        // Shadow from the sheet above, a little up and to the left.
        const j = Math.max(0, y - DY) * w + Math.max(0, x - DX), over = (at[j] - LEVELS[b + 1]) * 5 + 0.5;
        if (over > 0) { const s = Math.min(1, over) * 0.3; red += (SHADE[0] - red) * s; green += (SHADE[1] - green) * s; blue += (SHADE[2] - blue) * s; }
        // Smooth the edge between two sheets.
        const slope = Math.abs(at[Math.min(i + 1, at.length - 1)] - v) + Math.abs(at[Math.min(i + w, at.length - 1)] - v) + 1e-4, near = 1 - (LEVELS[b + 1] - v) / slope;
        if (near > 0) { const n = LAYERS[b + 1]; red += (n[0] - red) * near; green += (n[1] - green) * near; blue += (n[2] - blue) * near; }
      }
      out[i] = 0xff000000 | blue << 16 | green << 8 | red;
    }
    sheet.putImageData(image, 0, 0);
  }
}

const points = (list) => ({ type: "FeatureCollection", features: list.map((g) =>
  ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [g.lon, g.lat] } })) });

/** Where the map sits: clear of the words, which float in open water to its upper left. */
const room = () => PHONE ? 14 : { left: Math.round(innerWidth * 0.27), right: Math.round(innerWidth * 0.05), top: 30, bottom: 96 };

async function start() {
  const [data] = [await get("data/helene.json", (r) => r.json())];
  const volunteers = data.gauges.filter((g) => g.kind === 0), official = data.gauges.filter((g) => g.kind > 0);
  const best = data.best.map((i) => data.gauges[i]), big = volunteers.filter((g) => g.inches >= BIG);
  const picture = new Picture(data.outline), picks = [];
  let view = "yours", shown = false, now;

  const map = new maplibregl.Map({ ...water(room(), picture.bounds), minZoom: 5.5, maxZoom: 11 });
  map.touchZoomRotate.disableRotation();
  if (innerWidth > 600) map.addControl(new maplibregl.NavigationControl({ showCompass: false }));
  await map.once("style.load");    // don't wait for every basemap tile
  map.addSource("rain", { type: "canvas", canvas: picture.canvas, coordinates: picture.corners, animate: false });
  map.addLayer({ id: "rain", type: "raster", source: "rain", paint: { "raster-fade-duration": 0 } });
  relief(map, data.outline, 0.4);
  const shape = (geometry) => ({ type: "geojson", data: { type: "Feature", properties: {}, geometry } });
  map.addSource("lines", shape(data.lines));
  map.addLayer({ id: "lines", type: "line", source: "lines", paint: { "line-color": "#12333c", "line-width": 0.7, "line-opacity": 0.28 } });
  name(map, TOWNS);

  const near = (small, large) => ["interpolate", ["linear"], ["zoom"], 6, small, 10, large];
  const dots = (id, list, paint) => {
    map.addSource(id, { type: "geojson", data: points(list) });
    map.addLayer({ id, type: "circle", source: id, paint });
  };
  dots("silent", data.silent.map(([lon, lat]) => ({ lon, lat })), { "circle-radius": near(2, 4), "circle-color": "transparent", "circle-stroke-color": "#12333c", "circle-stroke-width": 1, "circle-stroke-opacity": 0.45 });
  // Official gauges are squares, so they don't depend on color alone.
  const square = new Uint8Array(12 * 12 * 4);
  for (let i = 0; i < 144; i++) {
    const edge = i % 12 === 0 || i % 12 === 11 || i < 12 || i > 131;
    square.set(edge ? [255, 255, 255, 255] : [18, 51, 60, 255], i * 4);
  }
  map.addImage("official-gauge", { width: 12, height: 12, data: square }, { pixelRatio: 1.5 });
  map.addSource("official", { type: "geojson", data: points(official) });
  map.addLayer({ id: "official", type: "symbol", source: "official", layout: { "icon-image": "official-gauge", "icon-allow-overlap": true, "icon-size": near(0.9, 1.7) } });
  dots("off", volunteers, { "circle-radius": near(3, 8), "circle-color": "#12333c", "circle-opacity": 0.25, "circle-stroke-color": "#ffffff", "circle-stroke-width": 1.8 });
  dots("on", [], { "circle-radius": near(3, 7), "circle-color": "#ffffff", "circle-stroke-color": "#12333c", "circle-stroke-width": 2.2 });

  const amounts = [];
  const isOn = (g) => g.kind === 0 ? view === "everyone" || (view === "yours" && picks.includes(g)) || (view === "best" && best.includes(g))
    : view !== "automatic" || g.kind === 2;
  let height, frame;
  /** Raise or lower the paper to new heights, so visitors see what the change did. */
  const rise = (goal) => {
    cancelAnimationFrame(frame);
    const from = height, began = performance.now(), source = map.getSource("rain");
    const step = () => {
      const t = !from || still ? 1 : Math.min(1, (performance.now() - began) / 700), ease = 1 - (1 - t) ** 3;
      height = t === 1 ? goal : goal.map((v, i) => from[i] + (v - from[i]) * ease);
      picture.draw(height);
      source.play(); map.once("render", () => { if (t === 1) source.pause(); }); map.triggerRepaint();
      if (t < 1) frame = requestAnimationFrame(step);
    };
    step();
  };
  const redraw = () => {
    const on = data.gauges.filter(isOn);
    now = fit(on, data);
    rise(picture.measure(now));
    map.getSource("on").setData(points(on.filter((g) => g.kind === 0)));
    map.getSource("off").setData(points(volunteers.filter((g) => !isOn(g))));
    map.getSource("official").setData(points(on.filter((g) => g.kind > 0)));
    map.setLayoutProperty("silent", "visibility", shown ? "visible" : "none");
    for (const marker of amounts) marker.getElement().style.display = view === "yours" ? "" : "none";
  };

  // Picking.
  for (const name of [...new Set(volunteers.map((g) => g.county))].sort()) {
    const group = Object.assign(document.createElement("optgroup"), { label: `${name} County` });
    volunteers.filter((g) => g.county === name).sort((a, b) => a.place.localeCompare(b.place)).forEach((g) => {
      group.append(Object.assign(document.createElement("option"), { value: data.gauges.indexOf(g), textContent: g.place }));
    });
    $("places").append(group);
  }
  function update(latest) {
    const left = PICKS - picks.length;
    $("left").textContent = left;
    $("left-text").textContent = left === 1 ? "gauge left to switch on" : left ? "gauges left to switch on" : "gauges left. Ready to see the rest?";
    $("latest").textContent = latest ? `Near ${latest.place}: ${inches(latest.inches)}.` : "Each one shows what it measured.";
    $("show").disabled = left > 0; $("show").classList.toggle("primary", left === 0);
    $("rest").disabled = left === 0; $("add").disabled = left === 0; $("places").disabled = left === 0;
    $("again").disabled = picks.length === 0;
  }
  function pick(gauge) {
    if (shown || picks.length === PICKS || picks.includes(gauge)) return false;
    picks.push(gauge);
    const element = Object.assign(document.createElement("div"), { className: "amount", textContent: gauge.inches.toFixed(1) });
    element.setAttribute("aria-hidden", "true");
    amounts.push(new maplibregl.Marker({ element, offset: [0, -16] }).setLngLat([gauge.lon, gauge.lat]).addTo(map));
    $("places").querySelector(`[value="${data.gauges.indexOf(gauge)}"]`).disabled = true;
    return true;
  }
  const add = (gauge) => { if (gauge && pick(gauge)) { update(gauge); redraw(); } };
  $("add").addEventListener("click", () => { add(data.gauges[$("places").value]); $("places").value = ""; });
  $("rest").addEventListener("click", () => {
    const waiting = volunteers.filter((g) => !picks.includes(g));
    while (picks.length < PICKS) pick(waiting.splice(Math.floor(Math.random() * waiting.length), 1)[0]);
    update(); $("latest").textContent = "The rest were picked at random."; redraw(); $("show").focus();
  });

  /** The gauge nearest to a point on the screen, if one is close enough to mean it. */
  const nearest = (point, list, limit) => {
    let found, least = limit;
    for (const g of list) {
      const p = map.project([g.lon, g.lat]), away = Math.hypot(p.x - point.x, p.y - point.y);
      if (away < least) { least = away; found = g; }
    }
    return found;
  };
  const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, maxWidth: "260px", offset: 10 });
  function tell(point) {
    const g = nearest(point, data.gauges, PHONE ? 22 : 12);
    map.getCanvas().style.cursor = g && !shown && !isOn(g) && picks.length < PICKS ? "pointer" : "";
    if (!g) { popup.remove(); return; }
    const who = g.kind ? `${g.place}, official gauge` : `Volunteer near ${g.place}`;
    let text = `${who}. `;
    if (!shown && !isOn(g)) text += picks.length < PICKS ? "Switched off. Click to switch it on." : "Switched off.";
    else text += `Measured ${inches(g.inches)}.` + (isOn(g) ? "" : ` This map says ${inches(now.at(g.x, g.y))}.`);
    popup.setLngLat([g.lon, g.lat]).setText(text).addTo(map);
  }
  map.on("mousemove", (event) => tell(event.point));
  map.on("mouseout", () => popup.remove());
  map.on("click", (event) => {
    if (!shown) add(nearest(event.point, volunteers.filter((g) => !isOn(g)), 22));
    tell(event.point);
  });

  // The answer.
  const setView = (name) => {
    view = name;
    document.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.view === name));
    popup.remove(); redraw();
  };
  document.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => setView(b.dataset.view)));
  $("show").addEventListener("click", () => {
    shown = true;
    const start = fit(official, data), lost = (g) => g.inches - start.at(g.x, g.y);
    const maps = [["The 4 automatic stations", official.filter((g) => g.kind === 2)], ["All 49 official gauges", official],
      ["Official plus your 20", [...official, ...picks]], ["Official plus the computer’s 20", [...official, ...best]], ["Every gauge", data.gauges]];
    $("scores").replaceChildren(...maps.map(([name, gauges]) => {
      const { miss, found } = score(fit(gauges, data), volunteers), row = document.createElement("tr");
      row.append(Object.assign(document.createElement("th"), { scope: "row", textContent: name }));
      for (const text of [`${miss.toFixed(2)} in`, `${found} of ${big.length}`]) row.insertCell().textContent = text;
      return row;
    }));
    $("random").textContent = `${data.random.toFixed(2)} inches`;
    $("caught").textContent = picks.filter((g) => g.inches >= BIG).length;
    $("big").textContent = $("big-again").textContent = big.length;
    $("official-found").textContent = score(start, volunteers).found;
    $("surprises").replaceChildren(...[...volunteers].sort((a, b) => lost(b) - lost(a)).slice(0, 5).map((g) => {
      const item = document.createElement("li");
      item.append(Object.assign(document.createElement("b"), { textContent: `${g.inches.toFixed(1)}″` }),
        `Near ${g.place}, ${g.county} County. The official map says ${start.at(g.x, g.y).toFixed(1)} inches.`);
      return item;
    }));
    document.querySelectorAll("[data-when]").forEach((part) => { part.hidden = part.dataset.when !== "after"; });
    setView("everyone");
    $("answer").focus({ preventScroll: PHONE });
  });
  $("again").addEventListener("click", reset); $("restart").addEventListener("click", reset);
  function reset() {
    shown = false; picks.length = 0;
    amounts.splice(0).forEach((marker) => marker.remove());
    document.querySelectorAll("#places option").forEach((o) => { o.disabled = false; });
    document.querySelectorAll("[data-when]").forEach((part) => { part.hidden = part.dataset.when !== "before"; });
    update(); setView("yours");
  }

  $("silent-count").textContent = data.silent.length;
  reset();
  $("message").textContent = "";
}

start().catch(failed);
