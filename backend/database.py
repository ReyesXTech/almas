"""Capa de datos SQLite de Alma's.

La base de datos guarda categorías, productos, fotos (con su texto alternativo)
y la configuración de contacto. Además, tras cada cambio se reescriben las
copias estáticas de la raíz (`catalog.json` y `config.public.json`) para que
GitHub Pages u otro hosting estático siga funcionando sin backend.

Archivo por defecto: `backend/almas.db` (se crea solo y no se versiona).
"""

from __future__ import annotations

import json
import os
import re
import sqlite3
import threading
import unicodedata
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable, Optional

BASE_DIR = Path(__file__).resolve().parent
ROOT_DIR = BASE_DIR.parent
DB_FILE = Path(os.environ.get("ALMAS_DB_FILE", BASE_DIR / "almas.db"))
PRODUCTS_SEED = BASE_DIR / "products.json"
CATALOG_SEED = ROOT_DIR / "catalog.json"
CONFIG_FILE = BASE_DIR / "config.json"
CONFIG_PUBLIC = ROOT_DIR / "config.public.json"
CATALOG_STATIC = ROOT_DIR / "catalog.json"

LOCK = threading.RLock()

DEFAULT_SETTINGS: dict[str, str] = {
    "whatsapp": "5356386070",
    "phoneDisplay": "+53 5638 6070",
    "instagram": "ranalauraoliva",
    "defaultMessage": "Hola, vengo desde la web de Alma's. Me gustaría hacer un pedido.",
}
SETTING_KEYS = tuple(DEFAULT_SETTINGS.keys())
ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,59}$")


class NotFound(Exception):
    """El recurso pedido no existe."""


class Conflict(Exception):
    """Ya existe un recurso con ese id."""


class InvalidInput(Exception):
    """Los datos recibidos no son válidos."""


def utc_now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def clean_price(value: float) -> float | int:
    number = float(value)
    return int(number) if number.is_integer() else number


def slugify(value: str, fallback: str = "item") -> str:
    text = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode("ascii")
    text = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    text = re.sub(r"-{2,}", "-", text)[:50].strip("-")
    return text or fallback


def read_json(path: Path) -> dict:
    try:
        with path.open("r", encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def write_json(path: Path, data: dict) -> None:
    """Escritura atómica para no dejar archivos a medias si algo falla."""
    tmp = path.with_name(f"{path.name}.{os.getpid()}.tmp")
    with tmp.open("w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")
    os.replace(tmp, path)


@contextmanager
def connection():
    DB_FILE.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_FILE, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


SCHEMA = """
CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    disclaimer TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS products (
    category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    id TEXT NOT NULL,
    name TEXT NOT NULL,
    price REAL NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'USD',
    description TEXT NOT NULL DEFAULT '',
    badge TEXT,
    kind TEXT NOT NULL DEFAULT 'prendas',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (category_id, id)
);

CREATE TABLE IF NOT EXISTS product_images (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category_id TEXT NOT NULL,
    product_id TEXT NOT NULL,
    path TEXT NOT NULL,
    alt TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (category_id, product_id) REFERENCES products(category_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_categories_order ON categories(sort_order, id);
CREATE INDEX IF NOT EXISTS idx_products_order ON products(category_id, sort_order, id);
CREATE INDEX IF NOT EXISTS idx_images_order ON product_images(category_id, product_id, sort_order, id);
"""


def init_db() -> None:
    """Crea el esquema y, la primera vez, siembra SQLite desde los JSON."""
    with LOCK, connection() as conn:
        conn.execute("PRAGMA journal_mode = WAL")
        conn.executescript(SCHEMA)

        count = conn.execute("SELECT COUNT(*) AS n FROM categories").fetchone()["n"]
        if count == 0:
            seed = read_json(PRODUCTS_SEED) or read_json(CATALOG_SEED)
            if seed.get("categories"):
                _seed_catalog(conn, seed)

        settings_count = conn.execute("SELECT COUNT(*) AS n FROM settings").fetchone()["n"]
        if settings_count == 0:
            _seed_settings(conn)

        sync_static_files(conn)


def _seed_settings(conn: sqlite3.Connection) -> None:
    source = read_json(CONFIG_FILE)
    for key in SETTING_KEYS:
        value = source.get(key)
        if not isinstance(value, str) or not value.strip():
            value = DEFAULT_SETTINGS[key]
        conn.execute(
            "INSERT INTO settings (key, value) VALUES (?, ?)",
            (key, value.strip()),
        )


def _seed_catalog(conn: sqlite3.Connection, data: dict) -> None:
    now = utc_now()
    for cat_index, category in enumerate(data.get("categories", [])):
        cat_id = str(category.get("id") or slugify(str(category.get("name", "categoria")))).lower()
        if not ID_RE.match(cat_id):
            raise InvalidInput(f"Id de categoría no válido en los datos iniciales: {cat_id}")
        conn.execute(
            """INSERT OR IGNORE INTO categories
               (id, name, disclaimer, sort_order, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (
                cat_id,
                str(category.get("name") or cat_id),
                (category.get("disclaimer") or None),
                cat_index,
                now,
                now,
            ),
        )
        for prod_index, product in enumerate(category.get("products", [])):
            prod_id = str(product.get("id") or slugify(str(product.get("name", "producto")))).lower()
            images = [str(p) for p in (product.get("images") or []) if p]
            alts = [str(a) for a in (product.get("imageAlts") or [])]
            conn.execute(
                """INSERT OR IGNORE INTO products
                   (category_id, id, name, price, currency, description, badge, kind, sort_order, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    cat_id,
                    prod_id,
                    str(product.get("name") or prod_id),
                    float(product.get("price", 0)),
                    str(product.get("currency") or "USD").upper(),
                    str(product.get("description") or ""),
                    (product.get("badge") or None),
                    str(product.get("category") or "prendas"),
                    prod_index,
                    now,
                    now,
                ),
            )
            for img_index, path in enumerate(images):
                alt = alts[img_index] if img_index < len(alts) else ""
                conn.execute(
                    """INSERT INTO product_images
                       (category_id, product_id, path, alt, sort_order)
                       VALUES (?, ?, ?, ?, ?)""",
                    (cat_id, prod_id, path, str(alt or ""), img_index),
                )


# --------------------------------------------------------------------------
# Serialización
# --------------------------------------------------------------------------
def _serialize_product(conn: sqlite3.Connection, category_id: str, row: sqlite3.Row) -> dict:
    images = conn.execute(
        """SELECT path, alt FROM product_images
           WHERE category_id = ? AND product_id = ?
           ORDER BY sort_order, id""",
        (category_id, row["id"]),
    ).fetchall()
    return {
        "id": row["id"],
        "name": row["name"],
        "price": clean_price(row["price"]),
        "currency": row["currency"],
        "description": row["description"],
        "images": [img["path"] for img in images],
        "imageAlts": [img["alt"] for img in images],
        "badge": row["badge"],
        "category": row["kind"],
    }


def serialize_category(conn: sqlite3.Connection, row: sqlite3.Row) -> dict:
    products = conn.execute(
        """SELECT * FROM products WHERE category_id = ?
           ORDER BY sort_order, id""",
        (row["id"],),
    ).fetchall()
    category: dict[str, Any] = {
        "id": row["id"],
        "name": row["name"],
    }
    if row["disclaimer"]:
        category["disclaimer"] = row["disclaimer"]
    category["products"] = [_serialize_product(conn, row["id"], product) for product in products]
    return category


def get_catalog_data(conn: sqlite3.Connection) -> dict:
    categories = conn.execute(
        "SELECT * FROM categories ORDER BY sort_order, id"
    ).fetchall()
    return {"categories": [serialize_category(conn, cat) for cat in categories]}


def get_settings_data(conn: sqlite3.Connection) -> dict:
    rows = conn.execute("SELECT key, value FROM settings").fetchall()
    values = {row["key"]: row["value"] for row in rows}
    return {key: values.get(key, DEFAULT_SETTINGS[key]) for key in SETTING_KEYS}


def sync_static_files(conn: sqlite3.Connection) -> None:
    write_json(CATALOG_STATIC, get_catalog_data(conn))
    write_json(CONFIG_PUBLIC, get_settings_data(conn))


# --------------------------------------------------------------------------
# Lectura
# --------------------------------------------------------------------------
def get_catalog() -> dict:
    with LOCK, connection() as conn:
        return get_catalog_data(conn)


def get_category(category_id: str) -> dict:
    with LOCK, connection() as conn:
        row = conn.execute("SELECT * FROM categories WHERE id = ?", (category_id,)).fetchone()
        if not row:
            raise NotFound("Categoría no encontrada")
        return serialize_category(conn, row)


def get_settings() -> dict:
    with LOCK, connection() as conn:
        return get_settings_data(conn)


# --------------------------------------------------------------------------
# Configuración
# --------------------------------------------------------------------------
def update_settings(updates: dict) -> dict:
    with LOCK, connection() as conn:
        for key, value in updates.items():
            if key not in SETTING_KEYS or value is None:
                continue
            conn.execute(
                """INSERT INTO settings (key, value) VALUES (?, ?)
                   ON CONFLICT(key) DO UPDATE SET value = excluded.value""",
                (key, str(value)),
            )
        sync_static_files(conn)
        return get_settings_data(conn)


# --------------------------------------------------------------------------
# Categorías
# --------------------------------------------------------------------------
def _unique_id(conn: sqlite3.Connection, table: str, base: str, scope: Optional[str] = None) -> str:
    base = slugify(base)
    candidate = base
    suffix = 2
    while True:
        if scope is None:
            exists = conn.execute(
                f"SELECT 1 FROM {table} WHERE id = ?", (candidate,)
            ).fetchone()
        else:
            exists = conn.execute(
                f"SELECT 1 FROM {table} WHERE category_id = ? AND id = ?",
                (scope, candidate),
            ).fetchone()
        if not exists:
            return candidate
        suffix_text = f"-{suffix}"
        candidate = f"{base[:60 - len(suffix_text)]}{suffix_text}"
        suffix += 1


def create_category(name: str, disclaimer: Optional[str] = None, category_id: Optional[str] = None) -> dict:
    with LOCK, connection() as conn:
        if category_id:
            category_id = category_id.strip().lower()
            if not ID_RE.match(category_id):
                raise InvalidInput("El id solo admite minúsculas, números y guiones")
            exists = conn.execute("SELECT 1 FROM categories WHERE id = ?", (category_id,)).fetchone()
            if exists:
                raise Conflict("Ya existe una categoría con ese id")
        else:
            category_id = _unique_id(conn, "categories", name, None)

        order = conn.execute(
            "SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM categories"
        ).fetchone()["next"]
        now = utc_now()
        conn.execute(
            """INSERT INTO categories (id, name, disclaimer, sort_order, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (category_id, name.strip(), (disclaimer or "").strip() or None, order, now, now),
        )
        sync_static_files(conn)
        row = conn.execute("SELECT * FROM categories WHERE id = ?", (category_id,)).fetchone()
        return serialize_category(conn, row)


def update_category(category_id: str, updates: dict) -> dict:
    with LOCK, connection() as conn:
        row = conn.execute("SELECT * FROM categories WHERE id = ?", (category_id,)).fetchone()
        if not row:
            raise NotFound("Categoría no encontrada")
        fields = []
        values: list[Any] = []
        if "name" in updates and updates["name"] is not None:
            fields.append("name = ?")
            values.append(updates["name"].strip())
        if "disclaimer" in updates:
            disclaimer = updates["disclaimer"]
            disclaimer = disclaimer.strip() if isinstance(disclaimer, str) else disclaimer
            fields.append("disclaimer = ?")
            values.append(disclaimer or None)
        if fields:
            fields.append("updated_at = ?")
            values.append(utc_now())
            values.append(category_id)
            conn.execute(f"UPDATE categories SET {', '.join(fields)} WHERE id = ?", values)
            sync_static_files(conn)
        row = conn.execute("SELECT * FROM categories WHERE id = ?", (category_id,)).fetchone()
        return serialize_category(conn, row)


def delete_category(category_id: str) -> dict:
    with LOCK, connection() as conn:
        row = conn.execute("SELECT id FROM categories WHERE id = ?", (category_id,)).fetchone()
        if not row:
            raise NotFound("Categoría no encontrada")
        product_count = conn.execute(
            "SELECT COUNT(*) AS n FROM products WHERE category_id = ?", (category_id,)
        ).fetchone()["n"]
        conn.execute("DELETE FROM categories WHERE id = ?", (category_id,))
        sync_static_files(conn)
        return {"ok": True, "deleted_products": product_count}


def reorder_categories(ids: list[str]) -> dict:
    with LOCK, connection() as conn:
        existing = [
            row["id"] for row in conn.execute("SELECT id FROM categories ORDER BY sort_order, id").fetchall()
        ]
        if sorted(existing) != sorted(ids):
            raise InvalidInput("La lista de categorías no coincide con las existentes")
        for index, category_id in enumerate(ids):
            conn.execute(
                "UPDATE categories SET sort_order = ?, updated_at = ? WHERE id = ?",
                (index, utc_now(), category_id),
            )
        sync_static_files(conn)
        return get_catalog_data(conn)


# --------------------------------------------------------------------------
# Productos
# --------------------------------------------------------------------------
def _require_category(conn: sqlite3.Connection, category_id: str) -> None:
    row = conn.execute("SELECT 1 FROM categories WHERE id = ?", (category_id,)).fetchone()
    if not row:
        raise NotFound("Categoría no encontrada")


def _replace_images(
    conn: sqlite3.Connection,
    category_id: str,
    product_id: str,
    images: Iterable[str],
    alts: Iterable[str],
) -> None:
    image_list = list(images)
    alt_list = list(alts)
    if len(alt_list) < len(image_list):
        alt_list.extend([""] * (len(image_list) - len(alt_list)))
    conn.execute(
        "DELETE FROM product_images WHERE category_id = ? AND product_id = ?",
        (category_id, product_id),
    )
    for index, path in enumerate(image_list):
        alt = alt_list[index] if index < len(alt_list) else ""
        conn.execute(
            """INSERT INTO product_images (category_id, product_id, path, alt, sort_order)
               VALUES (?, ?, ?, ?, ?)""",
            (category_id, product_id, path, str(alt or "").strip(), index),
        )


def create_product(category_id: str, data: dict) -> dict:
    with LOCK, connection() as conn:
        _require_category(conn, category_id)
        product_id = data.get("id")
        if product_id:
            product_id = str(product_id).strip().lower()
            if not ID_RE.match(product_id):
                raise InvalidInput("El id solo admite minúsculas, números y guiones")
            exists = conn.execute(
                "SELECT 1 FROM products WHERE category_id = ? AND id = ?",
                (category_id, product_id),
            ).fetchone()
            if exists:
                raise Conflict("Ya existe un producto con ese id en la categoría")
        else:
            product_id = _unique_id(conn, "products", data.get("name", "producto"), category_id)

        order = conn.execute(
            "SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM products WHERE category_id = ?",
            (category_id,),
        ).fetchone()["next"]
        now = utc_now()
        conn.execute(
            """INSERT INTO products
               (category_id, id, name, price, currency, description, badge, kind, sort_order, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                category_id,
                product_id,
                data["name"].strip(),
                float(data["price"]),
                data.get("currency", "USD").upper(),
                data.get("description", ""),
                data.get("badge") or None,
                data.get("category", "prendas") or "prendas",
                order,
                now,
                now,
            ),
        )
        _replace_images(
            conn,
            category_id,
            product_id,
            data.get("images") or [],
            data.get("imageAlts") or [],
        )
        sync_static_files(conn)
        row = conn.execute(
            "SELECT * FROM products WHERE category_id = ? AND id = ?",
            (category_id, product_id),
        ).fetchone()
        return _serialize_product(conn, category_id, row)


def update_product(category_id: str, product_id: str, updates: dict) -> dict:
    with LOCK, connection() as conn:
        _require_category(conn, category_id)
        row = conn.execute(
            "SELECT * FROM products WHERE category_id = ? AND id = ?",
            (category_id, product_id),
        ).fetchone()
        if not row:
            raise NotFound("Producto no encontrado")

        field_map = {
            "name": "name",
            "price": "price",
            "currency": "currency",
            "description": "description",
            "badge": "badge",
            "category": "kind",
        }
        fields: list[str] = []
        values: list[Any] = []
        for key, column in field_map.items():
            if key not in updates:
                continue
            value = updates[key]
            if key == "price":
                value = float(value)
            elif key == "currency":
                value = str(value).upper()
            elif key == "badge":
                value = (str(value).strip() if value is not None else None) or None
            elif key == "name":
                value = str(value).strip()
            elif key == "description":
                value = str(value or "")
            elif key == "category":
                value = str(value or "prendas")
            fields.append(f"{column} = ?")
            values.append(value)

        if fields:
            fields.append("updated_at = ?")
            values.append(utc_now())
            values.extend([category_id, product_id])
            conn.execute(
                f"UPDATE products SET {', '.join(fields)} WHERE category_id = ? AND id = ?",
                values,
            )

        if "images" in updates and updates["images"] is not None:
            images = updates["images"]
            if "imageAlts" in updates and updates["imageAlts"] is not None:
                alts = updates["imageAlts"]
            else:
                old = conn.execute(
                    """SELECT alt FROM product_images
                       WHERE category_id = ? AND product_id = ?
                       ORDER BY sort_order, id""",
                    (category_id, product_id),
                ).fetchall()
                alts = [img["alt"] for img in old][: len(images)]
                alts += [""] * max(0, len(images) - len(alts))
            _replace_images(conn, category_id, product_id, images, alts)

        sync_static_files(conn)
        row = conn.execute(
            "SELECT * FROM products WHERE category_id = ? AND id = ?",
            (category_id, product_id),
        ).fetchone()
        return _serialize_product(conn, category_id, row)


def delete_product(category_id: str, product_id: str) -> dict:
    with LOCK, connection() as conn:
        _require_category(conn, category_id)
        row = conn.execute(
            "SELECT 1 FROM products WHERE category_id = ? AND id = ?",
            (category_id, product_id),
        ).fetchone()
        if not row:
            raise NotFound("Producto no encontrado")
        conn.execute(
            "DELETE FROM products WHERE category_id = ? AND id = ?",
            (category_id, product_id),
        )
        sync_static_files(conn)
        return {"ok": True}


def reorder_products(category_id: str, ids: list[str]) -> dict:
    with LOCK, connection() as conn:
        _require_category(conn, category_id)
        existing = [
            row["id"]
            for row in conn.execute(
                "SELECT id FROM products WHERE category_id = ? ORDER BY sort_order, id",
                (category_id,),
            ).fetchall()
        ]
        if sorted(existing) != sorted(ids):
            raise InvalidInput("La lista de productos no coincide con los existentes")
        for index, product_id in enumerate(ids):
            conn.execute(
                """UPDATE products SET sort_order = ?, updated_at = ?
                   WHERE category_id = ? AND id = ?""",
                (index, utc_now(), category_id, product_id),
            )
        sync_static_files(conn)
        row = conn.execute("SELECT * FROM categories WHERE id = ?", (category_id,)).fetchone()
        return serialize_category(conn, row)
