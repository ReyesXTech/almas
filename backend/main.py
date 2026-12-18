"""Alma's API — backend FastAPI del monorepo.

Sirve el sitio estático (index.html, styles.css, script.js, admin.html y
assets/) y expone una pequeña API para gestionar el catálogo de productos y
la configuración de contacto. Los datos viven en archivos JSON junto a este
archivo; no hace falta base de datos.

Ejecutar desde la raíz del repositorio:
    uvicorn backend.main:app --reload --port 8000

o desde la carpeta backend/:
    uvicorn main:app --reload --port 8000

Variables de entorno opcionales:
    ALMAS_ADMIN_TOKEN     Token del panel de administración (tiene prioridad
                          sobre adminToken en config.json).
    ALMAS_CORS_ORIGINS    Orígenes permitidos separados por comas
                          (por defecto "*", útil si el frontend vive en
                          GitHub Pages y la API en otro dominio).
"""

from __future__ import annotations

import io
import json
import os
import re
import secrets
import threading
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

from fastapi import Depends, FastAPI, File, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import BaseModel, ConfigDict, Field, field_validator

BASE_DIR = Path(__file__).resolve().parent
ROOT_DIR = BASE_DIR.parent
CONFIG_FILE = BASE_DIR / "config.json"
CONFIG_EXAMPLE = BASE_DIR / "config.example.json"
CONFIG_PUBLIC = ROOT_DIR / "config.public.json"
PRODUCTS_FILE = BASE_DIR / "products.json"
CATALOG_STATIC = ROOT_DIR / "catalog.json"
ASSETS_DIR = ROOT_DIR / "assets"
UPLOAD_DIR = ASSETS_DIR / "uploads"
UPLOAD_URL_PREFIX = "assets/uploads/"

PLACEHOLDER_TOKEN = "cambia-esto-por-un-token-secreto-largo"
MAX_UPLOAD_BYTES = 12 * 1024 * 1024
MAX_IMAGE_SIDE = 1600
WEBP_QUALITY = 80
ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,59}$")
IMAGE_PATH_RE = re.compile(r"^assets/[A-Za-z0-9._/-]+$")

_LOCK = threading.RLock()


# --------------------------------------------------------------------------
# Archivos JSON
# --------------------------------------------------------------------------
def read_json(path: Path) -> dict:
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def write_json(path: Path, data: dict) -> None:
    """Escritura atómica para no dejar archivos a medias si algo falla."""
    tmp = path.with_name(path.name + ".tmp")
    with tmp.open("w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")
    os.replace(tmp, path)


def ensure_config() -> dict:
    if not CONFIG_FILE.exists():
        write_json(CONFIG_FILE, read_json(CONFIG_EXAMPLE))
    return read_json(CONFIG_FILE)


def public_config(config: dict) -> dict:
    return {k: v for k, v in config.items() if k != "adminToken"}


def write_config(config: dict) -> None:
    write_json(CONFIG_FILE, config)
    # Copia pública sin token: la usa el frontend cuando se sirve estático
    # (por ejemplo en GitHub Pages, donde no hay backend).
    write_json(CONFIG_PUBLIC, public_config(config))


def read_products() -> dict:
    return read_json(PRODUCTS_FILE)


def write_products(data: dict) -> None:
    write_json(PRODUCTS_FILE, data)
    # Copia estática que consume la web cuando no hay API disponible.
    write_json(CATALOG_STATIC, data)


def admin_token() -> str:
    env_token = os.environ.get("ALMAS_ADMIN_TOKEN", "").strip()
    if env_token:
        return env_token
    return str(ensure_config().get("adminToken", ""))


async def require_admin(authorization: Optional[str] = Header(default=None)) -> None:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Token de administrador requerido")
    token = authorization.split(" ", 1)[1].strip()
    expected = admin_token()
    if not expected or not secrets.compare_digest(token, expected):
        raise HTTPException(status_code=403, detail="Token inválido")


# --------------------------------------------------------------------------
# Validadores
# --------------------------------------------------------------------------
def validate_image_path(value: str) -> str:
    value = value.strip()
    if ".." in value or not (IMAGE_PATH_RE.match(value) or re.match(r"^https?://\S+$", value)):
        raise ValueError("Ruta de imagen no válida (usa assets/... o una URL http/https)")
    return value


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ensure_config()
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    if not CATALOG_STATIC.exists() and PRODUCTS_FILE.exists():
        write_json(CATALOG_STATIC, read_products())
    if not CONFIG_PUBLIC.exists() and CONFIG_FILE.exists():
        write_json(CONFIG_PUBLIC, public_config(ensure_config()))
    if not os.environ.get("ALMAS_ADMIN_TOKEN") and ensure_config().get("adminToken") == PLACEHOLDER_TOKEN:
        print(
            "[Alma's] Aviso: adminToken sigue con el valor de ejemplo. "
            "Cámbialo en backend/config.json o define ALMAS_ADMIN_TOKEN."
        )
    yield


origins_env = os.environ.get("ALMAS_CORS_ORIGINS", "*").strip()
ALLOW_ORIGINS = ["*"] if origins_env == "*" else [o.strip() for o in origins_env.split(",") if o.strip()]

app = FastAPI(title="Alma's API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOW_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------------------------------------------------
# Modelos
# --------------------------------------------------------------------------
class ConfigUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    whatsapp: Optional[str] = Field(default=None, max_length=30)
    phoneDisplay: Optional[str] = Field(default=None, max_length=40)
    instagram: Optional[str] = Field(default=None, max_length=60)
    defaultMessage: Optional[str] = Field(default=None, max_length=400)

    @field_validator("whatsapp")
    @classmethod
    def _whatsapp(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        digits = re.sub(r"\D", "", value)
        if not 6 <= len(digits) <= 15:
            raise ValueError("El número de WhatsApp debe tener entre 6 y 15 dígitos")
        return digits

    @field_validator("instagram")
    @classmethod
    def _instagram(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        handle = value.lstrip("@").strip()
        if not re.fullmatch(r"[A-Za-z0-9._]{1,60}", handle):
            raise ValueError("Usuario de Instagram no válido")
        return handle


class ProductFields(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(min_length=1, max_length=120)
    price: float = Field(ge=0, le=100000)
    currency: str = Field(default="USD", min_length=3, max_length=3)
    description: str = Field(default="", max_length=800)
    images: list[str] = Field(default_factory=list, max_length=20)
    badge: Optional[str] = Field(default=None, max_length=40)
    category: str = Field(default="prendas", min_length=1, max_length=40)

    @field_validator("currency")
    @classmethod
    def _currency(cls, value: str) -> str:
        value = value.upper()
        if not re.fullmatch(r"[A-Z]{3}", value):
            raise ValueError("La moneda debe ser un código de 3 letras (por ejemplo USD)")
        return value

    @field_validator("images")
    @classmethod
    def _images(cls, values: list[str]) -> list[str]:
        return [validate_image_path(value) for value in values]

    @field_validator("badge")
    @classmethod
    def _badge(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        value = value.strip()
        return value or None


class NewProduct(ProductFields):
    id: str = Field(min_length=1, max_length=60)

    @field_validator("id")
    @classmethod
    def _id(cls, value: str) -> str:
        value = value.lower()
        if not ID_RE.match(value):
            raise ValueError("El id solo admite minúsculas, números y guiones")
        return value


class ProductUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    price: Optional[float] = Field(default=None, ge=0, le=100000)
    currency: Optional[str] = Field(default=None, min_length=3, max_length=3)
    description: Optional[str] = Field(default=None, max_length=800)
    images: Optional[list[str]] = Field(default=None, max_length=20)
    badge: Optional[str] = Field(default=None, max_length=40)
    category: Optional[str] = Field(default=None, min_length=1, max_length=40)

    @field_validator("currency")
    @classmethod
    def _currency(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        value = value.upper()
        if not re.fullmatch(r"[A-Z]{3}", value):
            raise ValueError("La moneda debe ser un código de 3 letras (por ejemplo USD)")
        return value

    @field_validator("images")
    @classmethod
    def _images(cls, values: Optional[list[str]]) -> Optional[list[str]]:
        if values is None:
            return None
        return [validate_image_path(value) for value in values]

    @field_validator("badge")
    @classmethod
    def _badge(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        value = value.strip()
        return value or None


class NewCategory(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    id: str = Field(min_length=1, max_length=60)
    name: str = Field(min_length=1, max_length=80)
    disclaimer: Optional[str] = Field(default=None, max_length=300)

    @field_validator("id")
    @classmethod
    def _id(cls, value: str) -> str:
        value = value.lower()
        if not ID_RE.match(value):
            raise ValueError("El id solo admite minúsculas, números y guiones")
        return value

    @field_validator("disclaimer")
    @classmethod
    def _disclaimer(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        value = value.strip()
        return value or None


def clean_price(value: float) -> float | int:
    """Guarda 14 en vez de 14.0 cuando el precio es entero."""
    number = float(value)
    return int(number) if number.is_integer() else number


def find_category(data: dict, category_id: str) -> dict:
    for cat in data.get("categories", []):
        if cat.get("id") == category_id:
            return cat
    raise HTTPException(status_code=404, detail="Categoría no encontrada")


def find_product(category: dict, product_id: str) -> dict:
    for product in category.get("products", []):
        if product.get("id") == product_id:
            return product
    raise HTTPException(status_code=404, detail="Producto no encontrado")


# --------------------------------------------------------------------------
# Salud y configuración
# --------------------------------------------------------------------------
@app.get("/api/health")
def health() -> dict:
    return {"status": "ok"}


@app.get("/api/config")
def get_config() -> dict:
    return public_config(ensure_config())


@app.put("/api/config", dependencies=[Depends(require_admin)])
def update_config(data: ConfigUpdate) -> dict:
    with _LOCK:
        config = ensure_config()
        for key, value in data.model_dump(exclude_unset=True).items():
            if value is None:
                continue
            config[key] = value
        write_config(config)
        return {"ok": True, "config": public_config(config)}


@app.get("/api/admin/verify", dependencies=[Depends(require_admin)])
def verify_admin() -> dict:
    return {"ok": True}


# --------------------------------------------------------------------------
# Productos
# --------------------------------------------------------------------------
@app.get("/api/products")
def get_products() -> dict:
    return read_products()


@app.get("/api/products/{category_id}")
def get_category(category_id: str) -> dict:
    return find_category(read_products(), category_id)


@app.post("/api/products/{category_id}", dependencies=[Depends(require_admin)])
def create_product(category_id: str, data: NewProduct) -> dict:
    with _LOCK:
        products_data = read_products()
        category = find_category(products_data, category_id)
        if any(p.get("id") == data.id for p in category.get("products", [])):
            raise HTTPException(status_code=409, detail="Ya existe un producto con ese id")
        product = data.model_dump()
        product["price"] = clean_price(product["price"])
        category.setdefault("products", []).append(product)
        write_products(products_data)
        return {"ok": True, "product": product}


@app.put("/api/products/{category_id}/{product_id}", dependencies=[Depends(require_admin)])
def update_product(category_id: str, product_id: str, data: ProductUpdate) -> dict:
    updates = data.model_dump(exclude_unset=True)
    # "badge" puede vaciarse con null o con cadena vacía; el resto no admite null.
    for key, value in updates.items():
        if value is None and key != "badge":
            raise HTTPException(status_code=422, detail=f"El campo '{key}' no puede ser null")
    with _LOCK:
        products_data = read_products()
        category = find_category(products_data, category_id)
        product = find_product(category, product_id)
        product.update(updates)
        if "price" in updates:
            product["price"] = clean_price(product["price"])
        write_products(products_data)
        return {"ok": True, "product": product}


@app.delete("/api/products/{category_id}/{product_id}", dependencies=[Depends(require_admin)])
def delete_product(category_id: str, product_id: str) -> dict:
    with _LOCK:
        products_data = read_products()
        category = find_category(products_data, category_id)
        before = len(category.get("products", []))
        category["products"] = [p for p in category.get("products", []) if p.get("id") != product_id]
        if len(category["products"]) == before:
            raise HTTPException(status_code=404, detail="Producto no encontrado")
        write_products(products_data)
        return {"ok": True}


@app.post("/api/categories", dependencies=[Depends(require_admin)])
def create_category(data: NewCategory) -> dict:
    with _LOCK:
        products_data = read_products()
        if any(cat.get("id") == data.id for cat in products_data.get("categories", [])):
            raise HTTPException(status_code=409, detail="Ya existe una categoría con ese id")
        category = {"id": data.id, "name": data.name, "products": []}
        if data.disclaimer:
            category = {"id": data.id, "name": data.name, "disclaimer": data.disclaimer, "products": []}
        products_data.setdefault("categories", []).append(category)
        write_products(products_data)
        return {"ok": True, "category": category}


# --------------------------------------------------------------------------
# Subida de imágenes
# --------------------------------------------------------------------------
def flatten_to_rgb(img: Image.Image) -> Image.Image:
    if img.mode == "RGB":
        return img
    if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
        rgba = img.convert("RGBA")
        background = Image.new("RGB", rgba.size, (255, 250, 242))
        background.paste(rgba, mask=rgba.split()[-1])
        return background
    return img.convert("RGB")


@app.post("/api/upload", dependencies=[Depends(require_admin)])
async def upload_image(file: UploadFile = File(...)) -> dict:
    if file.content_type and not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="El archivo debe ser una imagen")
    raw = await file.read(MAX_UPLOAD_BYTES + 1)
    if not raw:
        raise HTTPException(status_code=400, detail="El archivo está vacío")
    if len(raw) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="La imagen supera los 12 MB permitidos")
    try:
        with Image.open(io.BytesIO(raw)) as original:
            img = ImageOps.exif_transpose(original)
            img = flatten_to_rgb(img)
            img.thumbnail((MAX_IMAGE_SIDE, MAX_IMAGE_SIDE), Image.LANCZOS)
            UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
            # WebP pesa bastante menos que JPEG/PNG y acelera la carga en móvil.
            filename = f"{uuid.uuid4().hex}.webp"
            img.save(UPLOAD_DIR / filename, "WEBP", quality=WEBP_QUALITY, method=6)
    except (UnidentifiedImageError, OSError, ValueError):
        raise HTTPException(status_code=400, detail="No se pudo leer la imagen")
    return {"ok": True, "filename": filename, "path": f"{UPLOAD_URL_PREFIX}{filename}"}


# --------------------------------------------------------------------------
# Archivos internos y sitio estático
# --------------------------------------------------------------------------
@app.middleware("http")
async def block_internal_paths(request, call_next):
    path = request.url.path
    parts = [part for part in path.split("/") if part]
    if path == "/backend" or path.startswith("/backend/") or any(part.startswith(".") for part in parts):
        return JSONResponse({"detail": "Not Found"}, status_code=404)
    return await call_next(request)


ASSETS_DIR.mkdir(parents=True, exist_ok=True)
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

app.mount("/assets", StaticFiles(directory=str(ASSETS_DIR)), name="assets")
app.mount("/", StaticFiles(directory=str(ROOT_DIR), html=True), name="site")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("backend.main:app", host="0.0.0.0", port=8000, reload=True)
