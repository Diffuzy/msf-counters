"use strict";
(() => {
  const $ = (id) => document.getElementById(id),
    KEY = "msf-tower-planner-v3",
    V2_KEY = "msf-tower-planner-v2",
    OLD_KEY = "msf-tower-planner-v1";
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const esc = (x) =>
    String(x ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const norm = (x) =>
    String(x)
      .normalize("NFKC")
      .toLowerCase()
      .replace(/ґ/g, "г")
      .replace(/[^\p{L}\p{N}]/gu, "");
  const uid = () => crypto.randomUUID(),
    blank = MsfTower.blank;
  const resultNames = {
    untested: "Не перевірено",
    win: "Перемога",
    loss: "Не вдалося",
  };
  const repository = MsfStorage.create(
    {
      getItem: (key) => localStorage.getItem(key),
      setItem: (key, value) => localStorage.setItem(key, value),
    },
    KEY,
  );
  let catalogue,
    seeds,
    heroes,
    byId,
    local = blank(),
    activeTower,
    activeBlock,
    activeRoute,
    activeFloor,
    draft,
    pickerSlot,
    routeDialogMode,
    persistent = true,
    recoveryRaw = null;
  function notify(message, error = false) {
    $("notice").textContent = message;
    $("notice").classList.toggle("error", error);
    $("notice").hidden = false;
  }
  function storageWarning() {
    $("storage-message").textContent =
      "Браузер не дозволяє збереження. Зміни залишаються в пам’яті до закриття сторінки. Зроби експорт, щоб їх не втратити.";
    $("storage-message").classList.add("error");
    notify(
      "Браузер не дозволяє збереження. Зроби резервну копію через Налаштування.",
      true,
    );
  }
  function save() {
    try {
      if (recoveryRaw !== null) {
        repository.backup(recoveryRaw);
        recoveryRaw = null;
      }
      repository.write(local);
      persistent = true;
    } catch {
      persistent = false;
      storageWarning();
    }
  }
  function towers() {
    return [...seeds.towers, ...local.customTowers];
  }
  function currentTower() {
    return towers().find((t) => t.id === activeTower);
  }
  function blocksFor(towerId) {
    return MsfTower.blocksFor(seeds, local, towerId);
  }
  function currentBlock() {
    return blocksFor(activeTower).find((b) => b.id === activeBlock);
  }
  function routesFor(towerId) {
    return MsfTower.routesFor(seeds, local, towerId, activeBlock);
  }
  function selectionKey() {
    return MsfTower.key(activeTower, activeBlock);
  }
  function activateBlock(id) {
    activeBlock = id;
    local.selectedBlocks[activeTower] = id;
    const available = routesFor(activeTower);
    activeRoute = available.some(
      (r) => r.id === local.selectedRoutes[selectionKey()],
    )
      ? local.selectedRoutes[selectionKey()]
      : available[0]?.id;
    activeFloor = null;
    save();
    render();
  }
  function currentRoute() {
    return routesFor(activeTower).find((r) => r.id === activeRoute);
  }
  function currentFloor() {
    return currentRoute()?.floors.find((f) => f.id === activeFloor);
  }
  function imageMarkup(id) {
    const h = byId[id];
    if (!h)
      return '<div class="hero"><span class="empty-portrait">+</span><span class="hero-name">На вибір</span></div>';
    const longest = Math.max(...h.name.split(/\s+/).map((word) => word.length));
    return `<div class="hero" style="--name-length:${longest}">${h.image ? `<img class="portrait" src="${esc(h.image)}" alt="${esc(h.name)}" title="${esc(h.name + " [" + h.uk + "]")}" width="64" height="95" loading="lazy">` : `<span class="empty-portrait initials" title="Портрет ще не додано">${esc(h.name)}</span>`}<span class="hero-name">${esc(h.name.replaceAll("-", "‑"))}</span></div>`;
  }
  function packTitle(floor) {
    const signature = (ids) => [...ids].sort().join("|");
    const preset =
      floor.heroes.every(Boolean) &&
      catalogue.presets.find(
        (p) => signature(p.heroes) === signature(floor.heroes),
      );
    if (!preset) return "Hybrid";
    const approved = seeds.towers
      .flatMap((t) =>
        t.blocks.flatMap((b) => b.routes.flatMap((r) => r.floors)),
      )
      .find(
        (f) =>
          f.packName &&
          !/[+,]/.test(f.packName) &&
          signature(f.heroes) === signature(floor.heroes),
      );
    return approved?.packName || preset.name;
  }

  function verificationKey(
    floor,
    routeId = activeRoute,
    towerId = activeTower,
    blockId = activeBlock,
  ) {
    return JSON.stringify([
      towerId,
      blockId,
      routeId,
      floor.id,
      floor.heroes,
      floor.power,
    ]);
  }
  function selectRoute(routeId) {
    const number = currentFloor()?.number || 1;
    activeRoute = routeId;
    const route = currentRoute();
    activeFloor = (
      route.floors.find((f) => f.number === number) || route.floors[0]
    ).id;
    local.selectedRoutes[selectionKey()] = routeId;
    save();
    render();
  }
  function render() {
    const tower = currentTower(),
      available = routesFor(activeTower);
    if (!available.some((r) => r.id === activeRoute))
      activeRoute = available[0]?.id;
    $("block-select").innerHTML = blocksFor(activeTower)
      .map(
        (b) =>
          `<option value="${esc(b.id)}" ${b.id === activeBlock ? "selected" : ""}>Кімнати ${b.start}–${b.start + b.size - 1}</option>`,
      )
      .join("");
    const route = currentRoute(),
      floors = [...route.floors].sort((a, b) => a.number - b.number);
    if (!floors.some((f) => f.id === activeFloor)) activeFloor = floors[0].id;
    const floor = currentFloor();
    $("tower-select").innerHTML = towers()
      .map(
        (t) =>
          `<option value="${esc(t.id)}" ${t.id === activeTower ? "selected" : ""}>${esc(t.name)}</option>`,
      )
      .join("");
    $("difficulty-badge").textContent =
      route.difficulty || tower.difficulty || "";
    $("difficulty-badge").hidden = !(route.difficulty || tower.difficulty);
    $("route-list").innerHTML = available
      .map(
        (r) =>
          `<label class="route-card ${r.id === activeRoute ? "active" : ""}"><input type="radio" name="route" value="${esc(r.id)}" ${r.id === activeRoute ? "checked" : ""}><span><strong>${esc(r.name)}</strong></span></label>`,
      )
      .join("");
    $("route-rule").textContent =
      `Обери один варіант для кімнат ${currentBlock().start}–${currentBlock().start + currentBlock().size - 1}. Персонажі в межах блоку не повторюються. Після скидання наступний блок має власні варіанти.`;
    if (route.needsReview)
      notify(
        "Перенесений варіант має повтори персонажів. Виправ їх перед збереженням.",
        true,
      );
    $("route-actions").innerHTML = route.shared
      ? ""
      : `<button class="small" data-route-action="rename">Змінити назву</button><button class="small" data-route-action="delete" ${available.length === 1 ? 'disabled title="У вежі має залишитися хоча б один маршрут"' : ""}>Прибрати мій варіант</button>`;
    $("add-floor").hidden = true;
    $("floor-list").innerHTML = floors
      .map(
        (f) =>
          `<button class="floor-button" data-floor="${esc(f.id)}" ${f.id === activeFloor ? 'aria-current="true"' : ""}><strong>Кімната ${f.number}</strong><small>${esc(packTitle(f))}</small></button>`,
      )
      .join("");
    const index = floors.findIndex((f) => f.id === activeFloor),
      allKnown = floor.heroes.every(Boolean);
    $("floor-content").innerHTML = floors
      .map((f, i) => floorMarkup(tower, route, f, floors, i))
      .join("");
    try {
      history.replaceState(
        null,
        "",
        "#" +
          [activeTower, activeBlock, activeRoute, activeFloor]
            .map(encodeURIComponent)
            .join("/"),
      );
    } catch {}
  }
  function instructionMarkup(floor) {
    const guide = floor.instruction;
    if (!guide?.text) return "";
    return `<details class="room-instruction"><summary>Інструкція<span class="sr"> · кімната ${floor.number}</span></summary><div class="instruction-body"><p>${esc(guide.text)}</p>${guide.sourceUrl ? `<a href="${esc(guide.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(guide.sourceName || "Джерело")}${guide.difficulty ? " · " + esc(guide.difficulty) : ""}</a>` : ""}</div></details>`;
  }
  function cleanInstruction(guide) {
    if (!guide) return undefined;
    const out = { text: text(guide.text, 3000) };
    if (guide.sourceUrl) {
      let url;
      try {
        url = new URL(guide.sourceUrl);
      } catch {
        throw Error("Некоректне посилання інструкції.");
      }
      if (url.protocol !== "https:")
        throw Error("Посилання інструкції має використовувати HTTPS.");
      out.sourceUrl = text(url.href, 500);
      out.sourceName = text(guide.sourceName || "Джерело", 100);
    }
    if (guide.difficulty) out.difficulty = text(guide.difficulty, 60);
    return out;
  }
  function floorMarkup(tower, route, floor, floors, index) {
    const checked = local.verifications?.[verificationKey(floor)] === true;
    return `<article class="floor-section ${floor.id === activeFloor ? "active" : ""}" data-floor-section="${esc(floor.id)}" aria-labelledby="heading-${esc(floor.id)}"><div class="floor-heading"><h2 id="heading-${esc(floor.id)}">Кімната ${floor.number}</h2></div><div class="enemy"><div class="enemy-title"><h3>${esc(packTitle(floor))}</h3><div class="pack-meta">${floor.power == null ? "" : `<span class="power" title="${route.shared ? "Сила паку автора" : "Сила мого паку"}">${Number(floor.power).toLocaleString("uk-UA")}</span>`}<label class="personal-check ${checked ? "is-checked" : ""}" title="Перевірено мною · лише в цьому браузері"><input type="checkbox" data-verified-floor="${esc(floor.id)}" aria-label="Кімната ${floor.number}: перевірено мною" ${checked ? "checked" : ""}><span class="sr">Перевірено мною</span></label></div></div><div class="squad">${floor.heroes.map(imageMarkup).join("")}</div>${floor.notes ? `<p class="floor-notes">${esc(floor.notes)}</p>` : ""}</div>${instructionMarkup(floor)}${route.shared ? "" : `<button class="edit-pack" data-action="edit-pack" data-pack-floor="${esc(floor.id)}">Редагувати пак</button>`}<div class="floor-controls"><button data-action="prev-floor" ${index === 0 ? "disabled" : ""}>Попередня кімната</button><span class="muted">${index + 1} / ${floors.length}</span><button data-action="next-floor" ${index === floors.length - 1 ? "disabled" : ""}>Наступна кімната</button></div></article>`;
  }
  function routeDialog(mode) {
    routeDialogMode = mode;
    const r = currentRoute();
    $("route-dialog-title").textContent =
      mode === "rename" ? "Назва свого маршруту" : "Свій варіант проходження";
    $("route-name").value = mode === "rename" ? r.name : r.name + " · мій";
    $("route-dialog-hint").textContent =
      mode === "rename"
        ? "Зміна назви не змінює склади."
        : `Копія всього блоку «${r.name}»: ${r.floors.length} кімнат. Після збереження можна редагувати свої паки.`;
    $("route-dialog").showModal();
  }
  function openEditor() {
    if (currentRoute().shared) return;
    const floor = currentFloor();
    draft = clone(floor);
    $("editor-title").textContent = "Пак · поверх " + floor.number;
    $("editor-context").textContent = "Твій маршрут: " + currentRoute().name;
    $("pack-title").value = draft.packName || "";
    $("pack-power").value = draft.power ?? "";
    $("pack-result").value = draft.result || "untested";
    $("pack-notes").value = draft.notes || "";
    $("preset").value = "";
    $("editor-error").textContent = "";
    renderSlots();
    $("editor").showModal();
  }
  function renderSlots() {
    $("editor-slots").innerHTML = draft.heroes
      .map(
        (id, i) =>
          `<button type="button" class="slot-button" data-slot="${i}" aria-label="Місце ${i + 1}: ${esc(byId[id]?.name || "обрати героя")}">${imageMarkup(id)}</button>`,
      )
      .join("");
  }
  function renderPicker() {
    const used = new Set(
      currentRoute()
        .floors.filter((f) => f.id !== draft.id)
        .flatMap((f) => f.heroes)
        .filter(Boolean),
    );
    const q = norm($("hero-search").value),
      list = heroes.filter((h) => h.search.includes(q));
    $("picker-count").textContent = `${list.length} героїв`;
    $("hero-grid").innerHTML =
      list
        .map(
          (h) =>
            `<button type="button" class="pick ${draft.heroes[pickerSlot] === h.id ? "selected" : ""}" data-hero="${esc(h.id)}" ${used.has(h.id) || (draft.heroes.includes(h.id) && draft.heroes[pickerSlot] !== h.id) ? 'disabled title="Уже використаний у цьому блоці"' : ""}>${imageMarkup(h.id)}</button>`,
        )
        .join("") || '<p class="muted">Героя не знайдено.</p>';
  }
  function chooseHero(id) {
    if (draft.heroes[pickerSlot] !== id) {
      const previous = byId[draft.heroes[pickerSlot]];
      if (previous && $("pack-title").value.includes(previous.name))
        $("pack-title").value = $("pack-title").value.replace(
          previous.name,
          byId[id]?.name || "На вибір",
        );
      draft.heroes[pickerSlot] = id;
      $("pack-power").value = "";
      $("pack-result").value = "untested";
    }
    $("hero-picker").close();
    renderSlots();
  }
  function power(value) {
    if (value === "" || value == null) return null;
    const n = Number(value);
    if (!Number.isSafeInteger(n) || n < 0 || n > 999999999999)
      throw Error("Сила має бути цілим невід’ємним числом.");
    return n;
  }
  const validId = (x) =>
    typeof x === "string" &&
    /^[a-zA-Z0-9_-]{1,100}$/.test(x) &&
    !["__proto__", "constructor", "prototype"].includes(x);
  function text(x, max = 3000) {
    if (typeof x !== "string" || x.length > max)
      throw Error("Некоректний текст у файлі.");
    return x;
  }
  function squad(ids) {
    if (
      !Array.isArray(ids) ||
      ids.length !== 5 ||
      ids.some((id) => id !== null && !byId[id]) ||
      new Set(ids.filter(Boolean)).size !== ids.filter(Boolean).length
    )
      throw Error(
        "Некоректний склад: потрібні п’ять місць без повторів і лише відомі герої.",
      );
    return [...ids];
  }
  function cleanFloor(f) {
    if (
      !f ||
      !validId(f.id) ||
      !Number.isInteger(f.number) ||
      f.number < 1 ||
      f.number > 999
    )
      throw Error("Некоректний поверх.");
    const result = f.result || "untested";
    if (!Object.hasOwn(resultNames, result))
      throw Error("Некоректний результат.");
    return {
      id: f.id,
      number: f.number,
      heroes: squad(f.heroes),
      packName: text(f.packName || "", 150),
      power: power(f.power),
      notes: text(f.notes || ""),
      result,
      ...(f.instruction
        ? { instruction: cleanInstruction(f.instruction) }
        : {}),
    };
  }
  function cleanLocal(raw) {
    if (
      !raw ||
      raw.version !== 3 ||
      !Array.isArray(raw.customTowers) ||
      !Array.isArray(raw.customBlocks) ||
      !Array.isArray(raw.routes) ||
      raw.customTowers.length > 100 ||
      raw.routes.length > 500 ||
      raw.customBlocks.length > 500
    )
      throw Error("Непідтримуваний формат даних.");
    const out = blank(),
      towerIds = new Set(seeds.towers.map((t) => t.id)),
      routeIds = new Set(
        seeds.towers.flatMap((t) =>
          t.blocks.flatMap((b) => b.routes.map((r) => r.id)),
        ),
      );
    out.customTowers = raw.customTowers.map((t) => {
      if (!t || !validId(t.id) || towerIds.has(t.id))
        throw Error("Некоректна вежа.");
      towerIds.add(t.id);
      return {
        id: t.id,
        name: text(t.name, 100),
        difficulty: text(t.difficulty || "", 60),
      };
    });
    out.customBlocks = raw.customBlocks.map((b) => {
      if (!b || !validId(b.id) || !towerIds.has(b.towerId))
        throw Error("Некоректний блок.");
      return {
        id: b.id,
        towerId: b.towerId,
        start: b.start,
        size: b.size,
        revision: 1,
        ...(b.legacy ? { legacy: true } : {}),
      };
    });
    for (const id of towerIds) {
      const blocks = MsfTower.blocksFor(seeds, out, id);
      if (!blocks.length) throw Error("У вежі немає блоку.");
      MsfTower.validateBlocks(blocks);
    }
    out.routes = raw.routes.map((r) => {
      if (
        !r ||
        !validId(r.id) ||
        routeIds.has(r.id) ||
        !towerIds.has(r.towerId) ||
        !validId(r.blockId) ||
        !Array.isArray(r.floors) ||
        !r.floors.length ||
        r.floors.length > 100
      )
        throw Error("Некоректний варіант блоку.");
      routeIds.add(r.id);
      const floors = r.floors.map(cleanFloor),
        block = MsfTower.blocksFor(seeds, out, r.towerId).find(
          (b) => b.id === r.blockId,
        ),
        route = {
          id: r.id,
          towerId: r.towerId,
          blockId: r.blockId,
          name: text(r.name, 100),
          floors,
          updatedAt: text(r.updatedAt || "", 60),
          ...(r.difficulty ? { difficulty: text(r.difficulty, 60) } : {}),
        };
      const conflicts = MsfTower.validateRoute(
        route,
        block,
        new Set(heroes.map((h) => h.id)),
        { allowConflicts: !!r.needsReview },
      );
      if (conflicts.length) route.needsReview = true;
      if (
        r.basedOn &&
        validId(r.basedOn.id) &&
        Number.isInteger(r.basedOn.revision) &&
        r.basedOn.revision > 0
      )
        route.basedOn = { id: r.basedOn.id, revision: r.basedOn.revision };
      return route;
    });
    for (const id of towerIds)
      for (const b of MsfTower.blocksFor(seeds, out, id)) {
        const routes = MsfTower.routesFor(seeds, out, id, b.id);
        if (!routes.length) throw Error("У блоці немає варіанта.");
        const k = MsfTower.key(id, b.id),
          rid = raw.selectedRoutes?.[k];
        if (routes.some((r) => r.id === rid)) out.selectedRoutes[k] = rid;
      }
    for (const [id, bid] of Object.entries(raw.selectedBlocks || {}))
      if (
        towerIds.has(id) &&
        MsfTower.blocksFor(seeds, out, id).some((b) => b.id === bid)
      )
        out.selectedBlocks[id] = bid;
    const markers = raw.verifications || {};
    if (
      typeof markers !== "object" ||
      Array.isArray(markers) ||
      Object.keys(markers).length > 10000
    )
      throw Error("Некоректні позначки перевірки.");
    out.verifications = {};
    for (const towerId of towerIds)
      for (const block of MsfTower.blocksFor(seeds, out, towerId))
        for (const route of MsfTower.routesFor(seeds, out, towerId, block.id))
          for (const floor of route.floors) {
            const k = verificationKey(floor, route.id, towerId, block.id);
            if (markers[k] === true) out.verifications[k] = true;
          }
    return out;
  }
  function migrateOld(raw) {
    if (
      !raw ||
      raw.version !== 1 ||
      !Array.isArray(raw.customTowers) ||
      !Array.isArray(raw.variants)
    )
      throw Error("Непідтримуваний старий формат.");
    const out = {
      version: 2,
      customTowers: [],
      routes: [],
      selectedRoutes: {},
    };
    const oldTowers = [
      ...seeds.towers.map((t) => ({
        id: t.id,
        name: t.name,
        difficulty: t.difficulty,
        floors: t.blocks[0].routes[0].floors.map((f) => ({
          ...f,
          baseHeroes: f.heroes,
          note: f.notes,
        })),
      })),
      ...raw.customTowers,
    ];
    const floorsFor = (t) =>
      [...t.floors, ...(raw.extraFloors?.[t.id] || [])].map((f) => {
        const merged = { ...f, ...raw.floorOverrides?.[t.id + ":" + f.id] };
        return cleanFloor({
          ...merged,
          heroes: merged.baseHeroes || merged.enemies || merged.heroes,
          notes: merged.note || merged.notes || "",
        });
      });
    for (const t of oldTowers.filter((t) =>
      seeds.towers.some((s) => s.id === t.id),
    )) {
      if (
        Object.keys(raw.floorOverrides || {}).some((k) =>
          k.startsWith(t.id + ":"),
        ) ||
        (raw.extraFloors?.[t.id] || []).length
      )
        out.routes.push({
          id: uid(),
          towerId: t.id,
          name: "Локальні зміни зі старої версії",
          floors: floorsFor(t),
          updatedAt: new Date().toISOString(),
        });
    }
    for (const t of raw.customTowers) {
      out.customTowers.push({
        id: t.id,
        name: t.name,
        difficulty: t.difficulty || "",
      });
      out.routes.push({
        id: uid(),
        towerId: t.id,
        name: "Варіант зі старої версії",
        floors: floorsFor(t),
        updatedAt: new Date().toISOString(),
      });
    }
    for (const v of raw.variants) {
      const t = oldTowers.find((t) => t.id === v.towerId);
      if (!t) throw Error("Вежу зі старого запису не знайдено.");
      const floors = floorsFor(t);
      const index = floors.findIndex((f) => f.id === v.floorId);
      if (index < 0) throw Error("Кімната зі старого запису не знайдено.");
      floors[index] = cleanFloor({
        ...floors[index],
        heroes: v.heroes,
        packName: v.name,
        notes: v.notes || "",
        power: v.power,
        result: v.result,
      });
      out.routes.push({
        id: uid(),
        towerId: t.id,
        name: "Перенесено: " + String(v.name).slice(0, 85),
        floors,
        updatedAt: new Date().toISOString(),
      });
    }
    return cleanLocal(MsfTower.migrateV2(out, seeds));
  }
  function exportData(selected = false) {
    let data = local;
    if (selected) {
      const tower = currentTower(),
        block = currentBlock(),
        route = currentRoute(),
        towerId = uid();
      data = blank();
      data.customTowers.push({
        id: towerId,
        name:
          tower.name +
          " · " +
          (route.difficulty || tower.difficulty || "") +
          " · копія блоку",
        difficulty: route.difficulty || tower.difficulty || "",
      });
      data.customBlocks.push({
        id: block.id,
        towerId,
        start: block.start,
        size: block.size,
        revision: 1,
      });
      data.routes.push({
        ...clone(route),
        id: uid(),
        towerId,
        blockId: block.id,
        basedOn: { id: route.id, revision: route.revision || 1 },
      });
      data = cleanLocal(data);
    }
    const payload = {
      format: "msf-tower-planner",
      version: 3,
      scope: selected ? "selected-block-variant" : "backup",
      exportedAt: new Date().toISOString(),
      data,
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download =
      "msf-" +
      (selected ? "variant" : "towers") +
      "-" +
      new Date().toISOString().slice(0, 10) +
      ".json";
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify(
      selected
        ? "Експортовано лише обраний варіант блоку."
        : "Експортовано резервну копію всіх твоїх веж, блоків і варіантів.",
    );
  }
  async function importData(e) {
    const file = e.target.files[0];
    if (!file) return;
    try {
      if (file.size > 2_000_000)
        throw Error("Файл завеликий. Максимум — 2 МБ.");
      const payload = JSON.parse(await file.text());
      if (
        payload.format !== "msf-tower-planner" ||
        ![1, 2, 3].includes(payload.version)
      )
        throw Error("Потрібен JSON із цієї сторінки.");
      const incoming =
          payload.version === 1
            ? migrateOld(payload.data)
            : cleanLocal(
                payload.version === 2
                  ? MsfTower.migrateV2(payload.data, seeds)
                  : payload.data,
              ),
        merged = clone(local);
      for (const t of incoming.customTowers)
        if (!merged.customTowers.some((x) => x.id === t.id))
          merged.customTowers.push(t);
      for (const b of incoming.customBlocks)
        if (
          !merged.customBlocks.some(
            (x) => x.towerId === b.towerId && x.id === b.id,
          )
        )
          merged.customBlocks.push(b);
      let added = 0;
      for (const r of incoming.routes)
        if (!merged.routes.some((x) => x.id === r.id)) {
          merged.routes.push(r);
          added++;
        }
      merged.verifications = {
        ...(incoming.verifications || {}),
        ...(merged.verifications || {}),
      };
      local = cleanLocal(merged);
      save();
      render();
      notify(
        `Додано варіантів блоків: ${added}. Наявні варіанти не перезаписані.`,
      );
    } catch (error) {
      notify("Не вдалося імпортувати: " + error.message, true);
    } finally {
      e.target.value = "";
    }
  }
  function bind() {
    $("floor-content").addEventListener("change", (e) => {
      const id = e.target.dataset?.verifiedFloor;
      if (!id) return;
      const floor = currentRoute().floors.find((f) => f.id === id);
      if (!floor) return;
      const k = verificationKey(floor);
      local.verifications ||= {};
      if (e.target.checked) local.verifications[k] = true;
      else delete local.verifications[k];
      save();
      e.target
        .closest(".personal-check")
        ?.classList.toggle("is-checked", e.target.checked);
    });
    $("import-button").addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        $("import").click();
      }
    });
    document.addEventListener("click", (e) => {
      const b = e.target.closest("[data-close]");
      if (b) $(b.dataset.close).close();
    });
    $("tower-select").addEventListener("change", (e) => {
      activeTower = e.target.value;
      activateBlock(
        local.selectedBlocks[activeTower] || blocksFor(activeTower)[0].id,
      );
    });
    $("block-select").addEventListener("change", (e) =>
      activateBlock(e.target.value),
    );
    $("new-block").addEventListener("click", () => {
      $("block-size").value = "5";
      $("block-dialog").showModal();
    });
    $("block-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const size = Number($("block-size").value);
      if (!Number.isInteger(size) || size < 1 || size > 6) return;
      const bs = blocksFor(activeTower),
        start = Math.max(...bs.map((b) => b.start + b.size)),
        block = { id: uid(), towerId: activeTower, start, size, revision: 1 };
      if (start + size - 1 > 999) return;
      local.customBlocks.push(block);
      const route = {
        id: uid(),
        towerId: activeTower,
        blockId: block.id,
        name: "Мій варіант 1",
        floors: Array.from({ length: size }, (_, i) => emptyFloor(start + i)),
        updatedAt: new Date().toISOString(),
      };
      local.routes.push(route);
      $("block-dialog").close();
      activateBlock(block.id);
    });
    $("route-list").addEventListener("change", (e) => {
      if (e.target.name === "route") selectRoute(e.target.value);
    });
    $("floor-list").addEventListener("click", (e) => {
      const b = e.target.closest("[data-floor]");
      if (b) {
        activeFloor = b.dataset.floor;
        render();
      }
    });
    $("clone-route").addEventListener("click", () => routeDialog("clone"));
    $("route-actions").addEventListener("click", (e) => {
      const b = e.target.closest("[data-route-action]");
      if (!b || currentRoute().shared) return;
      if (b.dataset.routeAction === "rename") routeDialog("rename");
      else if (
        b.dataset.routeAction === "delete" &&
        routesFor(activeTower).length > 1
      )
        $("delete-dialog").showModal();
    });
    $("route-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = $("route-name").value.trim();
      if (!name) return;
      if (routeDialogMode === "rename") {
        const r = local.routes.find((r) => r.id === activeRoute);
        r.name = name;
        r.updatedAt = new Date().toISOString();
      } else {
        const source = currentRoute(),
          r = {
            id: uid(),
            towerId: activeTower,
            blockId: activeBlock,
            basedOn: { id: source.id, revision: source.revision || 1 },
            difficulty: source.difficulty || currentTower().difficulty || "",
            name,
            ...(source.needsReview ? { needsReview: true } : {}),
            floors: source.floors.map((f) => ({
              ...clone(f),
              result: "untested",
            })),
            updatedAt: new Date().toISOString(),
          };
        local.routes.push(r);
        activeRoute = r.id;
        local.selectedRoutes[selectionKey()] = r.id;
      }
      save();
      $("route-dialog").close();
      render();
      notify(
        persistent
          ? "Варіант блоку збережено в цьому браузері."
          : "Маршрут створено. Зроби експорт для збереження.",
        !persistent,
      );
    });
    $("floor-content").addEventListener("click", (e) => {
      const b = e.target.closest("[data-action]");
      if (!b || b.disabled) return;
      const action = b.dataset.action;
      if (action === "clone-route") routeDialog("clone");
      else if (action === "edit-pack") {
        if (
          b.dataset.packFloor &&
          currentRoute()?.floors.some((f) => f.id === b.dataset.packFloor)
        )
          activeFloor = b.dataset.packFloor;
        openEditor();
      } else {
        const fs = [...currentRoute()?.floors].sort(
            (a, b) => a.number - b.number,
          ),
          i = fs.findIndex((f) => f.id === activeFloor),
          next =
            action === "prev-floor"
              ? fs[i - 1]
              : action === "next-floor"
                ? fs[i + 1]
                : null;
        if (next) {
          activeFloor = next.id;
          render();
        }
      }
    });
    $("editor-slots").addEventListener("click", (e) => {
      const b = e.target.closest("[data-slot]");
      if (b) {
        pickerSlot = Number(b.dataset.slot);
        $("hero-search").value = "";
        renderPicker();
        $("hero-picker").showModal();
        $("hero-search").focus();
      }
    });
    $("hero-search").addEventListener("input", renderPicker);
    $("hero-grid").addEventListener("click", (e) => {
      const b = e.target.closest("[data-hero]");
      if (b && !b.disabled) chooseHero(b.dataset.hero);
    });
    $("empty-slot").addEventListener("click", () => chooseHero(null));
    $("preset").addEventListener("change", (e) => {
      const p = catalogue.presets.find((p) => p.id === e.target.value);
      if (!p) return;
      draft.heroes = [...p.heroes];
      if (
        !$("pack-title").value.trim() ||
        $("pack-title").value === draft.packName
      )
        $("pack-title").value = p.name;
      $("pack-power").value = "";
      $("pack-result").value = "untested";
      renderSlots();
    });
    $("editor-form").addEventListener("submit", (e) => {
      e.preventDefault();
      try {
        const route = local.routes.find((r) => r.id === activeRoute);
        if (!route) throw Error("Редагувати можна лише свій маршрут.");
        const packName = $("pack-title").value.trim();
        if (!packName) throw Error("Вкажи назву паку.");
        const updated = cleanFloor({
          ...draft,
          packName,
          power: power($("pack-power").value),
          result: $("pack-result").value,
          notes: $("pack-notes").value.trim(),
        });
        if (!updated.heroes.some(Boolean))
          throw Error("Обери хоча б одного героя.");
        const i = route.floors.findIndex((f) => f.id === activeFloor);
        const candidate = {
          ...route,
          floors: route.floors.map((f, n) => (n === i ? updated : f)),
        };
        MsfTower.validateRoute(
          candidate,
          currentBlock(),
          new Set(heroes.map((h) => h.id)),
        );
        if (verificationKey(route.floors[i]) !== verificationKey(updated))
          delete local.verifications?.[verificationKey(route.floors[i])];
        if (
          JSON.stringify(route.floors[i].heroes) !==
          JSON.stringify(updated.heroes)
        )
          delete updated.instruction;
        route.floors[i] = updated;
        delete route.needsReview;
        route.updatedAt = new Date().toISOString();
        save();
        $("editor").close();
        render();
        notify(
          persistent
            ? "Пак збережено у твоєму маршруті."
            : "Зміни застосовано. Зроби експорт.",
          !persistent,
        );
      } catch (error) {
        $("editor-error").textContent = error.message;
      }
    });
    $("confirm-delete").addEventListener("click", () => {
      if (currentRoute().shared || routesFor(activeTower).length < 2) return;
      local.routes = local.routes.filter((r) => r.id !== activeRoute);
      activeRoute = routesFor(activeTower)[0].id;
      local.selectedRoutes[selectionKey()] = activeRoute;
      save();
      $("delete-dialog").close();
      render();
      notify("Локальний маршрут прибрано.");
    });
    $("new-tower").addEventListener("click", () => {
      $("new-tower-form").reset();
      $("new-tower-dialog").showModal();
    });
    $("new-tower-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = $("new-name").value.trim(),
        count = Number($("new-floors").value);
      if (!name || !Number.isInteger(count) || count < 1 || count > 6) return;
      const t = {
          id: uid(),
          name,
          difficulty: $("new-difficulty").value.trim(),
        },
        block = {
          id: "block-1",
          towerId: t.id,
          start: 1,
          size: count,
          revision: 1,
        },
        r = {
          id: uid(),
          towerId: t.id,
          blockId: block.id,
          name: "Мій варіант 1",
          floors: Array.from({ length: count }, (_, i) => emptyFloor(i + 1)),
          updatedAt: new Date().toISOString(),
        };
      local.customTowers.push(t);
      local.customBlocks.push(block);
      local.routes.push(r);
      activeTower = t.id;
      $("new-tower-dialog").close();
      activateBlock(block.id);
    });
    $("export").addEventListener("click", () => exportData());
    $("export-route").addEventListener("click", () => exportData(true));
    $("import").addEventListener("change", importData);
    document.addEventListener(
      "error",
      (e) => {
        if (e.target instanceof HTMLImageElement) {
          const img = e.target,
            span = document.createElement("span");
          span.className = "empty-portrait initials";
          span.textContent = img.alt;
          span.title = "Портрет не завантажився";
          img.replaceWith(span);
        }
      },
      true,
    );
  }
  function emptyFloor(number) {
    return {
      id: "floor-" + number,
      number,
      heroes: [null, null, null, null, null],
      power: null,
      packName: "",
      notes: "",
      result: "untested",
    };
  }
  async function init() {
    try {
      const base = new URL("../", document.baseURI);
      $("mode-nav").innerHTML = MsfNavigation.render(
        await MsfNavigation.load(base),
        "towers",
        base,
      );
      const responses = await Promise.all(
        [
          "../data/heroes.json",
          "../data/teams.json",
          "../data/towers/towers.json",
        ].map((path) => fetch(path, { cache: "no-cache" })),
      );
      if (responses.some((r) => !r.ok))
        throw Error("Не вдалося отримати дані сайту.");
      const [heroData, teamData, towerData] = await Promise.all(
        responses.map((r) => r.json()),
      );
      catalogue = {
        heroes: heroData.heroes.map((h) => ({
          ...h,
          image: h.image
            ? new URL(h.image, new URL("../", document.baseURI)).href
            : null,
        })),
        presets: teamData.presets,
      };
      seeds = towerData;
      heroes = catalogue.heroes
        .map((h) => ({
          ...h,
          search: norm([h.name, h.uk, ...(h.aliases || [])].join(" ")),
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
      byId = Object.fromEntries(heroes.map((h) => [h.id, h]));
      try {
        const raw = localStorage.getItem(KEY),
          v2 = raw ? null : localStorage.getItem(V2_KEY),
          old = raw || v2 ? null : localStorage.getItem(OLD_KEY);
        if (raw) {
          try {
            local = cleanLocal(JSON.parse(raw));
          } catch (error) {
            recoveryRaw = raw;
            throw error;
          }
        } else if (v2) {
          local = cleanLocal(MsfTower.migrateV2(JSON.parse(v2), seeds));
          save();
          $("storage-message").textContent +=
            " Збережені варіанти перенесено; початкові дані залишено для відновлення.";
        } else if (old) {
          local = migrateOld(JSON.parse(old));
          save();
          notify(
            "Па́ки зі старої версії перенесено в окремі повні маршрути. Початковий запис збережено.",
          );
        }
      } catch (error) {
        notify(
          "Попередні локальні дані не завантажені: " +
            error.message +
            " Початковий запис збережено.",
          true,
        );
      }
      const hash = location.hash
        .slice(1)
        .split("/")
        .map((x) => {
          try {
            return decodeURIComponent(x);
          } catch {
            return "";
          }
        });
      activeTower = towers().some((t) => t.id === hash[0])
        ? hash[0]
        : seeds.towers[0].id;
      const blocks = blocksFor(activeTower);
      activeBlock = blocks.some((b) => b.id === hash[1])
        ? hash[1]
        : local.selectedBlocks[activeTower] || blocks[0].id;
      const available = routesFor(activeTower);
      const rid = blocks.some((b) => b.id === hash[1]) ? hash[2] : hash[1];
      activeRoute = available.some((r) => r.id === rid)
        ? rid
        : local.selectedRoutes[selectionKey()] || available[0]?.id;
      activeFloor = blocks.some((b) => b.id === hash[1]) ? hash[3] : hash[2];

      $("preset").innerHTML =
        '<option value="">Обрати команду…</option>' +
        catalogue.presets
          .map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`)
          .join("");
      for (const id of [
        "tower-select",
        "block-select",
        "new-block",
        "export-route",
        "new-tower",
        "clone-route",
        "export",
        "import",
      ])
        $(id).disabled = false;
      bind();
      render();
    } catch (error) {
      $("floor-content").textContent =
        "Не вдалося завантажити сторінку: " + error.message;
    }
  }
  init();
})();
