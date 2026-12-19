"use strict";
const assert = require("node:assert/strict"),
  domain = require("../shared/tower-domain.js");
const catalog = require("../data/heroes.json"),
  war = require("../data/war/counters.json"),
  towers = require("../data/towers/towers.json"),
  teams = require("../data/teams.json");
const known = new Set(catalog.heroes.map((h) => h.id));
assert.equal(known.size, catalog.heroes.length, "Duplicate hero ID");
const issues = require("../data/war/quality-issues.json"),
  observed = [];
let partial = 0;
const ids = new Set();
function id(record) {
  assert(
    record.id && !ids.has(record.id),
    "Duplicate/missing record ID: " + record.id,
  );
  ids.add(record.id);
}
function squad(record) {
  assert.equal(record.heroes.length, 5, record.id);
  for (const h of record.heroes)
    assert(h === null || known.has(h), "Unknown hero: " + h);
  const filled = record.heroes.filter(Boolean);
  if (filled.length < 5) partial++;
  if (new Set(filled).size !== filled.length) observed.push(record.id);
}
for (const d of war.defenses) {
  id(d);
  squad(d);
  assert(d.family);
  for (const c of d.counters) {
    id(c);
    squad(c);
    if (c.selection) {
      assert(c.selection.heroIds.every((h) => known.has(h)));
      assert(
        c.selection.choose === null ||
          (c.selection.choose > 0 &&
            c.selection.choose <= c.selection.heroIds.length),
      );
    }
  }
}
assert.deepEqual(
  observed.sort(),
  issues.map((i) => i.recordId).sort(),
  "Untracked data issues (or resolved issue still listed)",
);
for (const t of towers.towers) {
  id(t);
  assert(t.eventId && t.editionId && t.difficulty);
  domain.validateBlocks(t.blocks);
  for (const b of t.blocks) {
    for (const r of b.routes) {
      id(r);
      assert(r.revision > 0);
      domain.validateRoute(r, b, known);
    }
  }
}
for (const preset of teams.presets) {
  assert(
    preset.heroes.length === 5 &&
      preset.heroes.every((h) => h === null || known.has(h)),
    "Invalid preset " + preset.id,
  );
}
console.log(
  `PASS: ${known.size} heroes, ${war.defenses.length} defenses, tower block bounds and all published routes. ${partial} partial squads preserved; ${observed.length} documented legacy source issue(s).`,
);
for (const issue of issues)
  console.warn("SOURCE WARNING:", issue.recordId, issue.reason);
