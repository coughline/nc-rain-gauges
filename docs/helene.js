import * as maplibregl from "./vendor/maplibre-gl.mjs";
import { $, plural, PHONE, get, darkStyle, failed } from "./base.js";
import { toGrid } from "./grid.js";
import { fit, score, BIG } from "./rain.js";

const PICKS = 20, STOPS = [[5, 23, 74, 90], [10, 44, 118, 134], [15, 98, 167, 166], [20, 181, 211, 169], [25, 255, 240, 196]];
const inches = (n) => `${n.toFixed(1)} inches`;
const mercatorY = (lat) => Math.asinh(Math.tan(lat * Math.PI / 180));

function color(rain) {
  const i = Math.max(0, Math.min(STOPS.length - 2, Math.floor((rain - 5) / 5)));
  const share = Math.max(0, Math.min(1, (rain - STOPS[i][0]) / 5));
  return [1, 2, 3].map((k) => STOPS[i][k] + (STOPS[i + 1][k] - STOPS[i][k]) * share);
}

/** The rain map as a picture: worked out about every 2 km, smoothed, and trimmed to the 23 counties. */
class Picture {
  constructor(outline) {
    const ring = outline.coordinates[0], lons = ring.map((p) => p[0]), lats = ring.map((p) => p[1]);
    const [west, east, south, north] = [Math.min(...lons), Math.max(...lons), Math.min(...lats), Math.max(...lats)];
    const top = mercatorY(north), tall = top - mercatorY(south), wide = (east - west) * Math.PI / 180;
    this.corners = [[west, north], [east, north], [east, south], [west, south]];
    this.bounds = [[west, south], [east, north]];
    this.small = document.createElement("canvas");
    this.small.width = 190; this.small.height = Math.round(190 * tall / wide);
    this.canvas = document.createElement("canvas");
    this.canvas.width = 1520; this.canvas.height = this.small.height * 8;
    this.spots = [];
    for (let r = 0; r < this.small.height; r++) for (let c = 0; c < this.small.width; c++) {
      const lat = Math.atan(Math.sinh(top - (r + 0.5) / this.small.height * tall)) * 180 / Math.PI;
      const [x, y] = toGrid(west + (c + 0.5) / this.small.width * (east - west), lat);
      this.spots.push([x / 1000, y / 1000]);
    }
    this.trim = new Path2D();
    for (const [lon, lat] of ring) {
      this.trim.lineTo((lon - west) / (east - west) * this.canvas.width, (top - mercatorY(lat)) / tall * this.canvas.height);
    }
  }
  draw(map) {
    const small = this.small.getContext("2d"), image = small.createImageData(this.small.width, this.small.height);
    this.spots.forEach(([x, y], i) => image.data.set([...color(map.at(x, y)), 255], i * 4));
    small.putImageData(image, 0, 0);
    const large = this.canvas.getContext("2d");
    large.clearRect(0, 0, this.canvas.width, this.canvas.height);
    large.save(); large.clip(this.trim); large.imageSmoothingQuality = "high";
    large.drawImage(this.small, 0, 0, this.canvas.width, this.canvas.height);
    large.restore();
  }
}

const points = (list) => ({ type: "FeatureCollection", features: list.map((g) =>
  ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [g.lon, g.lat] } })) });

async function start() {
  const [data, style] = await Promise.all([get("data/helene.json", (r) => r.json()), darkStyle()]);
  const volunteers = data.gauges.filter((g) => g.kind === 0), official = data.gauges.filter((g) => g.kind > 0);
  const best = data.best.map((i) => data.gauges[i]), big = volunteers.filter((g) => g.inches >= BIG);
  const picture = new Picture(data.outline), picks = [];
  let view = "yours", shown = false, now;

  const map = new maplibregl.Map({ container: "map", style, bounds: picture.bounds, fitBoundsOptions: { padding: PHONE ? 12 : 40 },
    minZoom: 5.5, maxZoom: 11, maxPitch: 0, dragRotate: false, attributionControl: { compact: true }, cooperativeGestures: PHONE });
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }));
  map.addControl(new maplibregl.ScaleControl({ unit: "imperial" }));
  await map.once("style.load");    // don't wait for every basemap tile
  const layers = map.getStyle().layers, labels = layers.find((l) => l.type === "symbol")?.id;
  const under = layers.find((l) => l.type === "line")?.id ?? labels;

  map.addSource("rain", { type: "canvas", canvas: picture.canvas, coordinates: picture.corners, animate: false });
  map.addLayer({ id: "rain", type: "raster", source: "rain", paint: { "raster-fade-duration": 0 } }, under);
  // Shaded hills, so visitors can see the slopes while they pick. The page works without them.
  map.addSource("hills", { type: "raster-dem", tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
    encoding: "terrarium", tileSize: 256, maxzoom: 11, attribution: '<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Elevation: Mapzen</a>' });
  map.addLayer({ id: "hills", type: "hillshade", source: "hills", paint: { "hillshade-shadow-color": "#06181e",
    "hillshade-highlight-color": "#ffffff", "hillshade-accent-color": "#06181e", "hillshade-exaggeration": 0.35 } }, under);
  const shape = (geometry) => ({ type: "geojson", data: { type: "Feature", properties: {}, geometry } });
  map.addSource("lines", shape(data.lines)); map.addSource("outline", shape(data.outline));
  map.addLayer({ id: "lines", type: "line", source: "lines", paint: { "line-color": "#0a2a33", "line-width": 0.8, "line-opacity": 0.7 } }, labels);
  map.addLayer({ id: "outline", type: "line", source: "outline", paint: { "line-color": "#ffffff", "line-width": 1.2, "line-opacity": 0.7 } }, labels);

  const near = (small, large) => ["interpolate", ["linear"], ["zoom"], 6, small, 10, large];
  const dots = (id, list, paint) => {
    map.addSource(id, { type: "geojson", data: points(list) });
    map.addLayer({ id, type: "circle", source: id, paint });
  };
  dots("silent", data.silent.map(([lon, lat]) => ({ lon, lat })), { "circle-radius": near(2, 4), "circle-color": "transparent", "circle-stroke-color": "#ffffff", "circle-stroke-width": 1, "circle-stroke-opacity": 0.7 });
  // Official gauges are squares, so they don't depend on color alone.
  const square = new Uint8Array(12 * 12 * 4);
  for (let i = 0; i < 144; i++) {
    const edge = i % 12 === 0 || i % 12 === 11 || i < 12 || i > 131;
    square.set(edge ? [10, 42, 51, 255] : [255, 255, 255, 255], i * 4);
  }
  map.addImage("official-gauge", { width: 12, height: 12, data: square }, { pixelRatio: 1.5 });
  map.addSource("official", { type: "geojson", data: points(official) });
  map.addLayer({ id: "official", type: "symbol", source: "official", layout: { "icon-image": "official-gauge", "icon-allow-overlap": true, "icon-size": near(0.9, 1.7) } });
  dots("off", volunteers, { "circle-radius": near(3.5, 9), "circle-color": "#0a2a33", "circle-opacity": 0.55, "circle-stroke-color": "#ffc469", "circle-stroke-width": 1.8 });
  dots("on", [], { "circle-radius": near(4, 9), "circle-color": "#ffc469", "circle-stroke-color": "#0a2a33", "circle-stroke-width": 1 });

  const amounts = [];
  const isOn = (g) => g.kind === 0 ? view === "everyone" || (view === "yours" && picks.includes(g)) || (view === "best" && best.includes(g))
    : view !== "automatic" || g.kind === 2;
  const redraw = () => {
    const on = data.gauges.filter(isOn);
    now = fit(on, data);
    picture.draw(now);
    map.getSource("rain").play(); map.once("render", () => map.getSource("rain").pause());
    map.triggerRepaint();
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
    $("latest").textContent = latest ? `Near ${latest.place}: ${inches(latest.inches)}.` : "Each one shows what it measured, and the map redraws.";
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
      item.append(Object.assign(document.createElement("b"), { textContent: `Near ${g.place}, ${g.county} County` }), document.createElement("br"),
        `Measured ${inches(g.inches)}. The official map says ${inches(start.at(g.x, g.y))}.`);
      return item;
    }));
    document.querySelectorAll("[data-when]").forEach((part) => { part.hidden = part.dataset.when !== "after"; });
    setView("everyone");
    document.querySelector(".details").scrollTop = 0;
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
