/* Domain rules are independent of DOM, storage and mode presentation. */
"use strict";
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MsfTower = api;
})(globalThis, () => {
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const key = (towerId, blockId) => towerId + ":" + blockId;
  const blank = () => ({
    version: 3,
    customTowers: [],
    customBlocks: [],
    routes: [],
    selectedRoutes: {},
    selectedBlocks: {},
  });
  function validateRoute(
    route,
    block,
    knownHeroes,
    { allowConflicts = false } = {},
  ) {
    if (
      !block ||
      !Array.isArray(route.floors) ||
      route.floors.length !== block.size
    )
      throw Error("Варіант має містити всі кімнати блоку.");
    const numbers = route.floors.map((f) => f.number).sort((a, b) => a - b);
    if (numbers.some((n, i) => n !== block.start + i))
      throw Error("Номери кімнат мають відповідати межам блоку.");
    if (new Set(route.floors.map((f) => f.id)).size !== route.floors.length)
      throw Error("Повтор ідентифікатора кімнати.");
    const used = new Map(),
      conflicts = [];
    for (const floor of route.floors) {
      if (!Array.isArray(floor.heroes) || floor.heroes.length !== 5)
        throw Error("У паку має бути п’ять місць.");
      for (const id of floor.heroes) {
        if (id === null) continue;
        if (!knownHeroes.has(id)) throw Error("Невідомий герой: " + id);
        if (used.has(id))
          conflicts.push({ heroId: id, rooms: [used.get(id), floor.number] });
        else used.set(id, floor.number);
      }
    }
    if (conflicts.length && !allowConflicts)
      throw Error(
        "Персонаж уже використаний у цьому блоці: " +
          conflicts[0].heroId +
          " (кімнати " +
          conflicts[0].rooms.join(", ") +
          ").",
      );
    return conflicts;
  }
  function blocksFor(seeds, local, towerId) {
    const t = [...seeds.towers, ...local.customTowers].find(
      (t) => t.id === towerId,
    );
    return [
      ...(t?.blocks || []),
      ...local.customBlocks.filter((b) => b.towerId === towerId),
    ].sort((a, b) => a.start - b.start);
  }
  function routesFor(seeds, local, towerId, blockId) {
    const block = blocksFor(seeds, local, towerId).find(
      (b) => b.id === blockId,
    );
    return [
      ...(block?.routes || []).map((r) => ({
        ...r,
        towerId,
        blockId,
        shared: true,
      })),
      ...local.routes.filter(
        (r) => r.towerId === towerId && r.blockId === blockId,
      ),
    ];
  }
  function validateBlocks(blocks) {
    const ids = new Set();
    let end = null;
    for (const b of [...blocks].sort((a, b) => a.start - b.start)) {
      if (
        !b ||
        typeof b.id !== "string" ||
        ids.has(b.id) ||
        !Number.isInteger(b.start) ||
        (end === null ? b.start < 1 : b.start !== end + 1) ||
        !Number.isInteger(b.size) ||
        b.size < 1 ||
        b.size > 100 ||
        b.start + b.size - 1 > 999
      )
        throw Error(
          "Блоки мають послідовно покривати кімнати без перетинів і пропусків.",
        );
      ids.add(b.id);
      end = b.start + b.size - 1;
    }
  }
  // v2 did not record reset boundaries. Preserve every original room in a legacy
  // block rather than guessing where a reset happened. Source storage stays intact.
  function migrateV2(raw, seeds) {
    if (
      !raw ||
      raw.version !== 2 ||
      !Array.isArray(raw.routes) ||
      !Array.isArray(raw.customTowers)
    )
      throw Error("Непідтримуваний старий формат.");
    const out = blank();
    out.customTowers = clone(raw.customTowers);
    for (const tower of out.customTowers) {
      const route = raw.routes.find((r) => r.towerId === tower.id);
      if (!route?.floors?.length) throw Error("У старій вежі немає кімнат.");
      out.customBlocks.push({
        id: "block-1",
        towerId: tower.id,
        start: Math.min(...route.floors.map((f) => f.number)),
        size: route.floors.length,
        revision: 1,
        legacy: true,
      });
    }
    for (const original of raw.routes) {
      const tower = seeds.towers.find((t) => t.id === original.towerId),
        block =
          tower?.blocks[0] ||
          out.customBlocks.find((b) => b.towerId === original.towerId);
      if (!block) throw Error("Вежу старого варіанта не знайдено.");
      // Preserve extended v2 variants in a separate local tower when their bounds
      // differ from the new published block; never truncate rooms.
      let towerId = original.towerId,
        blockId = block.id;
      if (tower && original.floors.length !== block.size) {
        towerId = "legacy-" + original.id;
        blockId = "block-1";
        out.customTowers.push({
          id: towerId,
          name: tower.name + " · перенесено",
          difficulty: tower.difficulty,
        });
        out.customBlocks.push({
          id: blockId,
          towerId,
          start: Math.min(...original.floors.map((f) => f.number)),
          size: original.floors.length,
          revision: 1,
          legacy: true,
        });
      }
      out.routes.push({
        ...clone(original),
        towerId,
        blockId,
        needsReview: true,
      });
    }
    for (const [towerId, routeId] of Object.entries(raw.selectedRoutes || {})) {
      const r = out.routes.find((r) => r.id === routeId);
      const blockId =
        r?.blockId || seeds.towers.find((t) => t.id === towerId)?.blocks[0]?.id;
      if (blockId) {
        out.selectedRoutes[key(r?.towerId || towerId, blockId)] = routeId;
        out.selectedBlocks[r?.towerId || towerId] = blockId;
      }
    }
    return out;
  }
  return {
    clone,
    key,
    blank,
    blocksFor,
    routesFor,
    validateRoute,
    validateBlocks,
    migrateV2,
  };
});
