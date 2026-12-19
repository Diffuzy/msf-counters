"use strict";
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MsfStorage = api;
})(globalThis, () => {
  // Inject browser storage rather than allowing domain code to access it.
  function create(storage, key) {
    return {
      read() {
        const raw = storage.getItem(key);
        return raw === null ? null : JSON.parse(raw);
      },
      write(value) {
        storage.setItem(key, JSON.stringify(value));
      },
      backup(raw) {
        storage.setItem(key + "-recovery", raw);
      },
    };
  }
  return { create };
});
