// What both maps share: loading, and the dark background map.
export const $ = (id) => document.getElementById(id);
export const number = (n) => n.toLocaleString("en-US");
export const plural = (n, word) => `${number(n)} ${word}${n === 1 ? "" : "s"}`;
export const PHONE = matchMedia("(max-width: 800px)").matches;

export async function get(url, read) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return read(response);
}

/** OpenFreeMap's light style, cut down to what helps here and recolored for a dark map. */
export async function darkStyle() {
  const style = await get("https://tiles.openfreemap.org/styles/positron", (r) => r.json());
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

export function failed(error) {
  console.error(error);
  $("message").textContent = "The map didn’t load. Check your connection and reload the page.";
}
