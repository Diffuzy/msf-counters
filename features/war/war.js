(async () => {
  const root = document.getElementById("msf-war-prototype");
  const modes = await MsfNavigation.load(document.baseURI);
  const [catalogue, war] = await Promise.all(
    ["data/heroes.json", "data/war/counters.json"].map(async (path) => {
      const response = await fetch(path, { cache: "no-cache" });
      if (!response.ok) throw Error("Не вдалося завантажити каталог.");
      return response.json();
    }),
  );
  const data = {
    heroes: catalogue.heroes.map((h) => ({
      ...h,
      image: h.image ? new URL(h.image, document.baseURI).href : null,
    })),
    defenses: war.defenses,
  };
  const heroById = Object.fromEntries(data.heroes.map((h) => [h.id, h]));
  const esc = (s) =>
    String(s ?? "").replace(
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
  const norm = (s) =>
    String(s)
      .toLowerCase()
      .replace(/ё/g, "е")
      .replace(/ґ/g, "г")
      .replace(/[^\p{L}\p{N}]/gu, "");
  const extras = {
    "Elsa Bloodstone": [
      "Ельза",
      "Елза",
      "Elza",
      "Ельза Блудстоун",
      "Bloodstone",
    ],
    "Old Man Logan": ["OML", "Логан", "старий логан"],
    "Fantastic Four (MCU)": ["F4", "FF4", "Фантастична четвірка", "четвірка"],
    "Mercs For Money": ["MFM", "найманці", "меркс"],
    "Alpha Flight": ["Альфа", "Альфа Флайт"],
    Astral: ["Астрал"],
    Brimstone: ["Брімстоун", "Бримстоун"],
    "Symbiote Six": ["симбіоти", "симбіотична шістка"],
    "Timeless Eternals": ["вічні", "етернали"],
    "Winter Guard": ["зимова гвардія"],
    Undying: ["андайнг", "андaїнг", "нежить"],
  };
  for (const h of data.heroes)
    h.aliases = [
      ...new Set(
        [
          h.name,
          h.uk,
          ...(h.aliases || []),
          ...(extras[h.name] || []),
          h.uk.split(" ")[0],
        ].filter(Boolean),
      ),
    ];
  const familyName = (n) => {
    if (n.startsWith("Kahhori +")) return "Absolute A-Force";
    if (n.startsWith("Gorr +") || n.startsWith("3 New Annihilator"))
      return "Annihilator";
    if (n.startsWith("Symbiote Six")) return "Symbiote Six";
    return n
      .split(" + ")[0]
      .replace(/ \(full\)$/, "")
      .replace(/\+$/, "")
      .replace(/Timeless Eternal$/, "Timeless Eternals");
  };
  const families = [];
  for (const d of data.defenses) {
    d.family = d.family || familyName(d.name);
    let f = families.find((f) => f.name === d.family);
    if (!f) {
      f = {
        name: d.family,
        variants: [],
        aliases: [d.family, ...(extras[d.family] || [])],
      };
      families.push(f);
    }
    f.variants.push(d);
  }
  for (const f of families) {
    f.base = f.variants.find((d) => d.name === f.name) || f.variants[0];
  }
  families.sort((a, b) => a.name.localeCompare(b.name));
  function distance(a, b) {
    const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      let diagonal = prev[0];
      prev[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const old = prev[j];
        prev[j] = Math.min(
          prev[j] + 1,
          prev[j - 1] + 1,
          diagonal + (a[i - 1] === b[j - 1] ? 0 : 1),
        );
        diagonal = old;
      }
    }
    return prev[b.length];
  }
  function score(q, names) {
    q = norm(q);
    if (!q) return 0;
    let best = 999;
    for (const n of names) {
      const s = norm(n);
      if (s === q) best = Math.min(best, 0);
      else if (s.startsWith(q)) best = Math.min(best, 1);
      else if (s.includes(q)) best = Math.min(best, 2);
      else if (q.length >= 3) {
        const toks = n
          .toLowerCase()
          .split(/[\s()-]+/)
          .map(norm)
          .filter(Boolean);
        for (const t of toks) {
          const diff = distance(q, t);
          if (diff <= (q.length < 6 ? 1 : 2)) best = Math.min(best, 4 + diff);
        }
      }
    }
    return best;
  }
  const heroImage = (id, cls = "") => {
    const h = heroById[id];
    return h && !h.image
      ? `<span class="wr-name-portrait" title="${esc(h.name + " [" + h.uk + "]")}">${esc(h.name)}</span>`
      : h
        ? `<img class="${cls}" src="${h.image}" alt="${esc(h.name)}" title="${esc(h.name + " [" + h.uk + "]")}" loading="lazy">`
        : '<span class="wr-unknown" aria-label="Місце не визначено">?</span>';
  };
  const portraits = (ids, names = false) =>
    `<div class="wr-portraits">${ids.map((id) => `<div class="wr-hero">${heroImage(id)}${names ? `<small>${esc(heroById[id]?.name || "Не визначено")}</small>` : ""}</div>`).join("")}</div>`;
  const compactPortraits = (ids) =>
    `<div class="wr-mini-line">${ids
      .filter(Boolean)
      .slice(0, 5)
      .map((id) => heroImage(id))
      .join("")}</div>`;
  const undyingPool = [
    "Hela",
    "Scarlet Witch (Zombie)",
    "Kestrel (Zombie)",
    "Iron Man (Zombie)",
    "Juggernaut (Zombie)",
  ].map((n) => data.heroes.find((h) => h.name === n)?.id);
  function counterModel(c) {
    const undying = /undying/i.test(c.name);
    let pool = c.selection?.heroIds || (undying ? undyingPool : c.heroes);
    let choose = c.selection
      ? c.selection.choose
      : undying
        ? /(?:trio|3\s*undying|undying\s*trio)/i.test(c.name)
          ? 3
          : null
        : null;
    const loose = undying || c.heroes.some((h) => !h);
    return { pool, choose, loose };
  }
  function tactics(c) {
    let t = c.tactic || "";
    t = t.replace(
      /(?:\n)?Точну п’ятірку потрібно звірити з гайдом; доступність не розрахована\./g,
      "",
    );
    if (/Тактика й перші ходи — у гайді|^Склад у гайді$/.test(t)) t = "";
    return t.trim() || "Тактика для цього варіанта ще не внесена.";
  }
  function init(app) {
    const mobile = app.dataset.device === "mobile";
    const alpha = families.find((f) => f.name === "Alpha Flight");
    const state = {
      q: "",
      heroIds: [],
      family: null,
      selected: alpha.base.id,
      expanded: new Set(),
      familyLimit: mobile ? 4 : 6,
      counterLimit: mobile ? 4 : 6,
      openCounter: null,
      exact: false,
      barracks: "all",
      mobilePage: "catalog",
      picks: {},
      dictionary: false,
      dictHero: data.heroes.find((h) => h.name === "Elsa Bloodstone").id,
    };
    app.innerHTML = `<header class="wr-head"><div class="wr-brand"><span class="wr-mark">W</span><div><b>WAR ROOM</b><small>MSF · Контрпаки війни</small></div></div><nav class="wr-mode-nav" aria-label="Режими">${MsfNavigation.render(modes, "war", document.baseURI, "wr-link")}<button class="wr-link cursor-interaction" data-action="dictionary">Словник</button></nav></header><div class="wr-dict-slot"></div><div class="wr-search-area"><h2>Кого атакуємо?</h2><div class="wr-searchbox"><i data-lucide="search" aria-hidden="true"></i><input aria-label="Пошук команди або героя" placeholder="Команда, герой, скорочення…" autocomplete="off" spellcheck="false"><kbd>/</kbd><div class="wr-suggestions" hidden></div></div><div class="wr-chips"></div><div class="wr-search-hint"><span>Можна обрати кількох героїв</span><span class="wr-catalog-count"></span></div></div><div class="wr-layout"><aside class="wr-side" aria-label="Варіанти захисту"></aside><main class="wr-main" aria-label="Контрпаки"></main></div>`;
    const input = app.querySelector("input"),
      suggestions = app.querySelector(".wr-suggestions");
    function matches(d) {
      const f = families.find((f) => f.name === d.family);
      return state.heroIds.every(
        (id) =>
          d.heroes.includes(id) ||
          (d.heroes.some((h) => !h) && f.base.heroes.includes(id)),
      );
    }
    function visibleFamilies() {
      return families.filter(
        (f) =>
          (!state.family || f.name === state.family) &&
          f.variants.some(matches),
      );
    }
    function renderChips() {
      app.querySelector(".wr-chips").innerHTML =
        state.heroIds
          .map(
            (id) =>
              `<button class="wr-chip cursor-interaction" data-action="remove-hero" data-id="${id}">${heroImage(id)}<span>${esc(heroById[id].name)}</span><span aria-hidden="true">×</span></button>`,
          )
          .join("") +
        (state.family
          ? `<button class="wr-chip cursor-interaction" data-action="remove-family">${esc(state.family)} <span aria-hidden="true">×</span></button>`
          : "");
      app.querySelector(".wr-catalog-count").textContent =
        `${visibleFamilies().reduce((n, f) => n + f.variants.filter(matches).length, 0)} захистів`;
    }
    function renderSuggestions() {
      const q = state.q.trim();
      if (!q) {
        suggestions.hidden = true;
        return;
      }
      let items = [
        ...data.heroes
          .filter((h) => !state.heroIds.includes(h.id))
          .map((h) => ({
            type: "hero",
            id: h.id,
            name: h.name,
            uk: h.uk,
            score: score(q, h.aliases),
          })),
        ...families.map((f) => ({
          type: "family",
          id: f.name,
          name: f.name,
          uk: extras[f.name]?.[0] || "Команда",
          score: score(q, f.aliases),
        })),
      ]
        .filter((x) => x.score < 999)
        .sort((a, b) => a.score - b.score || a.name.localeCompare(b.name))
        .slice(0, 6);
      suggestions.hidden = false;
      suggestions.innerHTML = items.length
        ? items
            .map(
              (x) =>
                `<button class="wr-suggestion cursor-interaction" data-action="suggestion" data-type="${x.type}" data-id="${esc(x.id)}">${x.type === "hero" ? heroImage(x.id) : '<span class="wr-mark">5</span>'}<span>${esc(x.name)}<small>${esc(x.uk)}</small></span><span class="wr-type">${x.type === "hero" ? "Герой" : "Команда"}</span></button>`,
            )
            .join("")
        : '<div class="wr-empty">Збігів немає. Спробуй іншу назву.</div>';
    }
    function renderSide() {
      const list = visibleFamilies();
      const selected = data.defenses.find((d) => d.id === state.selected);
      const side = app.querySelector(".wr-side");
      side.classList.toggle(
        "is-hidden",
        mobile && state.mobilePage === "counters",
      );
      side.innerHTML =
        `<div class="wr-section-head"><strong>Захисти</strong><span>${list.length} груп</span></div>` +
        list
          .slice(0, state.familyLimit)
          .map((f) => {
            const variants = f.variants.filter(matches);
            const expanded =
              state.expanded.has(f.name) ||
              !!state.family ||
              state.heroIds.length > 0;
            return `<section class="wr-family ${selected?.family === f.name ? "active" : ""}"><div class="wr-family-top"><button class="wr-family-open cursor-interaction" data-action="select-family" data-name="${esc(f.name)}"><strong>${esc(f.name)}</strong>${compactPortraits(f.base.heroes)}</button>${f.variants.length > 1 ? `<button class="wr-family-toggle cursor-interaction" data-action="toggle-family" data-name="${esc(f.name)}" aria-label="Варіанти ${esc(f.name)}" aria-expanded="${expanded}">${expanded ? "−" : "+"}</button>` : ""}</div><div class="wr-family-foot"><span>${f.variants.length === 1 ? "Базовий склад" : f.variants.length + " варіантів"}</span><span>${variants.reduce((n, d) => n + d.counters.length, 0)} контрпаків</span></div>${expanded ? `<div class="wr-variants">${variants.map((d) => `<button class="wr-variant cursor-interaction" data-action="select-defense" data-id="${d.id}" aria-pressed="${state.selected === d.id}">${esc(d.name === f.name ? "Базовий склад" : d.name.replace(f.name + " + ", "+ "))}${d.heroes.some((h) => !h) ? "<small>Склад потребує уточнення</small>" : ""}</button>`).join("")}</div>` : ""}</section>`;
          })
          .join("") +
        (list.length > state.familyLimit
          ? '<button class="wr-more cursor-interaction" data-action="more-families">Ще команди ↓</button>'
          : "") +
        (!list.length
          ? '<div class="wr-empty">Захистів із цими героями не знайдено.</div>'
          : "");
    }
    function renderMain() {
      const d = data.defenses.find((d) => d.id === state.selected);
      const main = app.querySelector(".wr-main");
      main.classList.toggle(
        "is-hidden",
        mobile && state.mobilePage === "catalog",
      );
      let counters = d.counters
        .map((c, i) => ({ ...c, index: i }))
        .filter((c) => !state.exact || !counterModel(c).loose)
        .filter(
          (c) =>
            state.barracks === "all" ||
            !["Активні", "Знищені"].includes(c.barracks) ||
            c.barracks === state.barracks,
        );
      main.innerHTML = `<button class="wr-back cursor-interaction" data-action="back">← Інший захист</button><section class="wr-selected"><div class="wr-eyebrow">Захист суперника</div><h3>${esc(d.name)}</h3>${portraits(d.heroes, true)}${d.heroes.some((h) => !h) ? '<div class="wr-caution">Показано відомих героїв. Решту місць потрібно уточнити.</div>' : ""}</section><div class="wr-topline"><div class="wr-section-head" style="margin:0"><strong>Контрпаки</strong><span>${counters.length}</span></div><label class="wr-exact"><input type="checkbox" data-action="exact" ${state.exact ? "checked" : ""}>Точні склади</label></div><div class="wr-section-head"><span>Казарми ворога</span><div class="wr-barracks">${[
        ["all", "Будь-які"],
        ["Активні", "Активні"],
        ["Знищені", "Знищені"],
      ]
        .map(
          ([v, l]) =>
            `<button class="cursor-interaction" data-action="barracks" data-value="${v}" aria-pressed="${state.barracks === v}">${l}</button>`,
        )
        .join("")}</div></div><div class="wr-card-grid">${counters
        .slice(0, state.counterLimit)
        .map((c) => {
          const model = counterModel(c),
            open = state.openCounter === c.index,
            power = c.power.replace(/\n/g, " "),
            rating =
              power.trim() === "Тест"
                ? "Тест · сила не перевірена"
                : power.includes("▲")
                  ? power.match(/\+\d+%/)?.[0] ||
                    { "▲": "+5%", "▲▲": "+10%", "▲▲▲": "+20%" }[power.trim()] ||
                    power
                  : power.includes("▼")
                    ? power
                    : "Рівна сила";
          const picks = state.picks[d.id + ":" + c.index] || [];
          return `<article class="wr-counter ${open ? "is-open" : ""}"><button class="wr-counter-toggle cursor-interaction" data-action="open-counter" data-index="${c.index}" aria-expanded="${open}"><div class="wr-counter-heading"><strong>${esc(c.name)}</strong><span class="wr-rating ${power.includes("▼") ? "down" : ""}">${esc(rating)}</span></div>${portraits(model.pool)}<div class="wr-counter-bottom"><span>${model.choose ? "Обери " + model.choose + " з 5" : model.loose ? "Вибір складу" : "П’ять героїв"}</span><span class="wr-detail-label">${open ? "Згорнути ↑" : "Тактика й умови ↓"}</span></div></button>${open ? `<div class="wr-counter-detail">${model.loose ? `<h4>Склад</h4><p>${model.choose ? "Обери " + model.choose + " героїв із команди Undying." : "Точний варіант у джерелі не визначений. " + (/undying/i.test(c.name) ? "Показано всіх п’ятьох Undying як набір для вибору." : "Невідомі місця позначені знаком питання.")}</p>${model.choose ? `<div class="wr-hero-picks">${model.pool.map((id) => `<button class="wr-pick cursor-interaction" data-action="pick-hero" data-index="${c.index}" data-id="${id}" aria-label="Обрати ${esc(heroById[id]?.name)}" aria-pressed="${picks.includes(id)}">${heroImage(id)}</button>`).join("")}</div><p class="wr-caution">Обрано ${picks.length} з ${model.choose}. Решта місць — за конкретним варіантом.</p>` : ""}` : ""}<h4>Казарми</h4><p>${esc(c.barracks === "Не уточнено" ? "Окремої умови щодо казарм не вказано." : c.barracks)}</p><h4>Тактика</h4><p>${esc(tactics(c))}</p><h4>Орієнтир сили</h4><p>${power.trim() === "Тест" ? "Для цього контрпаку сила ще не перевірена." : (power.includes("▲") ? "Можлива атака на сильніший захист (" + esc(rating) + ")." : power.includes("▼") ? "Варіант для атаки на слабший захист." : "Орієнтир — приблизно рівна сила.") + " Це не гарантія перемоги."}</p></div>` : ""}</article>`;
        })
        .join(
          "",
        )}</div>${counters.length > state.counterLimit ? `<button class="wr-more wr-counter-more cursor-interaction" data-action="more-counters">Показати ще ${counters.length - state.counterLimit} ↓</button>` : ""}${!counters.length ? '<div class="wr-empty">За цими умовами контрпаків немає.</div>' : ""}`;
    }
    function renderDictionary() {
      const slot = app.querySelector(".wr-dict-slot");
      if (!state.dictionary) {
        slot.innerHTML = "";
        return;
      }
      const h = heroById[state.dictHero];
      slot.innerHTML = `<section class="wr-dictionary"><h3>Словник назв</h3><select aria-label="Герой у словнику" data-action="dict-select">${data.heroes.map((x) => `<option value="${x.id}" ${x.id === h.id ? "selected" : ""}>${esc(x.name)} · ${esc(x.uk)}</option>`).join("")}</select><div class="wr-aliases">${h.aliases.map((a) => `<span class="wr-alias">${esc(a)}</span>`).join("")}</div><form class="wr-alias-form"><input aria-label="Нова альтернативна назва" placeholder="Додати скорочення або прізвисько"><button type="submit" class="cursor-interaction">Додати</button></form></section>`;
      slot.querySelector("select").addEventListener("change", (e) => {
        state.dictHero = e.target.value;
        renderDictionary();
      });
      slot.querySelector("form").addEventListener("submit", (e) => {
        e.preventDefault();
        const value = slot.querySelector("input").value.trim();
        if (value && !h.aliases.includes(value)) h.aliases.push(value);
        renderDictionary();
      });
    }
    function render() {
      renderChips();
      renderSide();
      renderMain();
      renderDictionary();
      if (typeof lucide !== "undefined")
        lucide.createIcons({ attrs: { width: 18, height: 18 } });
    }
    input.addEventListener("input", () => {
      state.q = input.value;
      renderSuggestions();
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        suggestions.hidden = true;
        input.blur();
      }
      if (e.key === "Enter") {
        e.preventDefault();
        suggestions.querySelector("button")?.click();
      }
    });
    app.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-action]");
      if (!b) return;
      const a = b.dataset.action;
      if (a === "suggestion") {
        if (b.dataset.type === "hero") state.heroIds.push(b.dataset.id);
        else state.family = b.dataset.id;
        state.q = "";
        input.value = "";
        suggestions.hidden = true;
        state.familyLimit = mobile ? 4 : 6;
        state.mobilePage = "catalog";
        render();
        return;
      }
      if (a === "remove-hero")
        state.heroIds = state.heroIds.filter((id) => id !== b.dataset.id);
      if (a === "remove-family") state.family = null;
      if (a === "select-family") {
        const f = families.find((f) => f.name === b.dataset.name);
        state.selected = (f.variants.find(matches) || f.base).id;
        state.expanded.add(f.name);
        state.counterLimit = mobile ? 4 : 6;
        state.openCounter = null;
        state.mobilePage = "counters";
      }
      if (a === "toggle-family") {
        state.expanded.has(b.dataset.name)
          ? state.expanded.delete(b.dataset.name)
          : state.expanded.add(b.dataset.name);
      }
      if (a === "select-defense") {
        state.selected = b.dataset.id;
        state.counterLimit = mobile ? 4 : 6;
        state.openCounter = null;
        state.mobilePage = "counters";
      }
      if (a === "more-families") state.familyLimit += 8;
      if (a === "more-counters") state.counterLimit = 999;
      if (a === "back") state.mobilePage = "catalog";
      if (a === "open-counter")
        state.openCounter =
          state.openCounter === Number(b.dataset.index)
            ? null
            : Number(b.dataset.index);
      if (a === "barracks") state.barracks = b.dataset.value;
      if (a === "dictionary") state.dictionary = !state.dictionary;
      if (a === "pick-hero") {
        const d = data.defenses.find((d) => d.id === state.selected),
          c = d.counters[Number(b.dataset.index)],
          key = d.id + ":" + b.dataset.index,
          limit = counterModel(c).choose,
          arr = state.picks[key] || [];
        state.picks[key] = arr.includes(b.dataset.id)
          ? arr.filter((id) => id !== b.dataset.id)
          : arr.length < limit
            ? [...arr, b.dataset.id]
            : arr;
      }
      render();
    });
    app.addEventListener("change", (e) => {
      if (e.target.dataset.action === "exact") {
        state.exact = e.target.checked;
        renderMain();
      }
    });
    app.addEventListener("focusout", (e) => {
      if (
        !app.querySelector(".wr-searchbox").contains(e.relatedTarget) &&
        !e.target.closest(".wr-suggestions")
      )
        suggestions.hidden = true;
    });
    render();
    app.__wrState = state;
  }
  const apps = [...root.querySelectorAll(".wr-app")];
  const active = apps[0];
  active.dataset.device = "desktop";
  init(active);
  root.querySelector("section[hidden]").remove();
})().catch((error) => {
  const root = document.getElementById("msf-war-prototype");
  root.textContent = error.message;
});
