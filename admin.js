/* ==========================================================================
   Alma's — Panel de administración
   --------------------------------------------------------------------------
   Habla con la API FastAPI del backend (mismo dominio por defecto).
   Gestiona categorías, productos, fotos (con texto alternativo), orden,
   precios y datos de contacto. El token se guarda en localStorage.
   El panel es una página aparte y no enlaza desde la web pública.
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
let catalog = { categories: [] };
let selectedCategoryId = "";

/* ---------- Utilidades ---------- */
function mediaUrl(path) {
  if (typeof path !== "string" || !path) return path;
  if (apiBase && path.startsWith("assets/uploads/")) return `${apiBase}/${path}`;
  return path;
}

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
    await Promise.all([loadConfig(), loadCatalog()]);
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
function categories() {
  return Array.isArray(catalog.categories) ? catalog.categories : [];
}

function currentCategoryId() {
  return selectedCategoryId || $("#cat-select").value;
}

function categoryById(id) {
  return categories().find((category) => category.id === id);
}

function currentCategory() {
  return categoryById(currentCategoryId());
}

async function loadCatalog(preferredId) {
  catalog = await api("/api/products", { auth: false });
  const cats = categories();
  const select = $("#cat-select");
  const previous = preferredId || selectedCategoryId || select.value;
  select.innerHTML = cats.length
    ? cats.map((category) => `<option value="${esc(category.id)}">${esc(category.name || category.id)}</option>`).join("")
    : `<option value="">Sin categorías</option>`;
  const target = cats.find((category) => category.id === previous) || cats[0];
  selectedCategoryId = target ? target.id : "";
  if (target) select.value = target.id;
  renderCategoryList();
  renderProducts();
}

/* ---------- Categorías ---------- */
function renderCategoryList() {
  const list = $("#category-list");
  const cats = categories();
  if (!cats.length) {
    list.innerHTML = `<p class="hint">Aún no hay categorías. Crea la primera abajo.</p>`;
    return;
  }
  list.innerHTML = cats
    .map((category, index) => {
      const count = (category.products || []).length;
      const disclaimer = category.disclaimer
        ? `<small>Aviso: ${esc(category.disclaimer)}</small>`
        : `<small>Sin aviso</small>`;
      return `
      <div class="category-row" data-id="${esc(category.id)}">
        <div class="info">
          <strong>${esc(category.name || category.id)}</strong>
          <small>${count} ${count === 1 ? "producto" : "productos"} · id: ${esc(category.id)}</small>
          ${disclaimer}
        </div>
        <div class="actions">
          <button class="icon-btn" type="button" data-action="category-up" title="Subir categoría" aria-label="Subir categoría"${index === 0 ? " disabled" : ""}>▲</button>
          <button class="icon-btn" type="button" data-action="category-down" title="Bajar categoría" aria-label="Bajar categoría"${index === cats.length - 1 ? " disabled" : ""}>▼</button>
          <button class="btn btn--ghost btn--small" type="button" data-action="category-edit">Editar</button>
          <button class="btn btn--danger" type="button" data-action="category-delete">Eliminar</button>
        </div>
      </div>`;
    })
    .join("");
}

function openCategoryEditor(categoryId) {
  const category = categoryById(categoryId);
  if (!category) return;
  const row = $(`.category-row[data-id="${CSS.escape(categoryId)}"]`, $("#category-list"));
  if (!row) return;
  if (row.nextElementSibling && row.nextElementSibling.classList.contains("editor")) {
    row.nextElementSibling.remove();
    return;
  }
  $$(".editor[data-for-category]", $("#category-list")).forEach((el) => el.remove());

  const editor = document.createElement("div");
  editor.className = "editor";
  editor.dataset.forCategory = category.id;
  editor.innerHTML = `
    <div class="row">
      <div>
        <label>Nombre visible</label>
        <input type="text" data-field="name" value="${esc(category.name || "")}">
      </div>
      <div>
        <label>Aviso (opcional)</label>
        <input type="text" data-field="disclaimer" value="${esc(category.disclaimer || "")}">
      </div>
    </div>
    <div class="inline-actions">
      <button class="btn btn--primary btn--small" type="button" data-role="save">Guardar cambios</button>
      <button class="btn btn--ghost btn--small" type="button" data-role="close">Cerrar</button>
    </div>`;
  editor.addEventListener("click", async (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.role === "close") {
      editor.remove();
      return;
    }
    if (button.dataset.role === "save") {
      const name = $('[data-field="name"]', editor).value.trim();
      const disclaimer = $('[data-field="disclaimer"]', editor).value.trim();
      if (!name) return toast("El nombre de la categoría no puede estar vacío", true);
      try {
        await api(`/api/categories/${encodeURIComponent(category.id)}`, {
          method: "PUT",
          body: { name, disclaimer },
        });
        toast("Categoría actualizada");
        await loadCatalog(category.id);
      } catch (error) {
        toast(error.message, true);
      }
    }
  });
  row.insertAdjacentElement("afterend", editor);
}

async function moveCategory(categoryId, delta) {
  const cats = categories();
  const index = cats.findIndex((category) => category.id === categoryId);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= cats.length) return;
  const ids = cats.map((category) => category.id);
  [ids[index], ids[target]] = [ids[target], ids[index]];
  try {
    await api("/api/categories/order", { method: "PUT", body: { ids } });
    toast("Orden actualizado");
    await loadCatalog(categoryId);
  } catch (error) {
    toast(error.message, true);
  }
}

async function deleteCategory(categoryId, name) {
  const category = categoryById(categoryId);
  const count = category && (category.products || []).length;
  const extra = count ? ` Se eliminarán también sus ${count} producto(s).` : "";
  if (!window.confirm(`¿Eliminar la categoría "${name}"?${extra} Esta acción no se puede deshacer.`)) return;
  try {
    await api(`/api/categories/${encodeURIComponent(categoryId)}`, { method: "DELETE" });
    toast("Categoría eliminada");
    await loadCatalog();
  } catch (error) {
    toast(error.message, true);
  }
}

async function addCategory() {
  const id = $("#new-cat-id").value.trim().toLowerCase();
  const name = $("#new-cat-name").value.trim();
  const disclaimer = $("#new-cat-disclaimer").value.trim() || null;
  if (id && !/^[a-z0-9][a-z0-9-]*$/.test(id)) return toast("ID no válido: usa minúsculas, números y guiones", true);
  if (!name) return toast("Escribe el nombre de la categoría", true);
  const body = { name, disclaimer };
  if (id) body.id = id;
  try {
    const data = await api("/api/categories", { method: "POST", body });
    ["new-cat-id", "new-cat-name", "new-cat-disclaimer"].forEach((field) => {
      $(`#${field}`).value = "";
    });
    toast("Categoría creada");
    await loadCatalog(data.category ? data.category.id : undefined);
  } catch (error) {
    toast(error.message, true);
  }
}

/* ---------- Productos ---------- */
function renderProducts() {
  const category = currentCategory();
  const list = $("#product-list");
  if (!category) {
    list.innerHTML = `<p class="hint">Selecciona una categoría (o crea una primero).</p>`;
    return;
  }
  const products = category.products || [];
  if (!products.length) {
    list.innerHTML = `<p class="hint">Esta categoría aún no tiene productos.</p>`;
    return;
  }
  list.innerHTML = products
    .map((product, index) => {
      const cover = (Array.isArray(product.images) && product.images[0]) || PHOTO_PLACEHOLDER;
      const count = (product.images || []).length;
      return `
      <div class="product-row" data-id="${esc(product.id)}">
        <img src="${esc(mediaUrl(cover))}" alt="" data-fallback="1">
        <div class="info">
          <strong>${esc(product.name)}</strong> — ${esc(formatPrice(product))}
          ${product.badge ? `<span class="badge-api" style="margin-left:.35rem">${esc(product.badge)}</span>` : ""}
          <small>${esc(product.description || "Sin descripción")}</small>
          <small>${count} ${count === 1 ? "foto" : "fotos"} · id: ${esc(product.id)}</small>
        </div>
        <div class="actions">
          <button class="icon-btn" type="button" data-action="product-up" title="Subir producto" aria-label="Subir producto"${index === 0 ? " disabled" : ""}>▲</button>
          <button class="icon-btn" type="button" data-action="product-down" title="Bajar producto" aria-label="Bajar producto"${index === products.length - 1 ? " disabled" : ""}>▼</button>
          <button class="btn btn--ghost btn--small" type="button" data-action="edit">Editar</button>
          <button class="btn btn--danger" type="button" data-action="delete">Eliminar</button>
        </div>
      </div>`;
    })
    .join("");
}

function openEditor(productId) {
  const category = currentCategory();
  if (!category) return;
  const product = (category.products || []).find((item) => item.id === productId);
  if (!product) return;
  const row = $(`.product-row[data-id="${CSS.escape(productId)}"]`, $("#product-list"));
  if (!row) return;
  if (row.nextElementSibling && row.nextElementSibling.classList.contains("editor")) {
    row.nextElementSibling.remove();
    return;
  }
  $$(".editor[data-for-product]", $("#product-list")).forEach((el) => el.remove());

  const editor = document.createElement("div");
  editor.className = "editor";
  editor.dataset.forProduct = product.id;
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
        <label>Tipo (opcional)</label>
        <input type="text" data-field="category" value="${esc(product.category || "prendas")}">
      </div>
    </div>
    <label>Descripción</label>
    <textarea data-field="description" rows="2">${esc(product.description || "")}</textarea>
    <label>Fotos y nombres (texto alternativo)</label>
    <div class="image-grid" data-role="images"></div>
    <div class="inline-actions">
      <input type="file" accept="image/*" multiple data-role="file">
      <input type="text" placeholder="assets/... o https://..." data-role="url">
      <button class="btn btn--ghost btn--small" type="button" data-role="add-url">Añadir URL</button>
    </div>
    <div class="inline-actions">
      <button class="btn btn--primary btn--small" type="button" data-role="save">Guardar cambios</button>
      <button class="btn btn--ghost btn--small" type="button" data-role="close">Cerrar</button>
    </div>`;

  const existingAlts = Array.isArray(product.imageAlts) ? product.imageAlts : [];
  editor._images = (Array.isArray(product.images) ? product.images : []).map((path, index) => ({
    path,
    alt: existingAlts[index] || "",
  }));

  const renderImages = () => {
    const target = $('[data-role="images"]', editor);
    if (!editor._images.length) {
      target.innerHTML = `<p class="hint">Sin fotos. Sube una o añade una ruta.</p>`;
      return;
    }
    target.innerHTML = editor._images
      .map(
        (image, index) => `
        <div class="image-card" data-index="${index}">
          <img src="${esc(mediaUrl(image.path))}" alt="" data-fallback="1">
          <span class="img-index">Foto ${index + 1}${index === 0 ? " · portada" : ""}</span>
          <input type="text" data-role="alt" value="${esc(image.alt || "")}" placeholder="Nombre / descripción de la foto">
          <div class="img-actions">
            <button type="button" data-role="img-left" aria-label="Mover foto a la izquierda" title="Mover antes"${index === 0 ? " disabled" : ""}>←</button>
            <button type="button" data-role="img-right" aria-label="Mover foto a la derecha" title="Mover después"${index === editor._images.length - 1 ? " disabled" : ""}>→</button>
            <button type="button" data-role="remove" aria-label="Quitar foto" title="Quitar foto">×</button>
          </div>
        </div>`
      )
      .join("");
  };
  renderImages();

  editor.addEventListener("input", (event) => {
    const input = event.target;
    if (input.dataset.role !== "alt") return;
    const card = input.closest(".image-card");
    const index = Number(card.dataset.index);
    if (editor._images[index]) editor._images[index].alt = input.value;
  });

  editor.addEventListener("click", async (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const role = button.dataset.role;
    if (role === "close") {
      editor.remove();
      return;
    }
    if (role === "add-url") {
      const input = $('[data-role="url"]', editor);
      const value = input.value.trim();
      if (!/^(assets\/|https?:\/\/)/.test(value)) {
        toast("La ruta debe empezar por assets/ o ser una URL http(s)", true);
        return;
      }
      editor._images.push({ path: value, alt: "" });
      input.value = "";
      renderImages();
      return;
    }
    if (role === "remove" || role === "img-left" || role === "img-right") {
      const index = Number(button.closest(".image-card").dataset.index);
      if (role === "remove") {
        editor._images.splice(index, 1);
      } else {
        const target = role === "img-left" ? index - 1 : index + 1;
        if (target < 0 || target >= editor._images.length) return;
        [editor._images[index], editor._images[target]] = [editor._images[target], editor._images[index]];
      }
      renderImages();
      return;
    }
    if (role === "save") await saveProductEditor(editor, product.id);
  });

  editor.addEventListener("change", async (event) => {
    const input = event.target;
    if (input.dataset.role !== "file" || !input.files || !input.files.length) return;
    try {
      for (const file of Array.from(input.files)) {
        const path = await uploadFile(file);
        editor._images.push({ path, alt: "" });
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

async function saveProductEditor(editor, productId) {
  const value = (field) => $(`[data-field="${field}"]`, editor).value.trim();
  const price = Number(value("price"));
  if (!value("name")) return toast("El nombre no puede estar vacío", true);
  if (!Number.isFinite(price) || price < 0) return toast("Precio no válido", true);
  $$('[data-role="alt"]', editor).forEach((input, index) => {
    if (editor._images[index]) editor._images[index].alt = input.value.trim();
  });
  const body = {
    name: value("name"),
    price,
    currency: value("currency") || "USD",
    description: value("description"),
    badge: value("badge") || null,
    category: value("category") || "prendas",
    images: editor._images.map((image) => image.path),
    imageAlts: editor._images.map((image) => image.alt || ""),
  };
  try {
    await api(`/api/products/${encodeURIComponent(currentCategoryId())}/${encodeURIComponent(productId)}`, {
      method: "PUT",
      body,
    });
    toast("Producto actualizado");
    await loadCatalog(currentCategoryId());
  } catch (error) {
    toast(error.message, true);
  }
}

async function moveProduct(productId, delta) {
  const category = currentCategory();
  if (!category) return;
  const products = category.products || [];
  const index = products.findIndex((item) => item.id === productId);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= products.length) return;
  const ids = products.map((item) => item.id);
  [ids[index], ids[target]] = [ids[target], ids[index]];
  try {
    await api(`/api/products/${encodeURIComponent(category.id)}/order`, {
      method: "PUT",
      body: { ids },
    });
    toast("Orden actualizado");
    await loadCatalog(category.id);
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
    await loadCatalog(currentCategoryId());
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
  const kind = $("#new-category").value.trim() || "prendas";
  const description = $("#new-desc").value.trim();
  const files = Array.from($("#new-images").files || []);
  const categoryId = currentCategoryId();

  if (id && !/^[a-z0-9][a-z0-9-]*$/.test(id)) return toast("ID no válido: usa minúsculas, números y guiones", true);
  if (!name) return toast("Escribe el nombre del producto", true);
  if (!Number.isFinite(price) || price < 0) return toast("Escribe un precio válido", true);
  if (!categoryId) return toast("Selecciona o crea una categoría primero", true);

  const button = $("#btn-add-product");
  button.disabled = true;
  try {
    const images = [];
    for (const file of files) images.push(await uploadFile(file));
    const body = {
      name,
      price,
      currency,
      description,
      images,
      imageAlts: images.map(() => ""),
      badge,
      category: kind,
    };
    if (id) body.id = id;
    await api(`/api/products/${encodeURIComponent(categoryId)}`, { method: "POST", body });
    ["new-id", "new-name", "new-price", "new-badge", "new-desc"].forEach((field) => {
      $(`#${field}`).value = "";
    });
    $("#new-images").value = "";
    toast("Producto creado");
    await loadCatalog(categoryId);
  } catch (error) {
    toast(error.message, true);
  } finally {
    button.disabled = false;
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
  $("#cat-select").addEventListener("change", () => {
    selectedCategoryId = $("#cat-select").value;
    renderProducts();
  });
  $("#btn-add-product").addEventListener("click", addProduct);
  $("#btn-add-category").addEventListener("click", addCategory);
  $("#btn-upload-single").addEventListener("click", uploadSingle);

  $("#category-list").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const row = button.closest(".category-row");
    if (!row) return;
    const categoryId = row.dataset.id;
    const category = categoryById(categoryId);
    const action = button.dataset.action;
    if (action === "category-up") moveCategory(categoryId, -1);
    else if (action === "category-down") moveCategory(categoryId, 1);
    else if (action === "category-edit") openCategoryEditor(categoryId);
    else if (action === "category-delete") deleteCategory(categoryId, category ? category.name : categoryId);
  });

  $("#product-list").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const row = button.closest(".product-row");
    if (!row) return;
    const productId = row.dataset.id;
    const category = currentCategory();
    const product = category && (category.products || []).find((item) => item.id === productId);
    const action = button.dataset.action;
    if (action === "edit") openEditor(productId);
    else if (action === "delete") deleteProduct(productId, product ? product.name : productId);
    else if (action === "product-up") moveProduct(productId, -1);
    else if (action === "product-down") moveProduct(productId, 1);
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
    await Promise.all([loadConfig(), loadCatalog()]);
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
