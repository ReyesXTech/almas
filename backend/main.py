"""Alma's API — backend FastAPI con SQLite.

Sirve el sitio estático (index.html, styles.css, script.js, admin.html y
assets/) y expone la API que usa el panel de administración para gestionar
categorías, productos, fotos y datos de contacto. Los datos viven en SQLite
(`backend/almas.db`, configurable con ALMAS_DB_FILE) y tras cada cambio se
reescriben `catalog.json` y `config.public.json` en la raíz como respaldo
estático para GitHub Pages.

Ejecutar desde la raíz del repositorio:
    uvicorn backend.main:app --reload --port 8000

o desde la carpeta backend/:
    uvicorn main:app --reload --port 8000

Variables de entorno opcionales:
    ALMAS_ADMIN_TOKEN     Token del panel de administración (tiene prioridad
                          sobre adminToken en config.json).
    ALMAS_DB_FILE         Ruta alternativa del archivo SQLite.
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

try:
    import backend.database as db
    from backend.database import Conflict, InvalidInput, NotFound
except ImportError:  # Ejecutando desde dentro de backend/
    import database as db
    from database import Conflict, InvalidInput, NotFound

BASE_DIR = Path(__file__).resolve().parent
ROOT_DIR = BASE_DIR.parent
CONFIG_FILE = BASE_DIR / "config.json"
CONFIG_EXAMPLE = BASE_DIR / "config.example.json"
ASSETS_DIR = ROOT_DIR / "assets"
UPLOAD_DIR = ASSETS_DIR / "uploads"
UPLOAD_URL_PREFIX = "assets/uploads/"

PLACEHOLDER_TOKEN = "cambia-esto-por-un-token-secreto-largo"
MAX_UPLOAD_BYTES = 12 * 1024 * 1024
MAX_IMAGE_SIDE = 1600
WEBP_QUALITY = 80
ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,59}$")
IMAGE_PATH_RE = re.compile(r"^assets/[A-Za-z0-9._/-]+$")


# --------------------------------------------------------------------------
# Configuración local (solo token de administrador)
# --------------------------------------------------------------------------
def read_json(path: Path) -> dict:
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def write_json(path: Path, data: dict) -> None:
    tmp = path.with_name(f"{path.name}.{os.getpid()}.tmp")
    with tmp.open("w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")
    os.replace(tmp, path)


def ensure_config() -> dict:
    if not CONFIG_FILE.exists():
        write_json(CONFIG_FILE, read_json(CONFIG_EXAMPLE))
    return read_json(CONFIG_FILE)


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


def sync_config_file(settings: dict) -> None:
    """Mantiene los datos de contacto en config.json sin tocar el token."""
    config = ensure_config()
    changed = False
    for key in db.SETTING_KEYS:
        if key in settings and config.get(key) != settings[key]:
            config[key] = settings[key]
            changed = True
    if changed:
        write_json(CONFIG_FILE, config)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ensure_config()
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    db.init_db()
    if not os.environ.get("ALMAS_ADMIN_TOKEN") and ensure_config().get("adminToken") == PLACEHOLDER_TOKEN:
        print(
            "[Alma's] Aviso: adminToken sigue con el valor de ejemplo. "
            "Cámbialo en backend/config.json o define ALMAS_ADMIN_TOKEN."
        )
    yield


origins_env = os.environ.get("ALMAS_CORS_ORIGINS", "*").strip()
ALLOW_ORIGINS = ["*"] if origins_env == "*" else [o.strip() for o in origins_env.split(",") if o.strip()]

app = FastAPI(title="Alma's API", version="2.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOW_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------------------------------------------------
# Manejo de errores de la capa de datos
# --------------------------------------------------------------------------
@app.exception_handler(NotFound)
async def _not_found(_request, exc: NotFound):
    return JSONResponse({"detail": str(exc)}, status_code=404)


@app.exception_handler(Conflict)
async def _conflict(_request, exc: Conflict):
    return JSONResponse({"detail": str(exc)}, status_code=409)


@app.exception_handler(InvalidInput)
async def _invalid(_request, exc: InvalidInput):
    return JSONResponse({"detail": str(exc)}, status_code=422)


# --------------------------------------------------------------------------
# Validadores
# --------------------------------------------------------------------------
def validate_image_path(value: str) -> str:
    value = value.strip()
    if ".." in value or not (IMAGE_PATH_RE.match(value) or re.match(r"^https?://\S+$", value)):
        raise ValueError("Ruta de imagen no válida (usa assets/... o una URL http/https)")
    return value


def validate_id(value: Optional[str]) -> Optional[str]:
    if value is None or not str(value).strip():
        return None
    value = str(value).strip().lower()
    if not ID_RE.match(value):
        raise ValueError("El id solo admite minúsculas, números y guiones")
    return value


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
    imageAlts: list[str] = Field(default_factory=list, max_length=20)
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

    @field_validator("imageAlts")
    @classmethod
    def _image_alts(cls, values: list[str]) -> list[str]:
        return [value.strip()[:180] for value in values]

    @field_validator("badge")
    @classmethod
    def _badge(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        value = value.strip()
        return value or None


class NewProduct(ProductFields):
    id: Optional[str] = Field(default=None, max_length=60)

    @field_validator("id")
    @classmethod
    def _id(cls, value: Optional[str]) -> Optional[str]:
        return validate_id(value)


class ProductUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    price: Optional[float] = Field(default=None, ge=0, le=100000)
    currency: Optional[str] = Field(default=None, min_length=3, max_length=3)
    description: Optional[str] = Field(default=None, max_length=800)
    images: Optional[list[str]] = Field(default=None, max_length=20)
    imageAlts: Optional[list[str]] = Field(default=None, max_length=20)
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

    @field_validator("imageAlts")
    @classmethod
    def _image_alts(cls, values: Optional[list[str]]) -> Optional[list[str]]:
        if values is None:
            return None
        return [value.strip()[:180] for value in values]

    @field_validator("badge")
    @classmethod
    def _badge(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        value = value.strip()
        return value or None


class NewCategory(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    id: Optional[str] = Field(default=None, max_length=60)
    name: str = Field(min_length=1, max_length=80)
    disclaimer: Optional[str] = Field(default=None, max_length=300)

    @field_validator("id")
    @classmethod
    def _id(cls, value: Optional[str]) -> Optional[str]:
        return validate_id(value)

    @field_validator("disclaimer")
    @classmethod
    def _disclaimer(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        value = value.strip()
        return value or None


class CategoryUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    disclaimer: Optional[str] = Field(default=None, max_length=300)

    @field_validator("disclaimer")
    @classmethod
    def _disclaimer(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        value = value.strip()
        return value or None


class ReorderPayload(BaseModel):
    ids: list[str] = Field(min_length=0, max_length=500)


# --------------------------------------------------------------------------
# Salud y configuración
# --------------------------------------------------------------------------
@app.get("/api/health")
def health() -> dict:
    return {"status": "ok", "storage": "sqlite"}


@app.get("/api/config")
def get_config() -> dict:
    return db.get_settings()


@app.put("/api/config", dependencies=[Depends(require_admin)])
def update_config(data: ConfigUpdate) -> dict:
    updates = {key: value for key, value in data.model_dump(exclude_unset=True).items() if value is not None}
    settings = db.update_settings(updates)
    sync_config_file(settings)
    return {"ok": True, "config": settings}


@app.get("/api/admin/verify", dependencies=[Depends(require_admin)])
def verify_admin() -> dict:
    return {"ok": True}


# --------------------------------------------------------------------------
# Catálogo (lectura pública)
# --------------------------------------------------------------------------
@app.get("/api/products")
def get_products() -> dict:
    return db.get_catalog()


@app.get("/api/products/{category_id}")
def get_category(category_id: str) -> dict:
    return db.get_category(category_id)


# --------------------------------------------------------------------------
# Categorías (administración)
# --------------------------------------------------------------------------
@app.put("/api/categories/order", dependencies=[Depends(require_admin)])
def reorder_categories(data: ReorderPayload) -> dict:
    return {"ok": True, "catalog": db.reorder_categories(data.ids)}


@app.post("/api/categories", dependencies=[Depends(require_admin)])
def create_category(data: NewCategory) -> dict:
    category = db.create_category(data.name, data.disclaimer, data.id)
    return {"ok": True, "category": category}


@app.put("/api/categories/{category_id}", dependencies=[Depends(require_admin)])
def update_category(category_id: str, data: CategoryUpdate) -> dict:
    updates = data.model_dump(exclude_unset=True)
    if "name" in updates and updates["name"] is None:
        raise HTTPException(status_code=422, detail="El nombre no puede ser null")
    category = db.update_category(category_id, updates)
    return {"ok": True, "category": category}


@app.delete("/api/categories/{category_id}", dependencies=[Depends(require_admin)])
def delete_category(category_id: str) -> dict:
    result = db.delete_category(category_id)
    return {"ok": True, **result}


# --------------------------------------------------------------------------
# Productos (administración)
# --------------------------------------------------------------------------
@app.put("/api/products/{category_id}/order", dependencies=[Depends(require_admin)])
def reorder_products(category_id: str, data: ReorderPayload) -> dict:
    category = db.reorder_products(category_id, data.ids)
    return {"ok": True, "category": category}


@app.post("/api/products/{category_id}", dependencies=[Depends(require_admin)])
def create_product(category_id: str, data: NewProduct) -> dict:
    product = db.create_product(category_id, data.model_dump())
    return {"ok": True, "product": product}


@app.put("/api/products/{category_id}/{product_id}", dependencies=[Depends(require_admin)])
def update_product(category_id: str, product_id: str, data: ProductUpdate) -> dict:
    updates = data.model_dump(exclude_unset=True)
    for key, value in updates.items():
        if value is None and key not in ("badge", "imageAlts"):
            raise HTTPException(status_code=422, detail=f"El campo '{key}' no puede ser null")
    product = db.update_product(category_id, product_id, updates)
    return {"ok": True, "product": product}


@app.delete("/api/products/{category_id}/{product_id}", dependencies=[Depends(require_admin)])
def delete_product(category_id: str, product_id: str) -> dict:
    return db.delete_product(category_id, product_id)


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
    if (
        path == "/backend"
        or path.startswith("/backend/")
        or any(part.startswith(".") for part in parts)
        or path.endswith(".db")
        or path.endswith(".db-wal")
        or path.endswith(".db-shm")
    ):
        return JSONResponse({"detail": "Not Found"}, status_code=404)
    return await call_next(request)


ASSETS_DIR.mkdir(parents=True, exist_ok=True)
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

app.mount("/assets", StaticFiles(directory=str(ASSETS_DIR)), name="assets")
app.mount("/", StaticFiles(directory=str(ROOT_DIR), html=True), name="site")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("backend.main:app", host="0.0.0.0", port=8000, reload=True)
