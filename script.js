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

/* ---------- Animación de bienvenida: el cartel se teje ---------- */
function setupKnitReveal() {
  const frame = $("[data-knit-reveal]");
  if (!frame) return;

  const image = $("img", frame);
  if (!image) return;

  const reveal = () => {
    frame.classList.add("is-revealed");
    const canvas = $(".knit-canvas", frame);
    if (canvas) setTimeout(() => canvas.remove(), 1000);
  };

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    reveal();
    return;
  }

  const canvas = document.createElement("canvas");
  canvas.className = "knit-canvas";
  canvas.setAttribute("aria-hidden", "true");
  frame.appendChild(canvas);

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    reveal();
    return;
  }

  // Máscara auxiliar: une todos los puntos tejidos antes de recortar la foto.
  const mask = document.createElement("canvas");
  const maskCtx = mask.getContext("2d");
  if (!maskCtx) {
    reveal();
    return;
  }

  let width = 0;
  let height = 0;
  let cellW = 0;
  let cellH = 0;
  let stitches = [];
  let progress = 0;
  let finished = false;

  const easeOutBack = (t) => {
    const c = 1.70158;
    return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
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

    const cols = Math.max(8, Math.round(width / 26));
    cellW = width / cols;
    cellH = cellW * 1.05;
    const rows = Math.ceil(height / cellH);

    stitches = [];
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        // Las hileras avanzan en zigzag, como en dos agujas.
        const along = (row % 2 === 0 ? col : cols - 1 - col) / cols;
        const delay = (row / rows) * 0.7 + along * 0.16 + Math.random() * 0.04;
        stitches.push({ col, row, delay });
      }
    }
    return true;
  };

  const paint = (p) => {
    // Recorte equivalente a object-fit: cover.
    const ratio = (image.naturalWidth || 895) / (image.naturalHeight || 1080);
    const boxRatio = width / height;
    let sx = 0;
    let sy = 0;
    let sw = image.naturalWidth;
    let sh = image.naturalHeight;
    if (ratio > boxRatio) {
      sw = image.naturalHeight * boxRatio;
      sx = (image.naturalWidth - sw) / 2;
    } else {
      sh = image.naturalWidth / boxRatio;
      sy = (image.naturalHeight - sh) / 2;
    }

    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(image, sx, sy, sw, sh, 0, 0, width, height);

    if (p >= 1) return;

    maskCtx.clearRect(0, 0, width, height);
    maskCtx.lineCap = "round";
    maskCtx.lineJoin = "round";
    maskCtx.lineWidth = cellW * 0.8;
    maskCtx.strokeStyle = "#fff";

    stitches.forEach((stitch) => {
      const local = (p - stitch.delay) / 0.06;
      if (local <= 0) return;
      const scale = local >= 1 ? 1 : Math.max(0.08, easeOutBack(local));
      const x = stitch.col * cellW + cellW / 2;
      const y = stitch.row * cellH + cellH / 2;

      maskCtx.save();
      maskCtx.translate(x, y);
      maskCtx.scale(scale, scale);
      maskCtx.beginPath();
      maskCtx.moveTo(-cellW * 0.3, -cellH * 0.3);
      maskCtx.lineTo(0, cellH * 0.3);
      maskCtx.lineTo(cellW * 0.3, -cellH * 0.3);
      maskCtx.stroke();
      maskCtx.restore();
    });

    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(mask, 0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";

    // Hebra dorada que marca la hilera en curso.
    const front = Math.min(height, (p / 0.72) * height);
    if (front < height - 1) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = "rgba(244, 196, 122, 0.45)";
      ctx.shadowColor = "rgba(244, 190, 110, 0.7)";
      ctx.shadowBlur = 12;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let x = 0; x <= width; x += 8) {
        const wave = Math.sin(x * 0.045 + p * 10) * 2.4;
        if (x === 0) ctx.moveTo(x, front + wave);
        else ctx.lineTo(x, front + wave);
      }
      ctx.stroke();
      ctx.restore();
    }
  };

  const start = () => {
    if (finished) return;
    if (!layout()) {
      reveal();
      return;
    }

    const duration = 2800;
    const begin = performance.now();

    const tick = (now) => {
      const t = Math.min(1, (now - begin) / duration);
      progress = t;
      paint(t);
      if (t < 1) {
        requestAnimationFrame(tick);
      } else {
        finished = true;
        reveal();
      }
    };
    requestAnimationFrame(tick);
  };

  if (typeof image.decode === "function") {
    image.decode().then(start, () => reveal());
  } else if (image.complete && image.naturalWidth) {
    start();
  } else {
    image.addEventListener("load", start, { once: true });
    image.addEventListener("error", () => reveal(), { once: true });
  }

  window.addEventListener("resize", () => {
    if (finished) return;
    layout();
    paint(progress);
  });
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
