/* Liquid Glass refraction: the backdrop bends near the rim of a floating
   surface. Each surface gets an SVG displacement filter drawn at its own size.
   Only the "apple" theme uses it; elsewhere the inline filter is removed. */
const surfaces =
  ".shell > aside, main > header, .context-menu, dialog, .toast, .undo-toast";
const rim = 18;
const ns = "http://www.w3.org/2000/svg";

/** Red and green encode the x and y shift; grey (128) leaves a pixel alone. */
function map(w: number, h: number, radius: number) {
  const svg =
    `<svg xmlns="${ns}" width="${w}" height="${h}">` +
    `<linearGradient id="x"><stop stop-color="#f00"/><stop offset="1" stop-color="#000"/></linearGradient>` +
    `<linearGradient id="y" x2="0" y2="1"><stop stop-color="#0f0"/><stop offset="1" stop-color="#000"/></linearGradient>` +
    `<rect width="${w}" height="${h}" fill="#000"/>` +
    `<rect width="${w}" height="${h}" fill="url(#x)"/>` +
    `<rect width="${w}" height="${h}" fill="url(#y)" style="mix-blend-mode:screen"/>` +
    `<rect x="${rim}" y="${rim}" width="${Math.max(0, w - rim * 2)}" height="${Math.max(0, h - rim * 2)}" rx="${radius}" fill="#808000" style="filter:blur(${rim / 2}px)"/>` +
    `</svg>`;
  return "data:image/svg+xml," + encodeURIComponent(svg);
}

export function startLens() {
  const reduced = matchMedia("(prefers-reduced-transparency: reduce)");
  const defs = document.body.appendChild(document.createElementNS(ns, "svg"));
  defs.setAttribute("aria-hidden", "true");
  defs.style.cssText = "position:absolute;width:0;height:0";
  const filters = new Map<HTMLElement, SVGFilterElement>();
  let next = 0;

  const draw = (el: HTMLElement) => {
    const filter = filters.get(el)!;
    const w = el.offsetWidth,
      h = el.offsetHeight;
    const on =
      document.documentElement.dataset.style === "apple" && !reduced.matches;
    if (!on || !w || !h) {
      el.style.backdropFilter = "";
      return;
    }
    const image = document.createElementNS(ns, "feImage");
    image.setAttribute(
      "href",
      map(w, h, parseFloat(getComputedStyle(el).borderRadius) || 0),
    );
    image.setAttribute("width", String(w));
    image.setAttribute("height", String(h));
    image.setAttribute("result", "map");
    const shift = document.createElementNS(ns, "feDisplacementMap");
    shift.setAttribute("in", "SourceGraphic");
    shift.setAttribute("in2", "map");
    shift.setAttribute("scale", "40");
    shift.setAttribute("xChannelSelector", "R");
    shift.setAttribute("yChannelSelector", "G");
    filter.replaceChildren(image, shift);
    el.style.backdropFilter = `url(#${filter.id}) blur(10px) saturate(1.8)`;
  };

  const sizes = new ResizeObserver((entries) =>
    entries.forEach((e) => draw(e.target as HTMLElement)),
  );
  const scan = () => {
    for (const [el, filter] of filters)
      if (!el.isConnected) {
        sizes.unobserve(el);
        filter.remove();
        filters.delete(el);
      }
    document.querySelectorAll<HTMLElement>(surfaces).forEach((el) => {
      if (filters.has(el)) return;
      const filter = defs.appendChild(document.createElementNS(ns, "filter"));
      filter.id = "lens-" + next++;
      filter.setAttribute("color-interpolation-filters", "sRGB");
      filters.set(el, filter);
      sizes.observe(el);
    });
  };
  const redraw = () => filters.forEach((_, el) => draw(el));
  new MutationObserver(scan).observe(document.getElementById("root")!, {
    childList: true,
    subtree: true,
  });
  new MutationObserver(redraw).observe(document.documentElement, {
    attributeFilter: ["data-style"],
  });
  reduced.addEventListener("change", redraw);
  scan();
}
