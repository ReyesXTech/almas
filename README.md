# Alma's

**Live site:** <https://reyesxtech.github.io/almas/>

Static, dependency-free storefront website for **Alma's**, a handmade knitwear studio in Havana, Cuba. The page content is in Spanish because it targets local customers; the codebase is plain HTML, CSS and vanilla JavaScript with no build step.

## English overview

- **Purpose:** showcase hand-knitted cardigans, scarves, blankets, amigurumi and bags made to order, and route orders to WhatsApp.
- **Stack:** HTML5, modern CSS and vanilla JavaScript. No frameworks, no bundler, no runtime dependencies.
- **Features:** responsive layout, collection filters, scroll-reveal animations, FAQ accordion, order form that pre-fills a WhatsApp message, self-hosted fonts, and technical SEO (canonical, hreflang, Open Graph, Twitter Card, JSON-LD for `Store`, `ItemList` and `FAQPage`, plus `robots.txt`, `sitemap.xml` and `site.webmanifest`).
- **Hosting:** GitHub Pages, published from the `main` branch root.
- **Project structure:** `index.html` (content, metadata, structured data), `styles.css` (design and responsive rules), `script.js` (contact config and interactions), `assets/` (illustrations, fonts, icons, social image).
- **Before going live:** prices, testimonials and shipping terms are still example values. Replace them with the real business details before promoting the site.
- **Brand assets:** the knitted sunset poster is `assets/almas-slogan.jpg`. The hero keeps the sky static (`assets/almas-bg.jpg`, the same photo without the logo) and knits only the sun and the word "Alma's" on top of it, using a silhouette mask (`assets/logo-shape.png`). The animation replays every time the poster re-enters the viewport.
- **Pending visuals:** the second real product photo is intentionally kept out of this repository (see `.gitignore`) and will be used later to upgrade the catalog images.
- **Detailed guide:** the complete customization, SEO, marketing and maintenance documentation remains in Spanish below.

---

# Guía en español — Alma's

Sitio estático, sin frameworks ni build, pensado para vender piezas tejidas por encargo desde La Habana (Cuba). Incluye catálogo, proceso, testimonios, preguntas frecuentes, formulario que arma el mensaje de WhatsApp y SEO técnico listo para publicar.

---

## 1. Cómo verla

Desde la carpeta `tejidos-web`:

```bash
python3 -m http.server 8080
```

Abre <http://localhost:8080>. También puedes abrir `index.html` directamente, aunque conviene usar el servidor local para probar rutas y enlaces.

## 2. Archivos

| Archivo | Para qué sirve |
| --- | --- |
| `index.html` | Contenido, metadatos SEO y datos estructurados (JSON-LD). |
| `styles.css` | Diseño completo, responsive y accesible. |
| `script.js` | **Configuración de contacto**, menú, filtros, animaciones y formulario. |
| `assets/*.svg` | Ilustraciones originales de marca (héroe y productos). |
| `assets/*.png` | Versiones PNG para redes sociales, schema y sitemap. |
| `assets/fonts/` | Tipografías locales (funciona sin Google Fonts). |
| `assets/og-image.jpg` | Imagen para compartir en WhatsApp, Facebook, LinkedIn, etc. |
| `assets/almas-slogan.jpg` | Cartel de marca (sol tejido + Alma's); es el resultado final del héroe. |
| `assets/almas-bg.jpg` | El mismo atardecer sin el logo: es el fondo estático del héroe. |
| `assets/logo-shape.png` | Silueta del sol y de la palabra; decide qué puntadas se tejen. |
| `robots.txt`, `sitemap.xml` | Indexación en buscadores. |
| `site.webmanifest` | Icono y datos al instalar en el móvil. |

## 3. Personalización obligatoria (10 minutos)

### 3.1 Contacto

Abre `script.js` y cambia el bloque `CONFIG`:

```js
const CONFIG = {
  whatsapp: "5356386070",       // 53 + número, sin + ni espacios
  phoneDisplay: "+53 5638 6070",
  instagram: "ranalauraoliva",
  defaultMessage: "Hola, vengo desde la web de Alma's. Me gustaría hacer un pedido.",
};
```

Todos los botones de WhatsApp e Instagram se actualizan solos, incluido el texto visible del pie de página.

> Los enlaces del HTML llevan el número y el usuario de respaldo para funcionar sin JavaScript. Al cambiar `CONFIG`, el JS los sobrescribe; si quieres que el respaldo también quede actualizado (por ejemplo, para navegación sin JS), busca y reemplaza `5356386070` y `ranalauraoliva` en `index.html`.

Después actualiza también estos datos “fijos” en `index.html`:

- `telephone` dentro del JSON-LD (`Store`).
- `sameAs` con la URL real de Instagram.
- `addressLocality`, `addressRegion` y `addressCountry` si cambias de ciudad/país.
- El texto del pie de página (“La Habana, Cuba”) y la franja superior.

### 3.2 Dominio

La web está publicada con GitHub Pages en `https://reyesxtech.github.io/almas/`, y todas las URL absolutas de `index.html`, `robots.txt` y `sitemap.xml` ya apuntan ahí.

Si conectas un dominio propio (por ejemplo `tudominio.com`), sustituye `https://reyesxtech.github.io/almas/` por `https://tudominio.com/` en:

- `index.html`: `canonical`, `og:url`, `og:image`, `twitter:image`, `hreflang` y todos los `@id`/URL del JSON-LD.
- `robots.txt`: línea `Sitemap`.
- `sitemap.xml`: `<loc>` y las URL de imágenes.

Después añade el dominio personalizado en GitHub → Settings → Pages → Custom domain y activa “Enforce HTTPS”.

### 3.3 Precios, productos y envíos

- Los precios están en **USD** (referencia para Cuba) y se muestran como “desde” cuando el precio varía por talla o lana.
- Cambia precios en las tarjetas de `index.html` y en el JSON-LD (`offers.price` y `priceCurrency`).
- Si prefieres CUP, cambia `priceCurrency` a `CUP` y ajusta los importes.
- Revisa las respuestas de la FAQ y la línea de pago (`Transfermóvil, efectivo o transferencia`) según tu operativa real.
- La web no procesa pagos: el pedido se cierra por WhatsApp. Es lo más práctico para Cuba y reduce fricción.

### 3.4 Fotos reales (muy recomendado)

Ahora mismo las imágenes son ilustraciones vectoriales de marca. Para vender, **reemplázalas por fotos reales de tus piezas**: generan más confianza y mejoran el SEO de imágenes.

1. Fotografía cada pieza con luz natural, fondo limpio (lino, madera, pared clara) y formato vertical 4:5.
2. Exporta en WebP o JPG, 1200 × 1500 px, menos de 250 KB.
3. Guarda como `assets/cardigan.webp`, `assets/bufanda.webp`, etc.
4. En `index.html`, cambia el `src` de cada `<img>` y su `alt` descriptivo.
5. Actualiza también las imágenes del JSON-LD (`.png`) y de `sitemap.xml`, o sube las fotos con los mismos nombres para no tocar código.

Alt text recomendado (ejemplo): `Cardigan Nube tejido a mano en lana merino color crema con botones de madera, visto de frente`.

### 3.5 Testimonios y prueba social

Los tres testimonios actuales son de ejemplo. **Sustitúyelos por reseñas reales** (con permiso de la clienta) o elimina la sección si aún no tienes. No inventes valoraciones: además de ser deshonesto, Google puede penalizar el uso de `aggregateRating` falso.

Cuando tengas reseñas reales, puedes añadir `Review`/`aggregateRating` al JSON-LD de cada producto.

### 3.6 Garantía, plazos y devoluciones

- La garantía de ajuste ya está en la sección de contacto. Ajústala a tu política real.
- Añade una página de “Envíos y devoluciones” cuando definas condiciones (plazo, agencia, quién paga el envío, piezas personalizadas).
- Si vas a usar analítica o anuncios, añade una página de privacidad.

## 4. Publicar

El sitio es 100 % estático: no necesita servidor Node, base de datos ni build.

### Opción rápida: Netlify Drop

1. Entra en <https://app.netlify.com/drop>.
2. Arrastra la carpeta `tejidos-web`.
3. Conecta tu dominio en “Domain settings” y activa HTTPS.

### Otras opciones

- **Vercel:** `npx vercel` dentro de la carpeta y sigue las instrucciones.
- **Cloudflare Pages:** “Direct upload” de la carpeta.
- **GitHub Pages:** ya está activado en este repositorio (rama `main`, carpeta raíz). Cada `git push` a `main` republica el sitio automáticamente.
- **Hosting tradicional (Cuba):** sube `index.html`, `styles.css`, `script.js`, `assets/`, `robots.txt`, `sitemap.xml` y `site.webmanifest` a `public_html`.

Consejos para Cuba:

- Evita depender de Google Fonts (ya están autoalojadas) y de librerías externas.
- Prueba la web con datos móviles lentos; las ilustraciones SVG pesan poco y las fotos deben ir optimizadas.
- WhatsApp es el canal principal: el formulario y los botones abren `wa.me` con el mensaje listo.
- Si vendes a turistas, considera una versión en inglés (`/en/`) más adelante.

## 5. SEO implementado

### En la página

- Título y meta description con intención comercial y ubicación.
- `canonical`, `hreflang` y `lang="es-CU"`.
- Open Graph y Twitter Card con imagen 1200 × 630.
- Datos estructurados JSON-LD:
  - `Store` (negocio local: dirección, teléfono, horarios, monedas, pagos).
  - `ItemList` con 5 `Product` y sus `Offer` (precio, moneda, disponibilidad).
  - `FAQPage` con las 6 preguntas visibles.
- Un solo `h1`, jerarquía de `h2`/`h3`, enlaces internos descriptivos.
- `alt` en todas las imágenes, `loading="lazy"` y dimensiones declaradas.
- HTML semántico, navegación accesible, `skip-link`, foco visible y `prefers-reduced-motion`.
- Fuentes autoalojadas y precargadas; CSS/JS locales y ligeros.
- `robots.txt`, `sitemap.xml` con imágenes y `site.webmanifest`.

### Después de publicar

1. Verifica el dominio en **Google Search Console** y envía `sitemap.xml`.
2. Haz lo mismo en **Bing Webmaster Tools**.
3. Crea/optimiza tu **Perfil de Empresa en Google** si haces entregas o recibes clientes en un punto físico. Usa el mismo nombre, teléfono y dirección que la web (NAP consistente).
4. Pide reseñas a clientas reales y responde todas.
5. Comprueba las vistas previas sociales con Facebook Sharing Debugger y el validador de Twitter/X.
6. Pasa la página por **Rich Results Test** (productos y FAQ) y por **PageSpeed Insights**.
7. Añade el enlace a la web en la biografía de Instagram, WhatsApp Business y marketplaces.
8. Consigue enlaces locales: directorios de artesanos, ferias, cafeterías, boutiques, prensa local y colaboraciones.
9. Actualiza `lastmod` del sitemap cuando cambies contenido relevante.

### Palabras clave objetivo

| Intención | Ejemplos |
| --- | --- |
| Comercial local | `tejidos a mano Cuba`, `cardigan tejido a mano La Habana`, `crochet por encargo Cuba` |
| Producto | `bufanda de lana tejida a mano`, `manta de bebé tejida`, `amigurumi personalizado Cuba` |
| Regalo | `regalos hechos a mano La Habana`, `regalo personalizado tejido` |
| Informacional | `cómo cuidar una prenda tejida`, `qué lana usar en Cuba`, `ideas de amigurumis` |

Úsalas con naturalidad en títulos, textos, alt y contenido; evita repetirlas en exceso.

## 6. Estrategia de marketing y conversión

### Lo que ya está aplicado en la web

- Propuesta de valor clara arriba del pliegue: “Piezas que se sienten como un abrazo”.
- CTAs visibles: colección, WhatsApp y pedido directo desde cada producto.
- Prueba social (testimonios + estrellas).
- Escasez honesta: “Cupos limitados cada mes”.
- Reduce la fricción: formulario que abre WhatsApp con el mensaje escrito.
- Microcopy de confianza: respuesta en menos de 24 h, pago local, garantía de ajuste.
- FAQ que resuelve objeciones (plazos, tallas, envíos, cuidado, pago).
- Botón flotante de WhatsApp en móvil.
- Filtros de colección para que la visita sea interactiva.
- Enfoque regalo: empaque cuidado y piezas para bebés/amigurumis.

### Acciones de marketing recomendadas

1. **Contenido constante en Instagram/TikTok:** 3–5 publicaciones por semana. Mezcla proceso (así se teje), antes/después, clientas reales, errores y aprendizajes, y producto disponible.
2. **Reels con historia:** “40 horas para esta manta”, “de ovillo a cardigan”, “elige el color conmigo”. El proceso artesanal es el mayor diferenciador.
3. **WhatsApp Business:** catálogo, respuestas rápidas, etiquetas de clientas, mensaje de ausencia y estados con novedades.
4. **Prueba social:** pide foto y reseña al entregar; publica con permiso. Un testimonio real vende más que cualquier claim.
5. **Ofertas por temporada:** Día de las Madres, San Valentín, Navidad, baby showers, graduaciones y “vuelta a clases”.
6. **Packs:** cardigan + bufanda, manta + osito, set de bebé. Suben el ticket medio.
7. **Programa de referidos:** 10 % para quien recomienda y 10 % para la nueva clienta.
8. **Colaboraciones:** cafeterías, floristerías, boutiques de bebés, fotógrafas y ferias locales. Intercambio de contenido o comisión.
9. **Google Business Profile:** publica fotos y novedades; aparece en búsquedas “tejidos cerca de mí”.
10. **Email/WhatsApp Club Alma's:** lista para avisar de nuevas colecciones y cupos antes que nadie.
11. **Publicidad:** empieza con 5–10 USD/día en Instagram/Facebook, radio local y público similar a tus clientas. Mide clics a WhatsApp, no solo “me gusta”.
12. **Turismo:** si vendes a visitantes, añade precios en USD, envíos internacionales y una versión en inglés.

### Plan 30 / 60 / 90 días

**Días 1–7**

- Cambiar contacto, dominio, precios y fotos reales.
- Publicar y verificar en Google Search Console.
- Crear/optimizar Google Business Profile.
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
3. “Detrás de una manta: 40 horas de trabajo y por qué vale lo que cuesta”.
4. “Qué lana elegir según el clima: merino, algodón o bambú”.
5. “Cómo combinar un cardigan oversize en 4 looks”.
6. “Amigurumis personalizados: ideas, tamaños y precios”.

Cada artículo debe enlazar a la colección y a WhatsApp, y responder una duda real de clientas.

## 7. Medición

- Instala una analítica ligera y respetuosa (Plausible, Umami o GA4) solo si vas a usarla.
- Mide eventos: clic en WhatsApp, clic en producto, envío del formulario, clic en Instagram.
- Revisa cada mes: visitas, clics a WhatsApp, pedidos, ticket medio, tiempo de respuesta y recompra.
- Pregunta siempre “¿cómo nos encontraste?” al cerrar un pedido: es la forma más barata de saber qué canal funciona.

## 8. Notas legales y de honestidad

- Los testimonios, precios y plazos son de ejemplo hasta que los reemplaces por los reales.
- No publiques reseñas inventadas ni cifras de ventas que no puedas demostrar.
- Si añades analítica, cookies o publicidad, necesitas aviso de privacidad y consentimiento cuando corresponda.
- Define por escrito condiciones de envío, devolución y piezas personalizadas.
- Las ilustraciones son originales y libres de regalías dentro de este proyecto; puedes reemplazarlas por fotos propias.

## 9. Mantenimiento

- Revisa enlaces de WhatsApp y email una vez al mes.
- Actualiza la colección cuando vendas una pieza (o marca “agotado”).
- Renueva testimonios y fotos cada temporada.
- Mantén el sitemap y `lastmod` al día.
- Haz copia de seguridad de la carpeta antes de cada cambio grande.

---

Hecho con hilo y tiempo. Si algo no encaja, se ajusta.
