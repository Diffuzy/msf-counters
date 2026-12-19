const fs = require("node:fs"),
  assert = require("node:assert/strict"),
  vm = require("node:vm");
const root = require("node:path").resolve(__dirname, ".."),
  script = fs.readFileSync(root + "/features/war/war.js", "utf8");
// Exercise actual asynchronous loader and error presentation without a browser.
(async () => {
  for (const fail of [false, true]) {
    const node = {
        textContent: "",
        querySelectorAll: () => [],
        querySelector: () => ({ remove() {} }),
      },
      requests = [];
    const ctx = {
      URL,
      console,
      MsfNavigation: { load: async () => [], render: () => "" },
      document: {
        baseURI: "https://diffuzy.github.io/msf-counters/",
        getElementById: () => node,
      },
      fetch: async (path) => {
        requests.push(path);
        return {
          ok: !fail,
          json: async () => JSON.parse(fs.readFileSync(root + "/" + path)),
        };
      },
    };
    // Intercept only rendering; all loading, catalog/model setup run unchanged.
    const source = script.replace(
      /const apps\s*=\s*\[\.\.\.root\.querySelectorAll\(['"]\.wr-app['"]\)\];/,
      "globalThis.loadedData=data;globalThis.loadedFamilies=families;return;const apps=[...root.querySelectorAll('.wr-app')];",
    );
    vm.runInNewContext(source, ctx);
    await new Promise(setImmediate);
    assert.deepEqual(requests, ["data/heroes.json", "data/war/counters.json"]);
    if (fail) assert.match(node.textContent, /Не вдалося/);
    else {
      assert.equal(ctx.loadedData.defenses.length, 136);
      assert.equal(ctx.loadedData.heroes.length, 277);
      assert(ctx.loadedFamilies.length > 0);
    }
  }
  console.log(
    "PASS: War loads shared content, groups defenses and reports fetch failures.",
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
