/* ==========================================================================
   Lana & Luz — Interacciones
   --------------------------------------------------------------------------
   CONFIGURACIÓN: cambia aquí tus datos reales. Se actualizan todos los
   enlaces de WhatsApp, Instagram y email de la página automáticamente.
   ========================================================================== */

const CONFIG = {
  // Número de WhatsApp en formato internacional, sin + ni espacios.
  // Cuba: 53 + número. Ejemplo: 5355555555
  whatsapp: "5355555555",
  phoneDisplay: "+53 5 555 5555",
  instagram: "lanauluz",
  email: "hola@lanaluz.cu",
  defaultMessage: "Hola, vengo desde la web de Lana & Luz. Me gustaría hacer un pedido.",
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
  $$("[data-mail-link]").forEach((link) => {
    link.href = `mailto:${CONFIG.email}`;
  });
  $$("[data-phone-text]").forEach((el) => {
    el.textContent = CONFIG.phoneDisplay;
  });
  $$("[data-ig-text]").forEach((el) => {
    el.textContent = `@${CONFIG.instagram}`;
  });
  $$("[data-email-text]").forEach((el) => {
    el.textContent = CONFIG.email;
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
    message += "\n\n(Enviado desde la web de Lana & Luz)";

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
