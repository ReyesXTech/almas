/* ==========================================================================
   Alma's — Interacciones
   --------------------------------------------------------------------------
   CONFIGURACIÓN: cambia aquí tus datos reales. Se actualizan todos los
   enlaces de WhatsApp e Instagram de la página automáticamente.
   ========================================================================== */

const CONFIG = {
  // Número de WhatsApp en formato internacional, sin + ni espacios.
  // Cuba: 53 + número. Ejemplo: 5356386070
  whatsapp: "5356386070",
  phoneDisplay: "+53 5638 6070",
  instagram: "ranalauraoliva",
  defaultMessage: "Hola, vengo desde la web de Alma's. Me gustaría hacer un pedido.",
};

// Backend FastAPI. Vacío = mismo dominio (el backend sirve esta misma web).
// Si alojas el frontend en GitHub Pages y la API en otro servidor, define
// window.ALMAS_API_BASE = "https://tu-api..." antes de cargar script.js.
const API_BASE = String(window.ALMAS_API_BASE || "").replace(/\/$/, "");
// Las fotos subidas viven en el backend; si el frontend está en otro dominio
// (GitHub Pages), se resuelven contra la URL de la API.
const MEDIA_BASE = String(window.ALMAS_MEDIA_BASE || API_BASE || "").replace(/\/$/, "");
function resolveMedia(src) {
  if (typeof src !== "string" || !src) return src;
  if (MEDIA_BASE && src.startsWith("assets/uploads/")) return `${MEDIA_BASE}/${src}`;
  return src;
}

const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ESCAPES[char]);

/* ---------- Enlaces de contacto ---------- */
function waLink(text = CONFIG.defaultMessage) {
  return `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(text)}`;
}

function setupContactLinks() {
  $$("[data-wa-link]").forEach((link) => {
    link.href = waLink();
  });
  $$("[data-ig-link]").forEach((link) => {
    link.href = `https://www.instagram.com/${CONFIG.instagram}/`;
  });
  $$("[data-phone-text]").forEach((el) => {
    el.textContent = CONFIG.phoneDisplay;
  });
  $$("[data-ig-text]").forEach((el) => {
    el.textContent = `@${CONFIG.instagram}`;
  });
}

function applyConfig(values) {
  if (!values || typeof values !== "object") return;
  ["whatsapp", "phoneDisplay", "instagram", "defaultMessage"].forEach((key) => {
    if (typeof values[key] === "string" && values[key].trim()) {
      CONFIG[key] = values[key].trim();
    }
  });
  setupContactLinks();
}

// Configuración editable desde el panel: primero la API, luego la copia pública.
async function loadConfig() {
  const sources = [`${API_BASE}/api/config`, "config.public.json"];
  for (const url of sources) {
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) continue;
      const data = await response.json();
      if (data && typeof data === "object" && data.whatsapp) {
        applyConfig(data);
        return;
      }
    } catch (error) {
      // Sin backend disponible: se mantienen los valores por defecto.
    }
  }
}

/* ---------- Año del footer ---------- */
function setupYear() {
  const year = $("#year");
  if (year) year.textContent = new Date().getFullYear();
}

/* ---------- Header con sombra al hacer scroll ---------- */
function setupHeader() {
  const header = $("#site-header");
  if (!header) return;

  const update = () => header.classList.toggle("is-scrolled", window.scrollY > 8);
  update();
  window.addEventListener("scroll", update, { passive: true });
}

/* ---------- Menú móvil ---------- */
function setupNav() {
  const toggle = $(".nav-toggle");
  const links = $("#nav-links");
  if (!toggle || !links) return;

  const label = $(".sr-only", toggle);

  const close = () => {
    toggle.setAttribute("aria-expanded", "false");
    links.classList.remove("is-open");
    document.body.classList.remove("nav-open");
    if (label) label.textContent = "Abrir menú";
  };

  toggle.addEventListener("click", () => {
    const open = toggle.getAttribute("aria-expanded") === "true";
    toggle.setAttribute("aria-expanded", String(!open));
    links.classList.toggle("is-open", !open);
    document.body.classList.toggle("nav-open", !open);
    if (label) label.textContent = open ? "Abrir menú" : "Cerrar menú";
  });

  $$("a", links).forEach((link) => link.addEventListener("click", close));

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 780) close();
  });
}

/* ---------- Aparición al hacer scroll ---------- */
let revealObserver = null;

function observeReveals(scope = document) {
  const items = $$(".reveal", scope).filter(
    (item) => !item.classList.contains("is-visible") && !item.dataset.revealBound
  );
  if (!revealObserver) {
    items.forEach((item) => item.classList.add("is-visible"));
    return;
  }
  items.forEach((item) => {
    item.dataset.revealBound = "1";
    revealObserver.observe(item);
  });
}

function setupReveal() {
  if ("IntersectionObserver" in window) {
    revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          revealObserver.unobserve(entry.target);
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
    );
  }
  observeReveals();
}

// Las tarjetas del catálogo se crean después: hay que observarlas también.
function refreshReveal(scope) {
  observeReveals(scope);
}

/* ---------- Bienvenida: el sol y "Alma's" se tejen sobre el cielo ---------- */
function setupKnitReveal() {
  const frame = $("[data-knit-reveal]");
  if (!frame) return;

  const image = $(".knit-image", frame);
  if (!image) return;

  const finished = () => frame.classList.add("is-revealed");

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    finished();
    return;
  }

  const canvas = document.createElement("canvas");
  canvas.className = "knit-canvas";
  canvas.setAttribute("aria-hidden", "true");

  const ctx = canvas.getContext("2d");
  const mask = document.createElement("canvas");
  const maskCtx = mask.getContext("2d");
  // Copia ya recortada del cartel: evita reescalar la imagen completa en cada frame.
  const base = document.createElement("canvas");
  const baseCtx = base.getContext("2d");
  if (!ctx || !maskCtx || !baseCtx) {
    finished();
    return;
  }
  frame.appendChild(canvas);

  // Banda del cartel donde vive el sol y la palabra "Alma's".
  const BAND_TOP = 0.05;
  const BAND_BOTTOM = 0.585;
  const DURATION = 2600;
  const ROW_SPAN = 0.82; // porción del tiempo dedicada a recorrer las hileras

  let shape = null; // silueta del logo leída de logo-shape.png
  let width = 0;
  let height = 0;
  let cellW = 0;
  let cellH = 0;
  let top = 0;
  let crop = { sx: 0, sy: 0, sw: 1, sh: 1 };
  let stitches = [];
  let rowExtent = [];
  let progress = 0;
  let running = false;
  let animationRun = 0;
  let ready = false;
  let pendingStart = false;

  const easeOutBack = (t) => {
    const c = 1.70158;
    return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
  };

  const loadShape = () =>
    new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const off = document.createElement("canvas");
          off.width = img.naturalWidth;
          off.height = img.naturalHeight;
          const offCtx = off.getContext("2d");
          offCtx.drawImage(img, 0, 0);
          const data = offCtx.getImageData(0, 0, off.width, off.height).data;
          shape = { data, w: off.width, h: off.height };
        } catch (error) {
          shape = null;
        }
        resolve();
      };
      img.onerror = () => resolve();
      img.src = "assets/logo-shape.png";
    });

  const shapeAt = (u, v) => {
    if (!shape) return true;
    const px = Math.round(u * shape.w);
    const py = Math.round(v * shape.h);
    if (px < 0 || py < 0 || px >= shape.w || py >= shape.h) return false;
    return shape.data[(py * shape.w + px) * 4 + 3] > 40;
  };

  const layout = () => {
    const rect = frame.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;

    // En móvil basta 1.5x durante la animación (el cartel final es una imagen
    // nítida a tamaño completo): menos píxeles que pintar en cada frame.
    const compact = window.matchMedia("(max-width: 780px)").matches;
    const dpr = Math.min(window.devicePixelRatio || 1, compact ? 1.5 : 2);
    width = rect.width;
    height = rect.height;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    mask.width = canvas.width;
    mask.height = canvas.height;
    maskCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Recorte equivalente a object-fit: cover.
    const iw = image.naturalWidth || 895;
    const ih = image.naturalHeight || 1080;
    const ratio = iw / ih;
    const boxRatio = width / height;
    crop = { sx: 0, sy: 0, sw: iw, sh: ih };
    if (ratio > boxRatio) {
      crop.sw = ih * boxRatio;
      crop.sx = (iw - crop.sw) / 2;
    } else {
      crop.sh = iw / boxRatio;
      crop.sy = (ih - crop.sh) / 2;
    }

    // Copia base del cartel ajustada al encuadre, una sola vez por layout.
    base.width = canvas.width;
    base.height = canvas.height;
    baseCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    baseCtx.clearRect(0, 0, width, height);
    baseCtx.drawImage(image, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, width, height);

    const toPoster = (x, y) => [
      (crop.sx + (x / width) * crop.sw) / iw,
      (crop.sy + (y / height) * crop.sh) / ih,
    ];
    const touchesLogo = (x, y) => {
      const offsets = [
        [0, 0],
        [-0.36, -0.32],
        [0.36, -0.32],
        [-0.36, 0.32],
        [0.36, 0.32],
      ];
      return offsets.some(([ox, oy]) => {
        const [u, v] = toPoster(x + ox * cellW, y + oy * cellH);
        return shapeAt(u, v);
      });
    };

    const cols = Math.max(10, Math.round(width / 17));
    cellW = width / cols;
    top = BAND_TOP * height;
    const bottom = BAND_BOTTOM * height;
    const rows = Math.max(6, Math.round((bottom - top) / (cellW * 1.05)));
    cellH = (bottom - top) / rows;

    stitches = [];
    rowExtent = [];
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const x = (col + 0.5) * cellW;
        const y = top + (row + 0.5) * cellH;
        if (!touchesLogo(x, y)) continue;

        // Las hileras avanzan en zigzag, como en dos agujas.
        const along = (row % 2 === 0 ? col : cols - 1 - col) / cols;
        const delay = (row / rows) * ROW_SPAN + along * 0.14 + Math.random() * 0.03;
        stitches.push({ col, row, delay });

        const extent = rowExtent[row] || (rowExtent[row] = { min: Infinity, max: -Infinity });
        extent.min = Math.min(extent.min, x - cellW / 2);
        extent.max = Math.max(extent.max, x + cellW / 2);
      }
    }
    return true;
  };

  const paint = (p) => {
    if (!width || !height) return;

    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(base, 0, 0, width, height);

    if (p >= 1) return;

    maskCtx.clearRect(0, 0, width, height);
    maskCtx.lineCap = "round";
    maskCtx.lineJoin = "round";
    maskCtx.lineWidth = cellW * 0.82;
    maskCtx.strokeStyle = "#fff";

    stitches.forEach((stitch) => {
      const local = (p - stitch.delay) / 0.055;
      if (local <= 0) return;
      const scale = local >= 1 ? 1 : Math.max(0.08, easeOutBack(local));
      const x = (stitch.col + 0.5) * cellW;
      const y = top + (stitch.row + 0.5) * cellH;

      maskCtx.save();
      maskCtx.translate(x, y);
      maskCtx.scale(scale, scale);
      maskCtx.beginPath();
      maskCtx.moveTo(-cellW * 0.32, -cellH * 0.3);
      maskCtx.lineTo(0, cellH * 0.32);
      maskCtx.lineTo(cellW * 0.32, -cellH * 0.3);
      maskCtx.stroke();
      maskCtx.restore();
    });

    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(mask, 0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";

    // Hebra dorada que marca la hilera en curso.
    const rows = rowExtent.length;
    const current = Math.min(rows - 1, Math.floor((p / ROW_SPAN) * rows));
    const extent = rowExtent[current];
    if (extent && p < 0.92) {
      const y = top + (current + 0.5) * cellH;
      const from = Math.max(0, extent.min - cellW);
      const to = Math.min(width, extent.max + cellW);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = "rgba(248, 205, 138, 0.5)";
      ctx.shadowColor = "rgba(244, 190, 110, 0.75)";
      ctx.shadowBlur = width <= 560 ? 6 : 12;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let x = from; x <= to; x += 8) {
        const wave = Math.sin(x * 0.05 + p * 12) * 2.4;
        if (x === from) ctx.moveTo(x, y + wave);
        else ctx.lineTo(x, y + wave);
      }
      ctx.stroke();
      ctx.restore();
    }
  };

  const animate = () => {
    if (!ready) {
      pendingStart = true;
      return;
    }
    if (!layout()) {
      finished();
      return;
    }

    running = true;
    const currentRun = ++animationRun;
    progress = 0;
    // Reinicio sin transición: el logo desaparece y vuelve a tejerse.
    frame.classList.add("is-resetting");
    frame.classList.remove("is-revealed");
    paint(0);
    requestAnimationFrame(() => requestAnimationFrame(() => frame.classList.remove("is-resetting")));

    const begin = performance.now();
    const tick = (now) => {
      if (!running || currentRun !== animationRun) return;
      const t = Math.min(1, (now - begin) / DURATION);
      progress = t;
      paint(t);
      if (t < 1) requestAnimationFrame(tick);
      else {
        running = false;
        finished();
      }
    };
    requestAnimationFrame(tick);
  };

  window.addEventListener("resize", () => {
    if (!ready || running || frame.classList.contains("is-revealed")) return;
    if (!layout()) return;
    paint(progress);
  });

  Promise.all([
    typeof image.decode === "function" ? image.decode().catch(() => {}) : Promise.resolve(),
    loadShape(),
  ]).then(() => {
    ready = true;
    if (pendingStart) {
      pendingStart = false;
      animate();
    }
  });

  if (!("IntersectionObserver" in window)) {
    animate();
    return;
  }

  // Se re-teje cada vez que el cartel vuelve a entrar en pantalla.
  let outTimer = 0;
  let armed = true;
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          if (outTimer) {
            clearTimeout(outTimer);
            outTimer = 0;
          }
          if (armed) {
            armed = false;
            animate();
          }
          return;
        }
        if (outTimer) return;
        outTimer = setTimeout(() => {
          outTimer = 0;
          armed = true;
          running = false;
          animationRun += 1;
          progress = 0;
          // No hace falta repintar el cartel fuera de pantalla: al marcar
          // is-revealed se muestra la imagen final y el canvas se desvanece.
          finished();
        }, 400);
      });
    },
    { threshold: 0, rootMargin: "-15% 0px -15% 0px" }
  );
  observer.observe(frame);

  // Pasar el ratón por el cartel vuelve a disparar la animación (no en táctil).
  frame.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "touch") return;
    if (!ready) {
      pendingStart = true;
      return;
    }
    if (outTimer) {
      clearTimeout(outTimer);
      outTimer = 0;
    }
    armed = false;
    animate();
  });
}

/* ---------- Navegación activa ---------- */
function setupActiveNav() {
  const sections = ["coleccion", "preguntas", "contacto"]
    .map((id) => document.getElementById(id))
    .filter(Boolean);
  const navLinks = $$(".nav-links a");
  if (!sections.length || !navLinks.length || !("IntersectionObserver" in window)) return;

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        navLinks.forEach((link) => {
          link.classList.toggle("is-active", link.getAttribute("href") === `#${entry.target.id}`);
        });
      });
    },
    { rootMargin: "-45% 0px -50% 0px" }
  );

  sections.forEach((section) => observer.observe(section));
}

/* ---------- Catálogo, carruseles y pedidos ---------- */
const PHOTO_PLACEHOLDER = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000">
    <rect width="800" height="1000" fill="#f4e4cf"/>
    <g fill="none" stroke="#bf4630" stroke-width="10" stroke-linecap="round">
      <circle cx="400" cy="430" r="62" stroke-width="14"/>
      <circle cx="400" cy="430" r="26" stroke-width="8"/>
      <path d="M400 304v-48M400 604v-48M274 430h-48M574 430h-48M311 341l-34-34M523 553l-34-34M489 341l34-34M277 553l34-34"/>
    </g>
    <text x="400" y="690" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="44" fill="#2a1d1a">Foto próximamente</text>
    <text x="400" y="748" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="24" letter-spacing="4" fill="#6f574c">ALMA'S</text>
  </svg>`
)}`;

function formatPrice(product) {
  const value = Number(product.price);
  if (!Number.isFinite(value)) return "A consultar";
  const amount = Number.isInteger(value) ? String(value) : value.toFixed(2);
  return `$${amount} ${product.currency || "USD"}`;
}

function buildCarousel(product) {
  const name = product.name || "Pieza";
  const images = (Array.isArray(product.images) ? product.images : []).filter(
    (src) => typeof src === "string" && src.trim()
  );
  const alts = Array.isArray(product.imageAlts) ? product.imageAlts : [];
  const slides = images.length ? images : [""];
  const multiple = slides.length > 1;

  const slideMarkup = slides
    .map((src, index) => {
      const customAlt = typeof alts[index] === "string" ? alts[index].trim() : "";
      const alt = customAlt || (slides.length > 1 ? `${name} — foto ${index + 1} de ${slides.length}` : name);
      const source = src ? resolveMedia(src) : PHOTO_PLACEHOLDER;
      const active = index === 0;
      const zoomLabel = multiple
        ? `Ampliar foto ${index + 1} de ${slides.length} de ${name}`
        : `Ampliar foto de ${name}`;
      return `
          <div class="product-carousel__slide"${active ? "" : ' aria-hidden="true"'}>
            <button class="product-carousel__zoom" type="button" data-slide-index="${index}" tabindex="${active ? "0" : "-1"}" aria-label="${esc(zoomLabel)}">
              <img src="${esc(source)}" alt="${esc(alt)}" loading="lazy" decoding="async" width="800" height="1000"${src ? ' data-fallback="1"' : ""}>
            </button>
          </div>`;
    })
    .join("");

  const dots = multiple
    ? `
          <div class="product-carousel__dots">
            ${slides
              .map(
                (_, index) =>
                  `<button class="product-carousel__dot${index === 0 ? " is-active" : ""}" type="button" aria-label="Ver foto ${index + 1} de ${slides.length}"${index === 0 ? ' aria-current="true"' : ""}></button>`
              )
              .join("")}
          </div>`
    : "";

  const controls = multiple
    ? `
          <button class="product-carousel__btn product-carousel__btn--prev" type="button" aria-label="Foto anterior de ${esc(name)}">‹</button>
          <button class="product-carousel__btn product-carousel__btn--next" type="button" aria-label="Foto siguiente de ${esc(name)}">›</button>${dots}`
    : "";

  return `
        <div class="product-carousel" data-total="${slides.length}" data-index="0" role="group" aria-label="Fotos de ${esc(name)}">
          <div class="product-carousel__track">${slideMarkup}
          </div>${controls}
        </div>`;
}

function buildProductCard(product) {
  const name = product.name || "Pieza";
  const price = formatPrice(product);
  const badge = product.badge ? `<span class="product-tag">${esc(product.badge)}</span>` : "";
  const description = product.description ? `<p>${esc(product.description)}</p>` : "";
  return `
      <article class="product-card reveal" data-category="${esc(product.category || "")}" data-product-id="${esc(product.id || "")}">
        <div class="product-media">
          ${buildCarousel(product)}
          ${badge}
        </div>
        <div class="product-body">
          <div class="product-head">
            <h3>${esc(name)}</h3>
            <span class="price">${esc(price)}</span>
          </div>
          ${description}
          <button class="product-order" type="button" data-product="${esc(name)}" data-price="${esc(price)}">Pedir esta pieza <span aria-hidden="true">↗</span></button>
        </div>
      </article>`;
}

function fillProductSelect(products) {
  const select = $("#product");
  if (!select || !products.length) return;
  const current = select.value;
  const names = products.map((product) => product.name).filter(Boolean);
  if (!names.length) return;
  select.innerHTML =
    names.map((name) => `<option>${esc(name)}</option>`).join("") + "<option>Algo personalizado</option>";
  if (current && Array.from(select.options).some((option) => option.value === current)) {
    select.value = current;
  }
}

const YARN_DIVIDER_MARKUP = `
  <div class="yarn-divider yarn-divider--inner" aria-hidden="true">
    <span class="yarn-thread"></span>
    <svg class="yarn-sun" viewBox="0 0 48 48" fill="none">
      <circle cx="24" cy="24" r="7.5" stroke="currentColor" stroke-width="2"/>
      <path d="M24 21.4a3.6 3.6 0 0 1 0 7.2" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
      <path d="M24 12.5v-3M24 38.5v-3M12.5 24h-3M38.5 24h-3M16.6 16.6l-2.1-2.1M33.5 33.5l-2.1-2.1M31.4 16.6l2.1-2.1M14.5 33.5l2.1-2.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    </svg>
    <span class="yarn-thread"></span>
  </div>`;

function renderCatalog(data) {
  const container = $("#collection-categories");
  if (!container) return;
  const categories = Array.isArray(data && data.categories) ? data.categories : [];
  const allProducts = [];

  const blocks = categories.map((category, categoryIndex) => {
    const products = Array.isArray(category.products) ? category.products : [];
    products.forEach((product) => allProducts.push(product));
    const cards = products.map((product) => buildProductCard(product)).join("");
    const categoryId = String(category.id || `categoria-${categoryIndex + 1}`).replace(/[^a-z0-9-]/gi, "-");
    const headingId = `categoria-${categoryId}-titulo`;
    return `
      <section class="category-block reveal" data-category="${esc(category.id || "")}" aria-labelledby="${esc(headingId)}">
        <div class="category-head">
          <h3 class="category-title" id="${esc(headingId)}">${esc(category.name || category.id || "Colección")}</h3>
        </div>
        <div class="product-grid">${
          cards || `<p class="category-empty">Pronto añadiremos piezas a esta sección.</p>`
        }</div>
      </section>`;
  });

  container.innerHTML = blocks.join(YARN_DIVIDER_MARKUP);
  container.querySelectorAll(".product-card").forEach(bindCarousel);
  fillProductSelect(allProducts);
  refreshReveal(container);
}

/* ---------- Visor de fotos ampliadas (lightbox) ---------- */
const LIGHTBOX_FADE_MS = 220;
const lightbox = {
  root: null,
  img: null,
  caption: null,
  captionText: null,
  counter: null,
  prev: null,
  next: null,
  close: null,
  items: [],
  index: 0,
  onIndexChange: null,
  returnFocus: null,
  closeTimer: null,
};

function isLightboxOpen() {
  return Boolean(lightbox.root && !lightbox.root.hidden);
}

function setupLightbox() {
  if (lightbox.root) return;
  const root = document.createElement("div");
  root.className = "lightbox";
  root.id = "photo-lightbox";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", "Visor de fotos de productos");
  root.hidden = true;
  root.innerHTML = `
    <button class="lightbox__close" type="button" aria-label="Cerrar visor">×</button>
    <button class="lightbox__nav lightbox__nav--prev" type="button" aria-label="Foto anterior">‹</button>
    <figure class="lightbox__figure">
      <img class="lightbox__img" alt="" decoding="async">
      <figcaption class="lightbox__caption">
        <span class="lightbox__caption-text"></span>
        <span class="lightbox__counter"></span>
      </figcaption>
    </figure>
    <button class="lightbox__nav lightbox__nav--next" type="button" aria-label="Foto siguiente">›</button>`;
  document.body.appendChild(root);

  lightbox.root = root;
  lightbox.img = $(".lightbox__img", root);
  lightbox.caption = $(".lightbox__caption", root);
  lightbox.captionText = $(".lightbox__caption-text", root);
  lightbox.counter = $(".lightbox__counter", root);
  lightbox.prev = $(".lightbox__nav--prev", root);
  lightbox.next = $(".lightbox__nav--next", root);
  lightbox.close = $(".lightbox__close", root);

  lightbox.close.addEventListener("click", closeLightbox);
  lightbox.prev.addEventListener("click", () => navigateLightbox(-1));
  lightbox.next.addEventListener("click", () => navigateLightbox(1));
  root.addEventListener("click", (event) => {
    if (event.target === root) closeLightbox();
  });

  let startX = 0;
  let startY = 0;
  root.addEventListener(
    "touchstart",
    (event) => {
      if (!event.touches.length) return;
      startX = event.touches[0].clientX;
      startY = event.touches[0].clientY;
    },
    { passive: true }
  );
  root.addEventListener(
    "touchend",
    (event) => {
      if (lightbox.items.length <= 1 || !event.changedTouches.length) return;
      const dx = event.changedTouches[0].clientX - startX;
      const dy = event.changedTouches[0].clientY - startY;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
        navigateLightbox(dx < 0 ? 1 : -1);
      }
    },
    { passive: true }
  );

  document.addEventListener("keydown", (event) => {
    if (!isLightboxOpen()) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closeLightbox();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      navigateLightbox(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      navigateLightbox(1);
    } else if (event.key === "Tab") {
      const focusable = $$("button:not([hidden]):not([disabled])", root);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !root.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !root.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    }
  });
}

function renderLightbox() {
  const items = lightbox.items;
  const item = items[lightbox.index];
  if (!item) return;
  const multiple = items.length > 1;
  lightbox.img.src = item.src;
  lightbox.img.alt = item.alt || "";
  lightbox.captionText.textContent = item.alt || "";
  lightbox.counter.textContent = multiple ? `${lightbox.index + 1} / ${items.length}` : "";
  lightbox.counter.hidden = !multiple;
  lightbox.prev.hidden = !multiple;
  lightbox.next.hidden = !multiple;
  lightbox.caption.hidden = !item.alt && !multiple;

  if (multiple) {
    [1, -1].forEach((delta) => {
      const neighbor = items[(lightbox.index + delta + items.length) % items.length];
      if (neighbor && neighbor.src && !neighbor.src.startsWith("data:")) {
        const preload = new Image();
        preload.src = neighbor.src;
      }
    });
  }
}

function openLightbox(items, startIndex, options = {}) {
  if (!Array.isArray(items) || !items.length) return;
  setupLightbox();
  clearTimeout(lightbox.closeTimer);
  lightbox.items = items;
  lightbox.index = ((startIndex % items.length) + items.length) % items.length;
  lightbox.onIndexChange = typeof options.onIndexChange === "function" ? options.onIndexChange : null;
  lightbox.returnFocus = options.trigger || document.activeElement;
  renderLightbox();
  lightbox.root.hidden = false;
  lightbox.root.classList.remove("is-open");
  document.body.classList.add("lightbox-open");
  requestAnimationFrame(() => {
    if (!lightbox.root.hidden) lightbox.root.classList.add("is-open");
  });
  lightbox.close.focus({ preventScroll: true });
}

function navigateLightbox(delta) {
  if (!isLightboxOpen() || lightbox.items.length <= 1) return;
  lightbox.index = (lightbox.index + delta + lightbox.items.length) % lightbox.items.length;
  renderLightbox();
  if (lightbox.onIndexChange) lightbox.onIndexChange(lightbox.index);
}

function closeLightbox() {
  if (!lightbox.root || lightbox.root.hidden) return;
  lightbox.root.classList.remove("is-open");
  document.body.classList.remove("lightbox-open");
  const trigger = lightbox.returnFocus;
  lightbox.returnFocus = null;
  lightbox.onIndexChange = null;
  clearTimeout(lightbox.closeTimer);
  lightbox.closeTimer = setTimeout(() => {
    lightbox.root.hidden = true;
  }, LIGHTBOX_FADE_MS);
  if (trigger && typeof trigger.focus === "function" && document.contains(trigger)) {
    trigger.focus({ preventScroll: true });
  }
}

/* ---------- Carruseles de fotos ---------- */
const AUTOPLAY_MS = 4200;

function bindCarousel(card) {
  const carousel = card.querySelector(".product-carousel");
  if (!carousel) return;
  const total = parseInt(carousel.dataset.total, 10) || 1;
  const track = carousel.querySelector(".product-carousel__track");
  if (!track) return;
  const prev = carousel.querySelector(".product-carousel__btn--prev");
  const next = carousel.querySelector(".product-carousel__btn--next");
  const dots = Array.from(carousel.querySelectorAll(".product-carousel__dot"));
  const zoomButtons = Array.from(carousel.querySelectorAll(".product-carousel__zoom"));
  const slides = Array.from(carousel.querySelectorAll(".product-carousel__slide"));
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let index = 0;
  let userStopped = false;
  let inView = !("IntersectionObserver" in window);
  let hovered = false;
  let focused = false;
  let timer = null;
  let ignoreClickUntil = 0;

  const go = (target) => {
    index = (target + total) % total;
    track.style.transform = `translateX(-${index * 100}%)`;
    dots.forEach((dot, i) => {
      dot.classList.toggle("is-active", i === index);
      if (i === index) dot.setAttribute("aria-current", "true");
      else dot.removeAttribute("aria-current");
    });
    zoomButtons.forEach((button, i) => {
      button.tabIndex = i === index ? 0 : -1;
    });
    slides.forEach((slide, i) => {
      if (i === index) slide.removeAttribute("aria-hidden");
      else slide.setAttribute("aria-hidden", "true");
    });
    carousel.dataset.index = String(index);
  };

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const canAutoplay = () =>
    total > 1 &&
    !userStopped &&
    inView &&
    !hovered &&
    !focused &&
    !document.hidden &&
    !reducedMotion.matches &&
    !isLightboxOpen();

  const schedule = () => {
    clearTimer();
    if (!canAutoplay()) return;
    timer = window.setTimeout(() => {
      timer = null;
      if (!canAutoplay()) return;
      go(index + 1);
      schedule();
    }, AUTOPLAY_MS);
  };

  const stopAutoplay = () => {
    userStopped = true;
    clearTimer();
  };

  const step = (delta) => {
    stopAutoplay();
    go(index + delta);
  };

  if (prev) prev.addEventListener("click", () => step(-1));
  if (next) next.addEventListener("click", () => step(1));
  dots.forEach((dot, i) =>
    dot.addEventListener("click", () => {
      stopAutoplay();
      go(i);
    })
  );

  zoomButtons.forEach((button) => {
    button.addEventListener("click", () => {
      if (Date.now() < ignoreClickUntil) return;
      const slideIndex = parseInt(button.dataset.slideIndex, 10) || 0;
      stopAutoplay();
      go(slideIndex);
      const items = slides.map((slide) => {
        const img = slide.querySelector("img");
        return {
          src: img ? img.getAttribute("src") || img.src : "",
          alt: img ? img.alt || "" : "",
        };
      });
      openLightbox(items, slideIndex, {
        trigger: button,
        onIndexChange: (nextIndex) => go(nextIndex),
      });
    });
  });

  // Pausar mientras el puntero o el foco están sobre el anuncio para que
  // la foto no cambie justo antes de pulsarla.
  carousel.addEventListener("mouseenter", () => {
    hovered = true;
    clearTimer();
  });
  carousel.addEventListener("mouseleave", () => {
    hovered = false;
    schedule();
  });
  carousel.addEventListener("focusin", () => {
    focused = true;
    clearTimer();
  });
  carousel.addEventListener("focusout", (event) => {
    if (event.relatedTarget && carousel.contains(event.relatedTarget)) return;
    focused = false;
    schedule();
  });

  let startX = 0;
  let startY = 0;
  carousel.addEventListener(
    "touchstart",
    (event) => {
      startX = event.touches[0].clientX;
      startY = event.touches[0].clientY;
    },
    { passive: true }
  );
  carousel.addEventListener(
    "touchend",
    (event) => {
      const dx = event.changedTouches[0].clientX - startX;
      const dy = event.changedTouches[0].clientY - startY;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
        ignoreClickUntil = Date.now() + 400;
        step(dx < 0 ? 1 : -1);
      }
    },
    { passive: true }
  );

  carousel.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      step(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      step(1);
    }
  });

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          inView = entry.isIntersecting && entry.intersectionRatio >= 0.45;
          if (inView) schedule();
          else clearTimer();
        });
      },
      { threshold: [0, 0.45, 0.75] }
    );
    observer.observe(carousel);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clearTimer();
    else schedule();
  });
  if (typeof reducedMotion.addEventListener === "function") {
    reducedMotion.addEventListener("change", schedule);
  }

  go(0);
  schedule();
}

// Si una foto no existe (por ejemplo un producto aún sin subir), muestra
// una tarjeta de "Foto próximamente" en lugar de una imagen rota.
function setupCatalog() {
  const container = $("#collection-categories");
  if (!container) return;
  container.addEventListener(
    "error",
    (event) => {
      const img = event.target;
      if (!(img instanceof HTMLImageElement) || !img.dataset.fallback) return;
      delete img.dataset.fallback;
      img.src = PHOTO_PLACEHOLDER;
      img.classList.add("is-placeholder");
      if (!/próximamente/i.test(img.alt)) img.alt = `${img.alt} (foto próximamente)`;
    },
    true
  );
}

async function fetchCatalog() {
  const sources = [`${API_BASE}/api/products`, "catalog.json"];
  for (const url of sources) {
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) continue;
      const data = await response.json();
      if (data && Array.isArray(data.categories)) return data;
    } catch (error) {
      // Probar la siguiente fuente.
    }
  }
  return null;
}

async function loadProducts() {
  const container = $("#collection-categories");
  if (!container) return;
  const data = await fetchCatalog();
  if (!data) {
    container.innerHTML = `<p class="catalog-error">No pudimos cargar el catálogo. <a data-wa-link href="https://wa.me/5356386070" target="_blank" rel="noopener">Escríbenos por WhatsApp</a> y te compartimos fotos y precios actualizados.</p>`;
    setupContactLinks();
    refreshReveal(container);
    return;
  }
  renderCatalog(data);
}

/* ---------- Pedido directo desde una tarjeta ---------- */
function setupProductButtons() {
  document.addEventListener("click", (event) => {
    const button = event.target.closest ? event.target.closest(".product-order") : null;
    if (!button) return;
    const product = button.dataset.product || "una pieza";
    const price = button.dataset.price ? ` (${button.dataset.price})` : "";
    const message = `Hola, me interesa ${product}${price} que vi en la web. ¿Sigue disponible?`;
    window.open(waLink(message), "_blank", "noopener");
  });
}

/* ---------- Toast ---------- */
let toastTimer;
function showToast(message) {
  const toast = $("#toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 4200);
}

/* ---------- Formulario de pedido ---------- */
function setupForm() {
  const form = $("#order-form");
  if (!form) return;

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    const nameInput = $("#name", form);
    const name = nameInput.value.trim();
    if (!name) {
      nameInput.setAttribute("aria-invalid", "true");
      nameInput.focus();
      showToast("Escribe tu nombre para preparar el mensaje.");
      return;
    }
    nameInput.removeAttribute("aria-invalid");

    const product = $("#product", form).value;
    const details = $("#message", form).value.trim();

    let message = `Hola, soy ${name}. Me interesa: ${product}.`;
    if (details) message += `\n\nDetalles: ${details}`;
    message += "\n\n(Enviado desde la web de Alma's)";

    showToast("Abriendo WhatsApp con tu mensaje listo…");
    window.open(waLink(message), "_blank", "noopener");
  });

  const nameInput = $("#name", form);
  nameInput.addEventListener("input", () => nameInput.removeAttribute("aria-invalid"));
}

/* ---------- Ocultar el botón flotante al llegar al contacto ---------- */
function setupFloat() {
  const float = $(".wa-float");
  const contact = $("#contacto");
  if (!float || !contact || !("IntersectionObserver" in window)) return;

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        float.classList.toggle("is-hidden", entry.isIntersecting);
      });
    },
    { threshold: 0.1 }
  );

  observer.observe(contact);
}

/* ---------- Acordeón de preguntas ---------- */
function setupFaq() {
  const items = $$(".faq-item");
  if (!items.length) return;

  items.forEach((item) => {
    item.addEventListener("toggle", () => {
      if (!item.open) return;
      items.forEach((other) => {
        if (other !== item) other.open = false;
      });
    });
  });
}

/* ---------- Inicio ---------- */
function init() {
  setupContactLinks();
  setupYear();
  setupHeader();
  setupNav();
  setupReveal();
  try {
    setupKnitReveal();
  } catch (error) {
    const frame = $("[data-knit-reveal]");
    if (frame) frame.classList.add("is-revealed");
  }
  setupActiveNav();
  setupLightbox();
  setupCatalog();
  setupProductButtons();
  setupForm();
  setupFloat();
  setupFaq();
  loadConfig();
  loadProducts();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
