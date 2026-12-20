const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict"),
  crypto = require("node:crypto");
const dir = require("node:path").resolve(__dirname, "../towers") + "/";
const script = fs.readFileSync(dir + "towers.js", "utf8"),
  catalog = JSON.parse(fs.readFileSync(dir + "../data/heroes.json")),
  teams = JSON.parse(fs.readFileSync(dir + "../data/teams.json")),
  seed = JSON.parse(fs.readFileSync(dir + "../data/towers/towers.json"));
const storage = new Map();
class El {
  constructor() {
    this.value = "";
    this.hidden = false;
    this.disabled = false;
    this.innerHTML = "";
    this.textContent = "";
    this.handlers = {};
    this.classList = { toggle() {}, add() {} };
  }
  addEventListener(k, f) {
    this.handlers[k] = f;
  }
  showModal() {
    this.open = true;
  }
  close() {
    this.open = false;
  }
  focus() {}
  reset() {}
}
async function app(hash = "") {
  const elements = new Map(),
    get = (id) => {
      if (!elements.has(id)) elements.set(id, new El());
      return elements.get(id);
    };
  let exported;
  class TestURL extends URL {
    static createObjectURL(blob) {
      exported = blob;
      return "blob:test";
    }
    static revokeObjectURL() {}
  }
  const ctx = {
    MsfNavigation: { load: async () => [], render: () => "" },
    MsfStorage: require("../shared/json-repository.js"),
    MsfTower: require("../shared/tower-domain.js"),
    console,
    crypto,
    Blob,
    URL: TestURL,
    setTimeout,
    HTMLImageElement: class {},
    document: {
      baseURI: "https://diffuzy.github.io/msf-counters/towers/",
      getElementById: get,
      addEventListener() {},
      createElement() {
        return { click() {}, remove() {} };
      },
      body: { append() {} },
    },
    localStorage: {
      getItem: (k) => storage.get(k) || null,
      setItem: (k, v) => storage.set(k, v),
    },
    history: { replaceState() {} },
    location: { hash },
    fetch: async (p) => ({
      ok: true,
      json: async () =>
        p.includes("heroes.json")
          ? structuredClone(catalog)
          : p.includes("teams.json")
            ? structuredClone(teams)
            : structuredClone(seed),
    }),
  };
  vm.runInNewContext(script, ctx);
  await new Promise(setImmediate);
  return { get, exported: () => exported };
}
const click = (dataset, extra = {}) => ({
  target: { closest: () => ({ dataset, ...extra }), ...extra },
  preventDefault() {},
});
const submit = { preventDefault() {} };
(async () => {
  assert.equal(seed.towers[0].blocks[0].routes.length, 5);
  assert.equal(
    seed.towers[0].blocks[0].routes[2].floors[0].packName,
    "Iron Raiders",
  );
  assert.equal(
    seed.towers[0].blocks[0].routes[2].floors[1].heroes[2],
    "invisible-woman-mcu",
  );
  assert.deepEqual(seed.towers[0].blocks[0].routes[2].floors[4].heroes, [
    "hulk",
    "spider-man",
    "blade-mighty",
    "rachel-cole-alves",
    "spider-woman-julia",
  ]);
  assert.deepEqual(
    seed.towers[0].blocks[0].routes[2].floors.map((f) => f.number),
    [1, 2, 3, 4, 5],
  );
  const a = await app();
  assert.match(a.get("route-list").innerHTML, /Варіант 1/);
  assert.match(a.get("floor-content").innerHTML, /Crossbones/);
  assert.equal(a.get("add-floor").hidden, true);
  a.get("floor-list").handlers.click(click({ floor: "floor-3" }));
  assert.match(a.get("floor-content").innerHTML, /Amazing Avengers/);
  a.get("route-list").handlers.change({
    target: { name: "route", value: "stark-omega-route-2" },
  });
  assert.match(a.get("floor-content").innerHTML, /Bastion/);
  assert(
    !a
      .get("floor-content")
      .innerHTML.match(
        /<article class="floor-section active"[\s\S]*?<\/article>/,
      )[0]
      .includes("Amazing Avengers"),
  );
  a.get("floor-list").handlers.click(click({ floor: "floor-5" }));
  assert.match(a.get("floor-content").innerHTML, /Amazing Avengers/);
  a.get("route-list").handlers.change({
    target: { name: "route", value: "stark-omega-route-1" },
  });
  assert.match(a.get("floor-content").innerHTML, /A.I. Avengers/);
  // Published routes cannot be edited by the UI action.
  a.get("floor-content").handlers.click(click({ action: "edit-pack" }));
  assert(!a.get("editor").open);
  // A personal variant is a deep copy of all five floors.
  a.get("clone-route").handlers.click();
  a.get("route-name").value = "Мій повний маршрут";
  a.get("route-form").handlers.submit(submit);
  let local = JSON.parse(storage.get("msf-tower-planner-v3"));
  assert.equal(local.routes.length, 1);
  assert.equal(local.routes[0].floors.length, 5);
  assert.deepEqual(
    local.routes[0].floors.map((f) => f.heroes),
    seed.towers[0].blocks[0].routes[0].floors.map((f) => f.heroes),
  );
  a.get("floor-list").handlers.click(click({ floor: "floor-2" }));
  a.get("floor-content").handlers.click(click({ action: "edit-pack" }));
  assert(a.get("editor").open);
  a.get("editor-slots").handlers.click(click({ slot: "0" }));
  a.get("hero-grid").handlers.click(
    click({ hero: "thor" }, { disabled: false }),
  );
  assert.equal(a.get("pack-power").value, "");
  a.get("pack-title").value = "Свій пак";
  a.get("pack-result").value = "win";
  a.get("pack-notes").value = "<script>test</script>";
  a.get("editor-form").handlers.submit(submit);
  assert.match(a.get("floor-content").innerHTML, /&lt;script&gt;/);
  local = JSON.parse(storage.get("msf-tower-planner-v3"));
  assert.equal(local.routes[0].floors[1].heroes[0], "thor");
  assert.equal(
    seed.towers[0].blocks[0].routes[0].floors[1].heroes[0],
    "magneto-phoenix-force",
  );
  a.get("floor-content").handlers.click(
    click({ action: "edit-pack", packFloor: "floor-4" }),
  );
  a.get("pack-title").value = "Пак четвертого поверху";
  a.get("pack-power").value = "";
  a.get("pack-result").value = "untested";
  a.get("pack-notes").value = "";
  a.get("editor-form").handlers.submit(submit);
  local = JSON.parse(storage.get("msf-tower-planner-v3"));
  assert.equal(local.routes[0].floors[3].packName, "Пак четвертого поверху");
  assert.equal(local.routes[0].floors[1].packName, "Свій пак");
  const routeId = local.routes[0].id;
  const b = await app("#stark-tower-omega/" + routeId + "/floor-2");
  assert.match(b.get("floor-content").innerHTML, /Hybrid/);
  const before = storage.get("msf-tower-planner-v3"),
    invalid = structuredClone(local);
  invalid.routes[0].floors[0].heroes = ["unknown", null, null, null, null];
  await b.get("import").handlers.change({
    target: {
      files: [
        {
          size: 100,
          text: async () =>
            JSON.stringify({
              format: "msf-tower-planner",
              version: 3,
              data: invalid,
            }),
        },
      ],
      value: "x",
    },
  });
  assert.equal(storage.get("msf-tower-planner-v3"), before);
  await b.get("import").handlers.change({
    target: {
      files: [
        {
          size: 100,
          text: async () =>
            JSON.stringify({
              format: "msf-tower-planner",
              version: 3,
              data: local,
            }),
        },
      ],
      value: "x",
    },
  });
  assert.equal(
    JSON.parse(storage.get("msf-tower-planner-v3")).routes.length,
    1,
  );
  b.get("new-name").value = "Інша вежа";
  b.get("new-difficulty").value = "Hard";
  b.get("new-floors").value = "2";
  b.get("new-tower-form").handlers.submit(submit);
  assert.match(b.get("tower-select").innerHTML, /Інша вежа/);
  b.get("block-size").value = "6";
  b.get("block-form").handlers.submit(submit);
  assert.match(b.get("block-select").innerHTML, /3–8/);
  assert.match(b.get("floor-content").innerHTML, /Кімната 8/);
  b.get("block-select").handlers.change({ target: { value: "block-1" } });
  assert.match(b.get("floor-content").innerHTML, /Кімната 1/);
  // Export round-trip into an empty browser preserves full routes, not isolated packs.
  const backup = JSON.parse(storage.get("msf-tower-planner-v3"));
  storage.clear();
  const c = await app();
  await c.get("import").handlers.change({
    target: {
      files: [
        {
          size: 100,
          text: async () =>
            JSON.stringify({
              format: "msf-tower-planner",
              version: 3,
              data: backup,
            }),
        },
      ],
      value: "x",
    },
  });
  assert.equal(
    JSON.parse(storage.get("msf-tower-planner-v3")).routes.length,
    3,
  );
  assert.match(c.get("route-list").innerHTML, /Мій повний маршрут/);
  // The selected-block export contains no unrelated drafts and round-trips.
  c.get("export-route").handlers.click();
  const shared = JSON.parse(await c.exported().text());
  assert.equal(shared.scope, "selected-block-variant");
  assert.equal(shared.data.routes.length, 1);
  assert.equal(shared.data.customBlocks.length, 1);
  storage.clear();
  const receiver = await app();
  await receiver.get("import").handlers.change({
    target: {
      files: [{ size: 100, text: async () => JSON.stringify(shared) }],
      value: "x",
    },
  });
  assert.equal(
    JSON.parse(storage.get("msf-tower-planner-v3")).routes.length,
    1,
  );
  // Cross-room duplicates cannot enter a new v3 draft through import.
  const invalidDuplicate = structuredClone(shared);
  invalidDuplicate.data.routes[0].id = "duplicate-test";
  invalidDuplicate.data.routes[0].floors[1].heroes[0] =
    invalidDuplicate.data.routes[0].floors[0].heroes[0];
  const beforeDuplicate = storage.get("msf-tower-planner-v3");
  await receiver.get("import").handlers.change({
    target: {
      files: [
        { size: 100, text: async () => JSON.stringify(invalidDuplicate) },
      ],
      value: "x",
    },
  });
  assert.equal(storage.get("msf-tower-planner-v3"), beforeDuplicate);
  // v2 is migrated on first load, with the old record retained verbatim.
  storage.clear();
  const v2 = {
    version: 2,
    customTowers: [],
    routes: [
      {
        ...structuredClone(seed.towers[0].blocks[0].routes[0]),
        id: "v2-local",
        towerId: seed.towers[0].id,
      },
    ],
    selectedRoutes: { "stark-tower-omega": "v2-local" },
  };
  storage.set("msf-tower-planner-v2", JSON.stringify(v2));
  await app();
  assert.equal(
    JSON.parse(storage.get("msf-tower-planner-v3")).routes[0].blockId,
    "block-1",
  );
  assert.equal(storage.get("msf-tower-planner-v2"), JSON.stringify(v2));
  // Personal checks apply even to read-only published packs, never changing public data.
  storage.clear();
  const personal = await app();
  const snapshot = JSON.stringify(seed);
  const mark = (target, id, checked) =>
    target.get("floor-content").handlers.change({
      target: {
        dataset: { verifiedFloor: id },
        checked,
        closest: () => ({ classList: { toggle() {} } }),
      },
    });
  mark(personal, "floor-1", true);
  const markerData = JSON.parse(storage.get("msf-tower-planner-v3"));
  assert.equal(Object.keys(markerData.verifications).length, 1);
  assert.equal(JSON.stringify(seed), snapshot);
  const restored = await app();
  assert.match(
    restored.get("floor-content").innerHTML,
    /data-verified-floor="floor-1"[^>]*checked/,
  );
  assert(!restored.get("floor-content").innerHTML.includes("Не перевірено"));
  assert(!restored.get("floor-content").innerHTML.includes("Пак для кімнати"));
  assert.match(restored.get("floor-content").innerHTML, /<h3>Hybrid<\/h3>/);
  restored.get("route-list").handlers.change({
    target: { name: "route", value: "stark-omega-route-2" },
  });
  assert(
    !/data-verified-floor="floor-1"[^>]*checked/.test(
      restored.get("floor-content").innerHTML,
    ),
  );
  restored.get("route-list").handlers.change({
    target: { name: "route", value: "stark-omega-route-1" },
  });
  assert.match(
    restored.get("floor-content").innerHTML,
    /data-verified-floor="floor-1"[^>]*checked/,
  );
  restored.get("export").handlers.click();
  const privateBackup = JSON.parse(await restored.exported().text());
  assert.equal(Object.keys(privateBackup.data.verifications).length, 1);
  restored.get("export-route").handlers.click();
  const publicShare = JSON.parse(await restored.exported().text());
  assert.equal(Object.keys(publicShare.data.verifications).length, 0);
  mark(restored, "floor-1", false);
  assert.equal(
    Object.keys(JSON.parse(storage.get("msf-tower-planner-v3")).verifications)
      .length,
    0,
  );
  // Changing the power of a personal copy removes its prior verification.
  restored.get("clone-route").handlers.click();
  restored.get("route-name").value = "Перевірка сили";
  restored.get("route-form").handlers.submit(submit);
  mark(restored, "floor-1", true);
  restored
    .get("floor-content")
    .handlers.click(click({ action: "edit-pack", packFloor: "floor-1" }));
  restored.get("pack-power").value = "123";
  restored.get("pack-result").value = "untested";
  restored.get("pack-notes").value = "";
  restored.get("editor-form").handlers.submit(submit);
  assert(
    !/data-verified-floor="floor-1"[^>]*checked/.test(
      restored.get("floor-content").innerHTML,
    ),
  );
  assert.equal(
    Object.keys(JSON.parse(storage.get("msf-tower-planner-v3")).verifications)
      .length,
    0,
  );
  // Backups restore personal marks; sharing a variant does not transfer them.
  storage.clear();
  const back = await app();
  await back.get("import").handlers.change({
    target: {
      files: [{ size: 100, text: async () => JSON.stringify(privateBackup) }],
      value: "x",
    },
  });
  assert.match(
    back.get("floor-content").innerHTML,
    /data-verified-floor="floor-1"[^>]*checked/,
  );
  storage.clear();
  const guideApp = await app();
  assert.equal(guideApp.get("difficulty-badge").textContent, "Mythic");
  assert(!guideApp.get("floor-content").innerHTML.includes("room-instruction"));
  guideApp
    .get("route-list")
    .handlers.change({
      target: { name: "route", value: "stark-omega-route-4" },
    });
  assert.equal(guideApp.get("difficulty-badge").textContent, "Omega");
  assert.equal(
    (
      guideApp
        .get("floor-content")
        .innerHTML.match(/class="room-instruction"/g) || []
    ).length,
    5,
  );
  assert.match(guideApp.get("floor-content").innerHTML, /Mole Man/);
  guideApp.get("clone-route").handlers.click();
  guideApp.get("route-name").value = "Копія гайда";
  guideApp.get("route-form").handlers.submit(submit);
  assert.equal(
    JSON.parse(storage.get("msf-tower-planner-v3")).routes[0].difficulty,
    "Omega",
  );
  const guideReload = await app();
  assert.equal(guideReload.get("difficulty-badge").textContent, "Omega");
  assert.equal(
    (
      guideReload
        .get("floor-content")
        .innerHTML.match(/class="room-instruction"/g) || []
    ).length,
    5,
  );
  guideReload.get("export-route").handlers.click();
  const instructionExport = JSON.parse(await guideReload.exported().text());
  assert.equal(
    instructionExport.data.routes[0].floors[0].instruction.sourceName,
    "Marvel Church",
  );
  instructionExport.data.routes[0].id = "unsafe-instruction";
  instructionExport.data.routes[0].floors[0].instruction.sourceUrl =
    "javascript:alert(1)";
  const beforeUnsafe = storage.get("msf-tower-planner-v3");
  await guideReload
    .get("import")
    .handlers.change({
      target: {
        files: [
          { size: 100, text: async () => JSON.stringify(instructionExport) },
        ],
        value: "x",
      },
    });
  assert.equal(storage.get("msf-tower-planner-v3"), beforeUnsafe);
  // Old v1 variants are preserved as full route copies; old storage is retained.
  storage.clear();
  const old = {
    version: 1,
    customTowers: [],
    extraFloors: {},
    floorOverrides: {},
    variants: [
      {
        id: "old-v",
        towerId: "stark-tower-omega",
        floorId: "floor-3",
        name: "Старий пак",
        heroes: ["hulk", "vision", "ultron", "oath", "sentry"],
        power: 10,
        result: "untested",
        notes: "",
      },
    ],
  };
  storage.set("msf-tower-planner-v1", JSON.stringify(old));
  await app();
  const migrated = JSON.parse(storage.get("msf-tower-planner-v3"));
  assert.equal(migrated.routes[0].floors.length, 5);
  assert.equal(migrated.routes[0].floors[2].packName, "Старий пак");
  assert(storage.has("msf-tower-planner-v1"));
  console.log(
    "PASS: whole-route switching across all floors, published-route protection, deep clone of 5 floors, personal edits isolated, persistence, escaping, imports, new tower and six-room reset block, v1 data migration.",
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
