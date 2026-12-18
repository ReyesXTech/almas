# Alma's

**Live site:** <https://reyesxtech.github.io/almas/>

Monorepo for **Alma's**, a handmade knitwear studio in Havana, Cuba: a dependency-free static storefront (HTML/CSS/vanilla JS) plus a small **FastAPI** backend with an admin panel to manage products, photos and contact details. The page content is in Spanish because it targets local customers.

## English overview

- **Purpose:** showcase hand-knitted tops, blouses, ponchos, earrings and amigurumi made to order, and route orders to WhatsApp.
- **Stack:** HTML5, modern CSS and vanilla JavaScript for the storefront; FastAPI + Uvicorn + Pillow (JSON file storage, no database) for the API and admin panel.
- **Features:** responsive layout, product categories with photo carousels, scroll-reveal animations, stitch-by-stitch knit animation for the brand poster, FAQ accordion, order form that pre-fills a WhatsApp message, self-hosted fonts, sunset page background, and technical SEO (canonical, hreflang, Open Graph, Twitter Card, JSON-LD for `Store`, `ItemList` and `FAQPage`, `robots.txt`, `sitemap.xml`, `site.webmanifest`).
- **Backend / admin:** JSON CRUD for categories and products, image upload (auto-converted to optimised WebP with Pillow), contact config editing, token-protected (`adminToken` in `backend/config.json` or `ALMAS_ADMIN_TOKEN` env var).
- **Static fallback:** when no API is reachable (e.g. GitHub Pages), the frontend loads `catalog.json` and `config.public.json`, which the backend keeps in sync on every change.
- **Hosting:** GitHub Pages serves the static storefront from the `main` branch root; the FastAPI app can serve the whole site (`uvicorn backend.main:app`) or run on any Python host with `ALMAS_CORS_ORIGINS` / `window.ALMAS_API_BASE` configured.
- **Project structure:**
  - `index.html`, `styles.css`, `script.js` — public storefront.
  - `admin.html`, `admin.js` — admin panel.
  - `catalog.json`, `config.public.json` — static snapshots used as fallback without a backend.
  - `backend/` — `main.py` (FastAPI), `products.json`, `config.example.json`, `requirements.txt`. `backend/config.json` is local only (contains the admin token, gitignored).
  - `assets/` — optimised WebP product photos, brand poster, sunset background, fonts and icons. Uploads go to `assets/uploads/` (gitignored).
- **Brand assets:** the knitted sunset poster is `assets/almas-slogan.webp`. The hero keeps the sky static (`assets/almas-bg.webp`, the same photo without the logo) and knits only the sun and the word "Alma's" on top of it, using a silhouette mask (`assets/logo-shape.png`). The animation replays every time the poster re-enters the viewport or when the pointer hovers over it on desktop.
- **Detailed guide:** the complete setup, admin, deployment and maintenance documentation is in Spanish below.

---

# Guía en español — Alma's

Monorepo con dos piezas:

1. **Web pública estática** (`index.html`, `styles.css`, `script.js`): catálogo con carruseles de fotos, preguntas frecuentes, formulario que arma el mensaje de WhatsApp y SEO técnico.
2. **Backend + panel** (`backend/main.py`, `admin.html`, `admin.js`): API FastAPI para gestionar productos, fotos y datos de contacto sin tocar código.

El backend sirve también la web estática, así que en local todo funciona desde un solo servidor. Si no hay backend disponible (por ejemplo en GitHub Pages), la web usa las copias estáticas `catalog.json` y `config.public.json`.

---

## 1. Cómo verla

### Con backend y panel de administración (recomendado)

Desde la raíz del repositorio (`tejidos-web`):

```bash
python3 -m venv backend/.venv
source backend/.venv/bin/activate
pip install -r backend/requirements.txt
uvicorn backend.main:app --reload --port 8000
```

- Web pública: <http://localhost:8000/>
- Panel de administración: <http://localhost:8000/admin.html>
- Documentación interactiva de la API: <http://localhost:8000/docs>

La primera vez se crea `backend/config.json` a partir de `backend/config.example.json`. **Cambia su `adminToken`** por uno largo y secreto (o define la variable de entorno `ALMAS_ADMIN_TOKEN`).

### Solo estático (como en GitHub Pages)

```bash
python3 -m http.server 8080
```

Abre <http://localhost:8080>. El catálogo se carga desde `catalog.json` y los contactos desde `config.public.json`. El panel `admin.html` avisará de que no hay API disponible.

## 2. Archivos

| Archivo | Para qué sirve |
| --- | --- |
| `index.html` | Contenido, metadatos SEO y datos estructurados (JSON-LD). |
| `styles.css` | Diseño completo, responsive y accesible. |
| `script.js` | Contacto, menú, animaciones, catálogo, carruseles y formulario. |
| `admin.html`, `admin.js` | Panel de gestión (productos, fotos, configuración). |
| `backend/main.py` | API FastAPI: catálogo, configuración, subida de imágenes (convertidas a WebP) y servidor estático. |
| `backend/convert_images.py` | Utilidad para convertir a WebP imágenes que se añadan a mano al repositorio. |
| `backend/products.json` | Catálogo editable: categorías, productos, precios y rutas de fotos. |
| `backend/config.json` | Configuración local con `adminToken` (**no se versiona**; se crea solo). |
| `backend/config.example.json` | Plantilla versionada de la configuración. |
| `backend/requirements.txt` | Dependencias del backend. |
| `catalog.json` | Copia estática del catálogo (la actualiza el backend en cada cambio). |
| `config.public.json` | Copia pública de los contactos, sin token (la actualiza el backend). |
| `assets/fondo-atardecer.webp` | Fondo de toda la web en una capa fija propia (`body::before`, sin `background-attachment: fixed` en la raíz): atardecer limpio con tinte rosado y suavizado. |
| `assets/top-*.webp`, `assets/blusa-coral-*.webp`, `assets/poncho-1.webp`, `assets/aretes-fantasmas-*.webp`, `assets/amigurumi-gato-*.webp` | Fotos reales de los productos en WebP (hasta 800 × 1000). |
| `assets/uploads/` | Imágenes subidas desde el panel, ya en WebP (no se versiona). |
| `assets/almas-slogan.webp` | Cartel de marca (sol tejido + Alma's); resultado final del héroe. |
| `assets/almas-bg.webp` | El mismo atardecer sin el logo: fondo estático del héroe. |
| `assets/logo-shape.png` | Silueta del sol y de la palabra; decide qué puntadas se tejen. |
| `assets/og-image.jpg`, `assets/favicon.svg`, `assets/apple-touch-icon.png` | Imagen para compartir e iconos. |
| `assets/fonts/` | Tipografías locales (funciona sin Google Fonts). |
| `robots.txt`, `sitemap.xml`, `site.webmanifest` | SEO e instalación en móvil. |

## 3. Catálogo y panel de administración

### 3.1 Acceder al panel

1. Arranca el backend (ver sección 1).
2. Abre <http://localhost:8000/admin.html>.
3. Pega el `adminToken` de `backend/config.json` y pulsa **Entrar**.

El token se guarda en `localStorage` de ese navegador. `admin.html` incluye `noindex`.

### 3.2 Qué puedes hacer desde el panel

- **Configuración:** WhatsApp (solo dígitos), teléfono visible, Instagram y mensaje por defecto. Al guardar se actualizan `config.public.json` y la web.
- **Productos:** elegir categoría, editar nombre, precio, moneda, etiqueta, tipo, descripción y fotos; añadir fotos subiéndolas o pegando una ruta `assets/...`; eliminar productos.
- **Añadir producto:** crear uno nuevo con varias fotos a la vez.
- **Categorías:** crear una categoría nueva con nombre y aviso opcional.
- **Subir imagen suelta:** obtener la ruta de una imagen para usarla luego.

### 3.3 Datos y API

- **Almacenamiento:** `backend/products.json` y `backend/config.json` (JSON con escritura atómica; sin base de datos).
- **Sincronización estática:** cada cambio en productos o configuración reescribe `catalog.json` y `config.public.json` en la raíz. Si haces el cambio en local y haces `git push`, GitHub Pages queda actualizado.
- **Subidas:** las imágenes se validan con Pillow, se redimensionan (máximo 1600 px por lado), se convierten a WebP optimizado (calidad 80, método 6) y se guardan en `assets/uploads/`. Si añades una imagen a mano al repositorio, conviértela con `python backend/convert_images.py --dir assets --replace` (o pasando archivos sueltos) y actualiza las rutas en `backend/products.json` y `catalog.json`.
- **Endpoints principales:**
  - `GET /api/health`, `GET /api/config`, `GET /api/products`, `GET /api/products/{categoria}`
  - `PUT /api/config` · protegido con `Authorization: Bearer <token>`
  - `POST /api/products/{categoria}` · `PUT /api/products/{categoria}/{id}` · `DELETE /api/products/{categoria}/{id}`
  - `POST /api/categories` · `POST /api/upload` · `GET /api/admin/verify`
- **Rutas internas bloqueadas:** `/backend/*` y archivos ocultos (`.git`, `.gitignore`…) devuelven 404 aunque el backend sirva la raíz del repo, para no exponer `config.json` ni `products.json`.
- **Variables de entorno:**
  - `ALMAS_ADMIN_TOKEN`: token del panel (tiene prioridad sobre `config.json`). Recomendado en producción.
  - `ALMAS_CORS_ORIGINS`: orígenes permitidos separados por coma. Por defecto `*`.

### 3.4 Fotos actuales

- **Blusas → Top (14 USD):** `top-1.webp` (espejo con top rosa), `top-2.webp` (detalle del top rosa) y `top-3.webp` (Malecón, top borgoña).
- **Blusas → Blusa de coral (20 USD):** `blusa-coral-1.webp`, `blusa-coral-2.webp`, `blusa-coral-3.webp` (turquesa).
- **Blusas → Ponchos (11 USD):** `poncho-1.webp` (el ponchito naranja, foto actualizada).
- **Aretes → Fantasmitas (2 USD):** `aretes-fantasmas-1.webp`.
- **Amigurumis → Gato negro (8 USD):** `amigurumi-gato-1.webp` … `amigurumi-gato-5.webp`, con el aviso de que las fotos son ejemplos de encargos.

Todas las piezas se anuncian como **trabajos por encargo** (barra superior, héroe, sección de colección, descripciones de producto y JSON-LD). Las fotos se pueden cambiar o añadir desde el panel de administración y se sirven en WebP para cargar más rápido. El fondo del sitio vive en una capa fija propia con `transform: translateZ(0)` y `100lvh` en lugar de `background-attachment: fixed`, para que el navegador móvil no lo repinte ni lo redimensione al hacer scroll.

### 3.5 Contacto

El fallback sin JavaScript está en `index.html` (enlaces `data-wa-link` / `data-ig-link` y textos del pie). Si algún día sirves la web sin backend ni `config.public.json`, actualiza también esos valores y el `CONFIG` de `script.js`:

```js
const CONFIG = {
  whatsapp: "5356386070",       // 53 + número, sin + ni espacios
  phoneDisplay: "+53 5638 6070",
  instagram: "ranalauraoliva",
  defaultMessage: "Hola, vengo desde la web de Alma's. Me gustaría hacer un pedido.",
};
```

## 4. Publicar

### GitHub Pages (web pública, sin backend)

Ya está activo en este repositorio (rama `main`, raíz). Cada `git push` a `main` republica la web. El catálogo y los contactos se leen de `catalog.json` y `config.public.json`; el panel de administración no funciona ahí.

> Si cambias productos o contactos con el backend en local, haz `git add catalog.json config.public.json` y `git push` para que GitHub Pages los recoja. No subas `backend/config.json` (está en `.gitignore`).

### Backend en un servidor (todo junto)

Cualquier host con Python (Railway, Render, Fly.io, VPS…):

```bash
pip install -r backend/requirements.txt
ALMAS_ADMIN_TOKEN="tu-token-largo" uvicorn backend.main:app --host 0.0.0.0 --port $PORT
```

El backend sirve la web y la API en el mismo dominio. Define un disco persistente para `backend/products.json`, `backend/config.json` y `assets/uploads/` si quieres conservar los cambios entre despliegues.

### Backend separado (API en otro dominio)

- En el servicio de Python, define `ALMAS_CORS_ORIGINS=https://reyesxtech.github.io,https://tudominio.com`.
- En `index.html` y `admin.html`, antes de cargar `script.js` / `admin.js`, añade:

  ```html
  <script>window.ALMAS_API_BASE = "https://tu-api.ejemplo.com";</script>
  ```

  (En el panel también puedes escribir la URL de la API en el campo “URL de la API”.)
- Las fotos subidas viven en el servidor del backend: `catalog.json` guardará rutas `assets/uploads/...` que la web estática no verá salvo que uses la URL completa de la API o subas las fotos al repositorio.

### Dominio propio

La web está publicada en `https://reyesxtech.github.io/almas/`. Si conectas un dominio propio, sustituye esa URL por la nueva en `index.html` (`canonical`, `og:url`, `og:image`, `twitter:image`, `hreflang`, JSON-LD), `robots.txt` y `sitemap.xml`. Después añade el dominio en GitHub → Settings → Pages → Custom domain y activa “Enforce HTTPS”.

## 5. SEO implementado

- Título y meta description con intención comercial y ubicación.
- `canonical`, `hreflang` y `lang="es-CU"`.
- Open Graph y Twitter Card con imagen 1200 × 630.
- Datos estructurados JSON-LD:
  - `Store` (negocio local: dirección, teléfono, horarios, monedas, pagos).
  - `ItemList` con los 5 productos reales y sus `Offer` (precio, moneda, disponibilidad).
  - `FAQPage` con las 6 preguntas visibles.
- Un solo `h1`, jerarquía de `h2`/`h3`, enlaces internos descriptivos.
- `alt` en todas las imágenes, `loading="lazy"` y dimensiones declaradas.
- HTML semántico, navegación accesible, carruseles con botones y teclado, `skip-link`, foco visible y `prefers-reduced-motion`.
- Fuentes autoalojadas y precargadas; CSS/JS locales y ligeros.
- `robots.txt`, `sitemap.xml` con imágenes reales y `site.webmanifest`.
- Al cambiar productos, recuerda actualizar el JSON-LD y `sitemap.xml` en `index.html` (el catálogo visible ya se actualiza solo desde la API o `catalog.json`).

## 6. Estrategia de marketing y conversión

### Lo que ya está aplicado en la web

- Propuesta de valor clara arriba del pliegue: “Piezas que se sienten como un abrazo”.
- CTAs visibles: colección, WhatsApp y pedido directo desde cada producto.
- Sección de amigurumis con aviso honesto: “Las fotos son ejemplos de encargos”.
- Reduce la fricción: formulario que abre WhatsApp con el mensaje escrito.
- Microcopy de confianza: respuesta en menos de 24 h, pago local, garantía de ajuste.
- FAQ que resuelve objeciones (plazos, tallas, colores disponibles, cuidado, pago).
- Botón flotante de WhatsApp en móvil.
- Carruseles con varias fotos por pieza y secciones por categoría.
- Enfoque regalo: aretes y amigurumis.

### Acciones de marketing recomendadas

1. **Contenido constante en Instagram/TikTok:** 3–5 publicaciones por semana. Mezcla proceso (así se teje), antes/después, clientas reales, errores y aprendizajes, y producto disponible.
2. **Reels con historia:** “de ovillo a top”, “elige el color conmigo”. El proceso artesanal es el mayor diferenciador.
3. **WhatsApp Business:** catálogo, respuestas rápidas, etiquetas de clientas, mensaje de ausencia y estados con novedades.
4. **Prueba social:** pide foto y reseña al entregar; publica con permiso. Un testimonio real vende más que cualquier claim. (La web ya no tiene testimonios inventados: añádelos solo cuando sean reales.)
5. **Ofertas por temporada:** Día de las Madres, San Valentín, Navidad, baby showers, graduaciones y “vuelta a clases”.
6. **Packs:** top + aretes, gato + fantasmitas, set de regalo. Suben el ticket medio.
7. **Programa de referidos:** 10 % para quien recomienda y 10 % para la nueva clienta.
8. **Colaboraciones:** cafeterías, floristerías, boutiques de bebés, fotógrafas y ferias locales. Intercambio de contenido o comisión.
9. **Google Business Profile:** publica fotos y novedades; aparece en búsquedas “tejidos cerca de mí”.
10. **Email/WhatsApp Club Alma's:** lista para avisar de nuevas colecciones y cupos antes que nadie.
11. **Publicidad:** empieza con 5–10 USD/día en Instagram/Facebook, radio local y público similar a tus clientas. Mide clics a WhatsApp, no solo “me gusta”.
12. **Turismo:** si vendes a visitantes, añade precios en USD, envíos internacionales y una versión en inglés.

### Plan 30 / 60 / 90 días

**Días 1–7**

- Revisar precios y fotos, cambiar el `adminToken` y publicar.
- Cambiar el `adminToken` y publicar.
- Verificar en Google Search Console y crear/optimizar Google Business Profile.
- Actualizar bio de Instagram y WhatsApp Business.

**Días 8–30**

- Publicar 3 Reels/semana y 2 historias diarias.
- Conseguir 5 reseñas reales.
- Lanzar catálogo de WhatsApp y una oferta de temporada.
- Escribir 2 artículos (ver ideas abajo).

**Días 31–60**

- Colaborar con 2 negocios locales.
- Participar en una feria o pop-up.
- Crear el Club Alma's y captar suscriptoras.
- Revisar PageSpeed y corregir lo que frene la carga.

**Días 61–90**

- Probar anuncios con presupuesto pequeño.
- Lanzar packs y programa de referidos.
- Medir conversión, ticket medio y recompra.
- Duplicar lo que funcione; eliminar lo que no.

### Ideas de contenido con SEO

1. “Cómo cuidar una prenda tejida a mano para que dure años”.
2. “5 regalos hechos a mano para un bebé en Cuba”.
3. “Detrás de una pieza: horas de trabajo y por qué vale lo que cuesta”.
4. “Ideas de regalo tejidas a mano para esta temporada”.
5. “Cómo combinar un crochet top en 4 looks”.
6. “Amigurumis personalizados: ideas, tamaños y precios”.

Cada artículo debe enlazar a la colección y a WhatsApp, y responder una duda real de clientas.

## 7. Medición

- Instala una analítica ligera y respetuosa (Plausible, Umami o GA4) solo si vas a usarla.
- Mide eventos: clic en WhatsApp, clic en producto, envío del formulario, clic en Instagram.
- Revisa cada mes: visitas, clics a WhatsApp, pedidos, ticket medio, tiempo de respuesta y recompra.
- Pregunta siempre “¿cómo nos encontraste?” al cerrar un pedido: es la forma más barata de saber qué canal funciona.

## 8. Notas legales y de honestidad

- No publiques reseñas inventadas ni cifras de ventas que no puedas demostrar.
- Si añades analítica, cookies o publicidad, necesitas aviso de privacidad y consentimiento cuando corresponda.
- Define por escrito condiciones de envío, devolución y piezas personalizadas.
- Los precios, plazos y condiciones de pago deben reflejar tu operativa real.

## 9. Mantenimiento

- Revisa enlaces de WhatsApp e Instagram una vez al mes.
- Actualiza el catálogo desde el panel y haz `git push` para reflejar los cambios en GitHub Pages.
- Renueva fotos cada temporada (desde el panel, sin tocar código).
- Mantén el sitemap y `lastmod` al día.
- Haz copia de seguridad de `backend/products.json`, `backend/config.json` y `assets/uploads/` antes de cada cambio grande.

---

Hecho con hilo y tiempo. Si algo no encaja, se ajusta.
