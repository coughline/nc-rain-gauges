// Check that the page's rain sums match the Python ones. Usage: node scripts/check_rain.mjs
import { readFileSync } from "node:fs";
import { fit, score, BIG } from "../docs/rain.js";

const data = JSON.parse(readFileSync(new URL("../docs/data/helene.json", import.meta.url)));
const volunteers = data.gauges.filter((g) => g.kind === 0), official = data.gauges.filter((g) => g.kind > 0);
const maps = { automatic: official.filter((g) => g.kind === 2), official, best: [...official, ...data.best.map((i) => data.gauges[i])], everyone: data.gauges };
let failed = 0;
for (const [name, gauges] of Object.entries(maps)) {
  const started = performance.now(), { miss, found } = score(fit(gauges, data), volunteers), ok = Math.abs(miss - data.scores[name]) < 1e-5;
  failed += !ok;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}: off by ${miss.toFixed(2)} inches, ${found} of ${volunteers.filter((g) => g.inches >= BIG).length} big totals found, ${Math.round(performance.now() - started)} ms`);
}
// Hiding a gauge with the shortcut must match really leaving it out.
const all = fit(data.gauges, data), worst = Math.max(...volunteers.slice(0, 25).map((g) =>
  Math.abs(all.hidden(g) - fit(data.gauges.filter((other) => other !== g), data).at(g.x, g.y))));
failed += worst > 1e-6;
console.log(`${worst > 1e-6 ? "FAIL" : "ok  "} hiding a gauge matches leaving it out: within ${worst.toExponential(1)} inches`);
process.exit(failed ? 1 : 0);
