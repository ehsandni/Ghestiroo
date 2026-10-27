// Compare the same discovery inputs and output against a known Git revision.
// Only disposable in-memory data is used; no database or network is accessed.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { deepStrictEqual } from "node:assert";
import vm from "node:vm";
import ts from "typescript";

const baseline = process.argv[2] || "b4d6c52";
function compile(source, dependencies = {}) {
  const module = { exports: {} };
  const code = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
  } }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports, require: name => {
    if (!(name in dependencies)) throw new Error(`Unexpected dependency: ${name}`);
    return dependencies[name];
  } });
  return module.exports;
}
function load(previous) {
  const source = path => previous
    ? execFileSync("git", ["show", `${baseline}:${path}`], { encoding: "utf8" })
    : readFileSync(path, "utf8");
  const discovery = compile(source("lib/travel-discovery.ts"));
  return compile(source("lib/home-discovery.ts"), { "./travel-discovery": discovery });
}
const cities = Array.from({ length: 300 }, (_, i) => ({ id: `city-${i}`, name: `Place ${i}`, province: "", country: "", image: "" }));
const directory = { cities, countries: [], regions: [] };
const offers = Array.from({ length: 3000 }, (_, i) => ({ id: `offer-${i}`, title: "Offer", city: `Place ${i % 300}`,
  scope: "domestic", href: "/", amounts: [{ amount: i + 100, currency: "IRT" }] }));
let expected;
const result = { baseline, offers: offers.length, cities: cities.length };
for (const [name, previous] of [["before", true], ["after", false]]) {
  const { homeDestinations } = load(previous), samples = [];
  for (let run = 0; run < 3; run++) {
    const start = performance.now();
    const output = JSON.parse(JSON.stringify(homeDestinations(offers, directory, "domestic")));
    samples.push(performance.now() - start);
    if (!expected) expected = output;
    else deepStrictEqual(output, expected);
  }
  result[`${name}_ms`] = Number(samples.sort((a, b) => a - b)[1].toFixed(2));
}
result.speedup = Number((result.before_ms / result.after_ms).toFixed(1));
result.same_output = true;
console.log(JSON.stringify(result, null, 2));
