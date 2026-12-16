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

const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));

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
function setupReveal() {
  const items = $$(".reveal");
  if (!items.length) return;

  if (!("IntersectionObserver" in window)) {
    items.forEach((item) => item.classList.add("is-visible"));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
  );

  items.forEach((item) => observer.observe(item));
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
  if (!ctx || !maskCtx) {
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

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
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
    ctx.drawImage(image, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, width, height);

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
      ctx.shadowBlur = 12;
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
    progress = 0;
    // Reinicio sin transición: el logo desaparece y vuelve a tejerse.
    frame.classList.add("is-resetting");
    frame.classList.remove("is-revealed");
    paint(0);
    requestAnimationFrame(() => requestAnimationFrame(() => frame.classList.remove("is-resetting")));

    const begin = performance.now();
    const tick = (now) => {
      if (!running) return;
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
    if (!ready || running || !layout()) return;
    paint(frame.classList.contains("is-revealed") ? 1 : progress);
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
          progress = 0;
          if (ready && width) paint(0);
          finished();
        }, 400);
      });
    },
    { threshold: 0, rootMargin: "-15% 0px -15% 0px" }
  );
  observer.observe(frame);
}

/* ---------- Navegación activa ---------- */
function setupActiveNav() {
  const sections = ["coleccion", "proceso", "preguntas", "contacto"]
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

/* ---------- Filtros de la colección ---------- */
function setupFilters() {
  const filters = $$(".filter");
  const cards = $$(".product-card");
  const count = $("#collection-count");
  if (!filters.length || !cards.length) return;

  const apply = (value) => {
    let visible = 0;

    cards.forEach((card) => {
      const isCustom = card.classList.contains("product-card--custom");
      const matches = value === "all" || card.dataset.category === value;
      const show = isCustom ? true : matches;
      card.hidden = !show;
      if (show && !isCustom) visible += 1;
    });

    if (count) {
      count.textContent = `${visible} ${visible === 1 ? "pieza disponible" : "piezas disponibles"}`;
    }
  };

  filters.forEach((filter) => {
    filter.addEventListener("click", () => {
      filters.forEach((button) => button.setAttribute("aria-pressed", "false"));
      filter.setAttribute("aria-pressed", "true");
      apply(filter.dataset.filter);
    });
  });
}

/* ---------- Pedido directo desde una tarjeta ---------- */
function setupProductButtons() {
  $$(".product-order").forEach((button) => {
    button.addEventListener("click", () => {
      const product = button.dataset.product || "una pieza";
      const price = button.dataset.price ? ` (${button.dataset.price})` : "";
      const message = `Hola, me interesa ${product}${price} que vi en la web. ¿Sigue disponible?`;
      window.open(waLink(message), "_blank", "noopener");
    });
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
  setupFilters();
  setupProductButtons();
  setupForm();
  setupFloat();
  setupFaq();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
