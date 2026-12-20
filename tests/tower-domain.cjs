const { test } = require("node:test"),
  assert = require("node:assert/strict");
const domain = require("../shared/tower-domain.js"),
  storage = require("../shared/json-repository.js");
const seeds = require("../data/towers/towers.json"),
  catalog = require("../data/heroes.json"),
  known = new Set(catalog.heroes.map((h) => h.id));
const source = seeds.towers[0].blocks[0];
test("all published first-block variants contain 25 distinct known heroes", () => {
  for (const route of source.routes)
    assert.deepEqual(domain.validateRoute(route, source, known), []);
});
test("hero reuse is rejected across rooms, allowed after the reset", () => {
  const route = structuredClone(source.routes[0]);
  route.floors[1].heroes[0] = route.floors[0].heroes[0];
  assert.throws(
    () => domain.validateRoute(route, source, known),
    /уже використаний/,
  );
  const next = { id: "block-2", start: 6, size: 5 };
  const nextRoute = structuredClone(source.routes[0]);
  nextRoute.floors.forEach((f) => {
    f.id = "next-" + f.id;
    f.number += 5;
  });
  assert.deepEqual(domain.validateRoute(source.routes[0], source, known), []);
  assert.deepEqual(domain.validateRoute(nextRoute, next, known), []);
});
test("six rooms work without a hardcoded five-room boundary", () => {
  const route = structuredClone(source.routes[0]);
  route.floors.push({
    id: "floor-6",
    number: 6,
    heroes: ["thor", null, null, null, null],
  });
  assert.deepEqual(
    domain.validateRoute(route, { start: 1, size: 6 }, known),
    [],
  );
  assert.throws(
    () => domain.validateRoute(route, source, known),
    /всі кімнати/,
  );
  route.floors[5].number = 8;
  assert.throws(
    () => domain.validateRoute(route, { start: 1, size: 6 }, known),
    /межам/,
  );
});
test("overlapping, duplicate and gapped reset blocks are rejected", () => {
  for (const block of [
    { id: "b", start: 5, size: 6 },
    { id: "b", start: 7, size: 6 },
    { id: "block-1", start: 6, size: 6 },
  ])
    assert.throws(() => domain.validateBlocks([source, block]));
  domain.validateBlocks([
    source,
    { id: "block-2", start: 6, size: 6 },
    { id: "block-3", start: 12, size: 5 },
  ]);
});
test("v2 data retains all rooms and selected variant, even extended legacy routes", () => {
  const route = {
    ...structuredClone(source.routes[0]),
    towerId: seeds.towers[0].id,
  };
  route.floors.push({
    id: "floor-6",
    number: 6,
    heroes: [null, null, null, null, null],
  });
  const raw = {
      version: 2,
      customTowers: [],
      routes: [route],
      selectedRoutes: { [route.towerId]: route.id },
    },
    snapshot = structuredClone(raw),
    out = domain.migrateV2(raw, seeds);
  assert.deepEqual(raw, snapshot);
  assert.equal(out.routes[0].floors.length, 6);
  assert.notEqual(out.routes[0].towerId, route.towerId);
  assert.equal(out.customBlocks[0].size, 6);
  assert.equal(
    out.selectedRoutes[domain.key(out.routes[0].towerId, "block-1")],
    route.id,
  );
});
test("block selection is independent, published data is never mutated", () => {
  const local = domain.blank(),
    towerId = seeds.towers[0].id;
  local.customBlocks.push({ id: "b2", towerId, start: 6, size: 5 });
  local.routes.push({ id: "mine", towerId, blockId: "b2", floors: [] });
  assert.equal(domain.routesFor(seeds, local, towerId, "block-1").length, source.routes.length);
  assert.equal(domain.routesFor(seeds, local, towerId, "b2").length, 1);
  const route = domain.routesFor(seeds, local, towerId, "block-1")[0];
  route.name = "changed";
  assert.notEqual(source.routes[0].name, "changed");
});
test("storage failure is surfaced and a recovery copy does not overwrite source", () => {
  const values = new Map([["v2", "original"]]),
    repo = storage.create(
      {
        getItem: (k) => values.get(k) ?? null,
        setItem: (k, v) => values.set(k, v),
      },
      "v3",
    );
  repo.backup("damaged");
  repo.write({ version: 3 });
  assert.equal(values.get("v2"), "original");
  assert.equal(values.get("v3-recovery"), "damaged");
  assert.deepEqual(repo.read(), { version: 3 });
  assert.throws(
    () =>
      storage
        .create(
          {
            setItem() {
              throw Error("quota");
            },
          },
          "v3",
        )
        .write({}),
    /quota/,
  );
});
