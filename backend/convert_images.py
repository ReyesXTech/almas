"""Convierte imágenes locales (JPG/PNG) a WebP optimizado para la web.

Las subidas del panel ya se guardan como WebP desde ``POST /api/upload``. Este
script sirve para las imágenes que se añaden a mano al repositorio (fotos de
productos, carteles, fondos…):

    python backend/convert_images.py assets/top-1.jpg assets/poncho-1.jpg
    python backend/convert_images.py --dir assets --replace

Por defecto crea el ``.webp`` junto al original y no borra nada; con
``--replace`` elimina el archivo original tras convertirlo correctamente.
Después, actualiza las rutas en ``backend/products.json`` y ``catalog.json``
(o hazlo desde el panel de administración).
"""

from __future__ import annotations

import argparse
from pathlib import Path

from PIL import Image, ImageOps, UnidentifiedImageError

MAX_IMAGE_SIDE = 1600
WEBP_QUALITY = 80
SKIP_NAMES = {
    "og-image.jpg",  # las redes sociales siguen prefiriendo JPEG para la vista previa
    "apple-touch-icon.png",
    "logo-shape.png",  # máscara de la animación del héroe
}


def flatten_to_rgb(img: Image.Image) -> Image.Image:
    if img.mode == "RGB":
        return img
    if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
        rgba = img.convert("RGBA")
        background = Image.new("RGB", rgba.size, (255, 250, 242))
        background.paste(rgba, mask=rgba.split()[-1])
        return background
    return img.convert("RGB")


def convert_to_webp(src: Path, quality: int = WEBP_QUALITY, max_side: int = MAX_IMAGE_SIDE) -> Path:
    """Redimensiona (máx. ``max_side`` px) y guarda ``src`` como WebP junto a él."""
    dest = src.with_suffix(".webp")
    with Image.open(src) as original:
        img = ImageOps.exif_transpose(original)
        img = flatten_to_rgb(img)
        img.thumbnail((max_side, max_side), Image.LANCZOS)
        dest.parent.mkdir(parents=True, exist_ok=True)
        img.save(dest, "WEBP", quality=quality, method=6)
    return dest


def iter_dir(directory: Path) -> list[Path]:
    files = []
    for path in sorted(directory.rglob("*")):
        if not path.is_file() or path.suffix.lower() not in {".jpg", ".jpeg", ".png"}:
            continue
        if path.name in SKIP_NAMES or path.name.startswith("WhatsApp "):
            continue
        if "uploads" in path.parts:
            continue
        files.append(path)
    return files


def main() -> int:
    parser = argparse.ArgumentParser(description="Convierte imágenes JPG/PNG a WebP optimizado.")
    parser.add_argument("images", nargs="*", type=Path, help="Archivos de imagen a convertir")
    parser.add_argument("--dir", type=Path, help="Convierte las imágenes JPG/PNG de una carpeta")
    parser.add_argument("--replace", action="store_true", help="Borra el original si la conversión fue bien")
    parser.add_argument("--quality", type=int, default=WEBP_QUALITY, help="Calidad WebP (por defecto 80)")
    parser.add_argument("--max-side", type=int, default=MAX_IMAGE_SIDE, help="Lado máximo en píxeles (por defecto 1600)")
    args = parser.parse_args()

    files = list(args.images)
    if args.dir:
        files.extend(iter_dir(args.dir))
    if not files:
        parser.error("Indica al menos una imagen o usa --dir")

    total_before = 0
    total_after = 0
    for src in files:
        if not src.is_file():
            print(f"✗ No existe: {src}")
            continue
        try:
            before = src.stat().st_size
            dest = convert_to_webp(src, quality=args.quality, max_side=args.max_side)
            after = dest.stat().st_size
        except (UnidentifiedImageError, OSError, ValueError) as error:
            print(f"✗ {src}: {error}")
            continue
        total_before += before
        total_after += after
        saved = 100 - (after / before * 100) if before else 0
        print(f"✓ {src} → {dest} ({before / 1024:.1f} KB → {after / 1024:.1f} KB, -{saved:.0f}%)")
        if args.replace and src.resolve() != dest.resolve():
            src.unlink()

    if total_before:
        saved = 100 - (total_after / total_before * 100)
        print(f"\nTotal: {total_before / 1024:.1f} KB → {total_after / 1024:.1f} KB (-{saved:.0f}%)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
