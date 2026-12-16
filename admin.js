/* ==========================================================================
   Alma's — Panel de administración
   --------------------------------------------------------------------------
   Habla con la API FastAPI del backend (mismo dominio por defecto).
   Guarda el token en localStorage; no hay datos sensibles en esta página.
   ========================================================================== */

const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ESCAPES[char]);

const PHOTO_PLACEHOLDER = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000">
    <rect width="800" height="1000" fill="#f4e4cf"/>
    <g fill="none" stroke="#bf4630" stroke-width="10" stroke-linecap="round">
      <circle cx="400" cy="430" r="62" stroke-width="14"/>
      <circle cx="400" cy="430" r="26" stroke-width="8"/>
      <path d="M400 304v-48M400 604v-48M274 430h-48M574 430h-48M311 341l-34-34M523 553l-34-34M489 341l34-34M277 553l34-34"/>
    </g>
    <text x="400" y="700" text-anchor="middle" font-family="Georgia, serif" font-size="46" fill="#2a1d1a">Sin foto</text>
  </svg>`
)}`;

let apiBase = (localStorage.getItem("almas_api_base") || window.ALMAS_API_BASE || "").replace(/\/$/, "");
let token = localStorage.getItem("almas_token") || "";
let productsData = { categories: [] };

/* ---------- Utilidades ---------- */
let toastTimer = 0;
function toast(message, isError = false) {
  const el = $("#toast");
  if (!el) return;
  el.textContent = message;
  el.classList.toggle("is-error", Boolean(isError));
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 3600);
}

function setApiStatus(state, text) {
  const badge = $("#api-status");
  if (!badge) return;
  badge.classList.remove("is-ok", "is-error");
  if (state === "ok") badge.classList.add("is-ok");
  if (state === "error") badge.classList.add("is-error");
  badge.textContent = text;
}

function showBanner(text) {
  const banner = $("#api-banner");
  if (!banner) return;
  if (!text) {
    banner.classList.add("hidden");
    banner.textContent = "";
    return;
  }
  banner.textContent = text;
  banner.classList.remove("hidden");
}

function formatPrice(product) {
  const value = Number(product.price);
  if (!Number.isFinite(value)) return "—";
  const amount = Number.isInteger(value) ? String(value) : value.toFixed(2);
  return `$${amount} ${product.currency || "USD"}`;
}

async function api(path, options = {}) {
  const { method = "GET", body, auth = true, form = false } = options;
  const headers = {};
  if (auth && token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined && !form) headers["Content-Type"] = "application/json";
  let response;
  try {
    response = await fetch(`${apiBase}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : form ? body : JSON.stringify(body),
    });
  } catch (error) {
    const networkError = new Error("No se pudo conectar con el backend");
    networkError.network = true;
    throw networkError;
  }
  let data = null;
  try {
    data = await response.json();
  } catch (error) {
    /* respuesta sin JSON */
  }
  if (!response.ok) {
    let detail = `Error ${response.status}`;
    if (data && typeof data.detail === "string") detail = data.detail;
    else if (data && Array.isArray(data.detail) && data.detail[0] && data.detail[0].msg) detail = data.detail[0].msg;
    const apiError = new Error(detail);
    apiError.status = response.status;
    throw apiError;
  }
  return data;
}

async function uploadFile(file) {
  const form = new FormData();
  form.append("file", file);
  const data = await api("/api/upload", { method: "POST", body: form, form: true });
  return data.path;
}

/* ---------- Comprobación inicial ---------- */
async function checkApi() {
  try {
    await api("/api/health", { auth: false });
    setApiStatus("ok", "API conectada");
    showBanner("");
    return true;
  } catch (error) {
    setApiStatus("error", "Sin conexión con la API");
    showBanner(
      "No se pudo conectar con el backend. Arranca FastAPI (uvicorn backend.main:app --port 8000) y abre este panel desde esa dirección, o escribe la URL de la API en el acceso."
    );
    return false;
  }
}

/* ---------- Acceso ---------- */
async function verifyAndEnter() {
  token = $("#token").value.trim();
  apiBase = $("#api-base").value.trim().replace(/\/+$/, "");
  localStorage.setItem("almas_token", token);
  localStorage.setItem("almas_api_base", apiBase);
  if (!token) {
    toast("Escribe el token de administrador", true);
    return;
  }
  setApiStatus("", "Comprobando API…");
  const online = await checkApi();
  if (!online) return;
  try {
    await api("/api/admin/verify");
  } catch (error) {
    toast(error.status === 403 || error.status === 401 ? "Token inválido" : error.message, true);
    return;
  }
  showDashboard();
  try {
    await Promise.all([loadConfig(), loadCategories()]);
    toast("Acceso correcto");
  } catch (error) {
    toast(error.message, true);
  }
}

function showDashboard() {
  $("#login-card").classList.add("hidden");
  $("#dashboard").classList.remove("hidden");
}

function showLogin() {
  token = "";
  localStorage.removeItem("almas_token");
  $("#dashboard").classList.add("hidden");
  $("#login-card").classList.remove("hidden");
  const tokenInput = $("#token");
  tokenInput.value = "";
  tokenInput.focus();
}

/* ---------- Configuración ---------- */
async function loadConfig() {
  const config = await api("/api/config", { auth: false });
  $("#cfg-whatsapp").value = config.whatsapp || "";
  $("#cfg-phone").value = config.phoneDisplay || "";
  $("#cfg-instagram").value = config.instagram || "";
  $("#cfg-message").value = config.defaultMessage || "";
}

async function saveConfig() {
  const body = {
    whatsapp: $("#cfg-whatsapp").value.trim(),
    phoneDisplay: $("#cfg-phone").value.trim(),
    instagram: $("#cfg-instagram").value.trim(),
    defaultMessage: $("#cfg-message").value.trim(),
  };
  try {
    const data = await api("/api/config", { method: "PUT", body });
    if (data && data.config) {
      $("#cfg-whatsapp").value = data.config.whatsapp || "";
      $("#cfg-phone").value = data.config.phoneDisplay || "";
      $("#cfg-instagram").value = data.config.instagram || "";
      $("#cfg-message").value = data.config.defaultMessage || "";
    }
    toast("Configuración actualizada");
  } catch (error) {
    toast(error.message, true);
  }
}

/* ---------- Catálogo ---------- */
function currentCategoryId() {
  return $("#cat-select").value;
}

async function loadCategories(selectedId) {
  productsData = await api("/api/products", { auth: false });
  const select = $("#cat-select");
  const categories = productsData.categories || [];
  const previous = selectedId || select.value;
  select.innerHTML = categories
    .map((category) => `<option value="${esc(category.id)}">${esc(category.name || category.id)}</option>`)
    .join("");
  if (previous && categories.some((category) => category.id === previous)) {
    select.value = previous;
  }
  renderProducts();
}

function categoryById(id) {
  return (productsData.categories || []).find((category) => category.id === id);
}

function renderProducts() {
  const category = categoryById(currentCategoryId());
  const list = $("#product-list");
  if (!category) {
    list.innerHTML = `<p class="hint">Selecciona una categoría.</p>`;
    return;
  }
  const products = category.products || [];
  if (!products.length) {
    list.innerHTML = `<p class="hint">Esta categoría aún no tiene productos.</p>`;
    return;
  }
  list.innerHTML = products
    .map((product) => {
      const cover = (Array.isArray(product.images) && product.images[0]) || PHOTO_PLACEHOLDER;
      const count = (product.images || []).length;
      return `
      <div class="product-row" data-id="${esc(product.id)}">
        <img src="${esc(cover)}" alt="" data-fallback="1">
        <div class="info">
          <strong>${esc(product.name)}</strong> — ${esc(formatPrice(product))}
          ${product.badge ? `<span class="badge-api" style="margin-left:.35rem">${esc(product.badge)}</span>` : ""}
          <small>${esc(product.description || "Sin descripción")}</small>
          <small>${count} ${count === 1 ? "foto" : "fotos"} · id: ${esc(product.id)}</small>
        </div>
        <div class="actions">
          <button class="btn btn--ghost btn--small" type="button" data-action="edit">Editar</button>
          <button class="btn btn--danger" type="button" data-action="delete">Eliminar</button>
        </div>
      </div>`;
    })
    .join("");
}

function openEditor(productId) {
  const category = categoryById(currentCategoryId());
  if (!category) return;
  const product = (category.products || []).find((item) => item.id === productId);
  if (!product) return;
  const row = $(`.product-row[data-id="${CSS.escape(productId)}"]`, $("#product-list"));
  if (!row) return;
  if (row.nextElementSibling && row.nextElementSibling.classList.contains("editor")) {
    row.nextElementSibling.remove();
    return;
  }

  const editor = document.createElement("div");
  editor.className = "editor";
  editor.dataset.for = product.id;
  editor.innerHTML = `
    <div class="row">
      <div>
        <label>Nombre</label>
        <input type="text" data-field="name" value="${esc(product.name || "")}">
      </div>
      <div>
        <label>Precio</label>
        <input type="number" data-field="price" step="0.01" min="0" value="${esc(product.price ?? "")}">
      </div>
      <div>
        <label>Moneda</label>
        <input type="text" data-field="currency" maxlength="3" value="${esc(product.currency || "USD")}">
      </div>
      <div>
        <label>Etiqueta (opcional)</label>
        <input type="text" data-field="badge" value="${esc(product.badge || "")}">
      </div>
      <div>
        <label>Tipo</label>
        <input type="text" data-field="category" value="${esc(product.category || "prendas")}">
      </div>
    </div>
    <label>Descripción</label>
    <textarea data-field="description" rows="2">${esc(product.description || "")}</textarea>
    <label>Fotos</label>
    <div class="images" data-role="images"></div>
    <div class="inline-actions">
      <input type="file" accept="image/*" multiple data-role="file">
      <input type="text" placeholder="assets/... o https://..." data-role="url">
      <button class="btn btn--ghost btn--small" type="button" data-role="add-url">Añadir URL</button>
    </div>
    <div class="inline-actions">
      <button class="btn btn--primary btn--small" type="button" data-role="save">Guardar cambios</button>
      <button class="btn btn--ghost btn--small" type="button" data-role="close">Cerrar</button>
    </div>`;
  editor._images = Array.isArray(product.images) ? product.images.slice() : [];

  const renderImages = () => {
    const target = $('[data-role="images"]', editor);
    if (!editor._images.length) {
      target.innerHTML = `<p class="hint">Sin fotos. Sube una o añade una ruta.</p>`;
      return;
    }
    target.innerHTML = editor._images
      .map(
        (src, index) => `
        <div class="thumb">
          <img src="${esc(src)}" alt="" data-fallback="1">
          <button type="button" data-role="remove" data-index="${index}" aria-label="Quitar foto ${index + 1}">×</button>
        </div>`
      )
      .join("");
  };
  renderImages();

  editor.addEventListener("click", async (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const role = button.dataset.role;
    if (role === "close") {
      editor.remove();
      return;
    }
    if (role === "remove") {
      editor._images.splice(Number(button.dataset.index), 1);
      renderImages();
      return;
    }
    if (role === "add-url") {
      const input = $('[data-role="url"]', editor);
      const value = input.value.trim();
      if (!/^(assets\/|https?:\/\/)/.test(value)) {
        toast("La ruta debe empezar por assets/ o ser una URL http(s)", true);
        return;
      }
      editor._images.push(value);
      input.value = "";
      renderImages();
      return;
    }
    if (role === "save") await saveEditor(editor, product.id);
  });

  editor.addEventListener("change", async (event) => {
    const input = event.target;
    if (input.dataset.role !== "file" || !input.files || !input.files.length) return;
    try {
      for (const file of Array.from(input.files)) {
        const path = await uploadFile(file);
        editor._images.push(path);
      }
      input.value = "";
      renderImages();
      toast("Foto subida. Recuerda guardar los cambios.");
    } catch (error) {
      toast(error.message, true);
    }
  });

  row.insertAdjacentElement("afterend", editor);
}

async function saveEditor(editor, productId) {
  const value = (field) => $(`[data-field="${field}"]`, editor).value.trim();
  const price = Number(value("price"));
  if (!value("name")) return toast("El nombre no puede estar vacío", true);
  if (!Number.isFinite(price) || price < 0) return toast("Precio no válido", true);
  const body = {
    name: value("name"),
    price,
    currency: value("currency") || "USD",
    description: value("description"),
    badge: value("badge") || null,
    category: value("category") || "prendas",
    images: editor._images,
  };
  try {
    await api(`/api/products/${encodeURIComponent(currentCategoryId())}/${encodeURIComponent(productId)}`, {
      method: "PUT",
      body,
    });
    toast("Producto actualizado");
    await loadCategories();
  } catch (error) {
    toast(error.message, true);
  }
}

async function deleteProduct(productId, name) {
  if (!window.confirm(`¿Eliminar "${name}"? Esta acción no se puede deshacer.`)) return;
  try {
    await api(`/api/products/${encodeURIComponent(currentCategoryId())}/${encodeURIComponent(productId)}`, {
      method: "DELETE",
    });
    toast("Producto eliminado");
    await loadCategories();
  } catch (error) {
    toast(error.message, true);
  }
}

async function addProduct() {
  const id = $("#new-id").value.trim().toLowerCase();
  const name = $("#new-name").value.trim();
  const price = Number($("#new-price").value);
  const badge = $("#new-badge").value.trim() || null;
  const currency = ($("#new-currency").value.trim() || "USD").toUpperCase();
  const category = $("#new-category").value.trim() || "prendas";
  const description = $("#new-desc").value.trim();
  const files = Array.from($("#new-images").files || []);
  const categoryId = currentCategoryId();

  if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) return toast("ID no válido: usa minúsculas, números y guiones", true);
  if (!name) return toast("Escribe el nombre del producto", true);
  if (!Number.isFinite(price) || price < 0) return toast("Escribe un precio válido", true);
  if (!categoryId) return toast("Selecciona una categoría", true);

  const button = $("#btn-add-product");
  button.disabled = true;
  try {
    const images = [];
    for (const file of files) images.push(await uploadFile(file));
    await api(`/api/products/${encodeURIComponent(categoryId)}`, {
      method: "POST",
      body: { id, name, price, currency, description, images, badge, category },
    });
    ["new-id", "new-name", "new-price", "new-badge", "new-desc"].forEach((field) => {
      $(`#${field}`).value = "";
    });
    $("#new-images").value = "";
    toast("Producto creado");
    await loadCategories(categoryId);
  } catch (error) {
    toast(error.message, true);
  } finally {
    button.disabled = false;
  }
}

async function addCategory() {
  const id = $("#new-cat-id").value.trim().toLowerCase();
  const name = $("#new-cat-name").value.trim();
  const disclaimer = $("#new-cat-disclaimer").value.trim() || null;
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) return toast("ID no válido: usa minúsculas, números y guiones", true);
  if (!name) return toast("Escribe el nombre de la categoría", true);
  try {
    await api("/api/categories", { method: "POST", body: { id, name, disclaimer } });
    ["new-cat-id", "new-cat-name", "new-cat-disclaimer"].forEach((field) => {
      $(`#${field}`).value = "";
    });
    toast("Categoría creada");
    await loadCategories(id);
  } catch (error) {
    toast(error.message, true);
  }
}

async function uploadSingle() {
  const input = $("#upload-file");
  const file = input.files && input.files[0];
  if (!file) return toast("Selecciona una imagen", true);
  const result = $("#upload-result");
  result.textContent = "Subiendo…";
  try {
    const path = await uploadFile(file);
    result.textContent = `Listo: ${path}`;
    input.value = "";
    toast("Imagen subida");
  } catch (error) {
    result.textContent = "";
    toast(error.message, true);
  }
}

/* ---------- Eventos ---------- */
function bindEvents() {
  $("#token").value = token;
  $("#api-base").value = apiBase;

  $("#btn-login").addEventListener("click", verifyAndEnter);
  $("#token").addEventListener("keydown", (event) => {
    if (event.key === "Enter") verifyAndEnter();
  });
  $("#btn-logout").addEventListener("click", showLogin);
  $("#btn-save-config").addEventListener("click", saveConfig);
  $("#cat-select").addEventListener("change", renderProducts);
  $("#btn-add-product").addEventListener("click", addProduct);
  $("#btn-add-category").addEventListener("click", addCategory);
  $("#btn-upload-single").addEventListener("click", uploadSingle);

  $("#product-list").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const row = button.closest(".product-row");
    if (!row) return;
    const productId = row.dataset.id;
    if (button.dataset.action === "edit") {
      openEditor(productId);
    } else if (button.dataset.action === "delete") {
      const category = categoryById(currentCategoryId());
      const product = category && (category.products || []).find((item) => item.id === productId);
      deleteProduct(productId, product ? product.name : productId);
    }
  });

  // Imágenes que falten: mostrar el marcador en vez de un icono roto.
  document.addEventListener(
    "error",
    (event) => {
      const img = event.target;
      if (!(img instanceof HTMLImageElement) || !img.dataset.fallback) return;
      delete img.dataset.fallback;
      img.src = PHOTO_PLACEHOLDER;
    },
    true
  );
}

/* ---------- Inicio ---------- */
async function init() {
  bindEvents();
  const online = await checkApi();
  if (!online) return;
  if (!token) return;
  try {
    await api("/api/admin/verify");
    showDashboard();
    await Promise.all([loadConfig(), loadCategories()]);
  } catch (error) {
    if (error.status === 401 || error.status === 403) {
      localStorage.removeItem("almas_token");
      token = "";
      $("#token").value = "";
    }
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
