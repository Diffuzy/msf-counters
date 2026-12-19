"use strict";
(function (root) {
  root.MsfNavigation = {
    async load(base) {
      const response = await fetch(new URL("data/modes.json", base), {
        cache: "no-cache",
      });
      if (!response.ok) throw Error("Не вдалося завантажити режими.");
      return (await response.json()).modes;
    },
    render(modes, current, base, className = "") {
      return modes
        .map((mode) => {
          const a = document.createElement("a");
          a.href = new URL(mode.href, base).href;
          a.textContent = mode.name;
          a.className = className;
          if (mode.id === current) a.setAttribute("aria-current", "page");
          return a.outerHTML;
        })
        .join("");
    },
  };
})(globalThis);
