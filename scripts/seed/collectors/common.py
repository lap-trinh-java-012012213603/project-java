"""Shared utilities for collecting real-world AnalogHub seed datasets and CC/PD images."""

from __future__ import annotations

import hashlib
import html
import io
import json
import math
import re
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps, ImageStat

SEED_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = SEED_DIR / "data"
ASSETS_DIR = SEED_DIR / "assets"
CACHE_DIR = SEED_DIR / ".cache"
MANIFEST_PATH = DATA_DIR / "07_media_manifest.json"
ATTRIBUTIONS_PATH = SEED_DIR / "ATTRIBUTIONS.md"

USER_AGENT = (
    "AnalogHubSeedBot/1.0 "
    "(https://github.com/lap-trinh-java-012012213603/project-java; contact@analoghub.vn)"
)

ALLOWED_IMAGE_MIMES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}
BAD_TITLE_RE = re.compile(
    r"(logo|icon|diagram|schema|chart|map\b|flag|coat of arms|patent|manual|brochure|"
    r"poster|stamp|signature|symbol|blank|grave|tomb|corpse|nude|nsfw|screenshot|"
    r"graph|vector|\.svg|watermark|plaque|infobox|book page|newspaper|certificate|"
    r"floorplan|blueprint|schematic|qr code|barcode)",
    re.IGNORECASE,
)

# Restrict to permissive licenses without NC/ND restrictions.
BAD_LICENSE_RE = re.compile(r"(\bnc\b|\bnd\b|non-?commercial|no-?deriv|all rights|copyrighted|fair use)", re.IGNORECASE)
GOOD_LICENSE_RE = re.compile(r"(cc0|public domain|\bpd\b|\bpdm\b|cc[- ]?by([- ]?sa)?)", re.IGNORECASE)

_LAST_NOMINATIM_AT = 0.0


def ensure_dirs() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)


def strip_html(raw: str | None) -> str:
    if not raw:
        return ""
    text = re.sub(r"<[^>]+>", " ", str(raw))
    return re.sub(r"\s+", " ", html.unescape(text)).strip()


def norm_vi(text: str | None) -> str:
    if not text:
        return ""
    s = unicodedata.normalize("NFD", str(text))
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    s = s.replace("đ", "d").replace("Đ", "d").lower()
    s = re.sub(r"[^a-z0-9\s]", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def slugify_vi(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", norm_vi(text)).strip("-")


def read_json(path: Path, default: Any = None) -> Any:
    if not path.exists():
        return default
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=2)


def fetch_bytes(url: str, timeout: int = 20, retries: int = 3) -> bytes:
    last_err: Exception | None = None
    for attempt in range(retries):
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "*/*"})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read()
        except urllib.error.HTTPError as err:
            last_err = err
            if err.code in (429, 500, 502, 503, 504):
                retry_after = err.headers.get("Retry-After")
                delay = float(retry_after) if retry_after and retry_after.isdigit() else (1.5 * (2**attempt))
                time.sleep(min(delay, 12.0))
                continue
            raise
        except Exception as err:
            last_err = err
            time.sleep(1.2 * (2**attempt))
    raise RuntimeError(f"Failed fetching {url}: {last_err}")


def fetch_json(url: str, cache_key: str | None = None, timeout: int = 20, retries: int = 3) -> Any:
    ensure_dirs()
    cache_file: Path | None = None
    if cache_key:
        safe = hashlib.sha256(cache_key.encode("utf-8")).hexdigest()[:24]
        cache_file = CACHE_DIR / f"{safe}.json"
        if cache_file.exists():
            return read_json(cache_file)

    raw = fetch_bytes(url, timeout=timeout, retries=retries)
    data = json.loads(raw.decode("utf-8"))
    if cache_file:
        write_json(cache_file, data)
    return data


def is_permissive_license(license_str: str | None) -> bool:
    if not license_str:
        return False
    if BAD_LICENSE_RE.search(license_str):
        return False
    return bool(GOOD_LICENSE_RE.search(license_str))


def _valid_image_candidate(title: str, mime: str, width: int, height: int, license_str: str) -> bool:
    if mime.lower() not in ALLOWED_IMAGE_MIMES:
        return False
    if BAD_TITLE_RE.search(title or ""):
        return False
    if width < 320 or height < 240:
        return False
    ratio = width / max(height, 1)
    if ratio < 0.33 or ratio > 3.0:
        return False
    return is_permissive_license(license_str)


def _extract_wikimedia_pages(data: dict[str, Any]) -> list[dict[str, Any]]:
    pages = (data.get("query") or {}).get("pages") or {}
    items: list[dict[str, Any]] = []
    for page in sorted(pages.values(), key=lambda p: p.get("index", 9999)):
        title = page.get("title", "")
        infos = page.get("imageinfo") or []
        if not infos:
            continue
        ii = infos[0]
        mime = ii.get("mime", "")
        width = int(ii.get("width") or 0)
        height = int(ii.get("height") or 0)
        meta = ii.get("extmetadata") or {}
        lic = strip_html((meta.get("LicenseShortName") or {}).get("value"))
        if not lic:
            lic = strip_html((meta.get("License") or {}).get("value"))
        if not _valid_image_candidate(title, mime, width, height, lic):
            continue
        author = strip_html((meta.get("Artist") or {}).get("value")) or "Wikimedia Commons contributor"
        desc = strip_html((meta.get("ImageDescription") or {}).get("value"))
        thumburl = ii.get("thumburl") or ""
        orig_url = ii.get("url") or ""
        # Use exact API-returned thumburl when width > 1280; never craft custom thumb URLs.
        preferred_url = thumburl if thumburl else (orig_url if width <= 1600 else "")
        if not preferred_url:
            preferred_url = orig_url
        items.append(
            {
                "source": "wikimedia",
                "title": title.replace("File:", ""),
                "url": orig_url,
                "thumburl": thumburl or orig_url,
                "preferred_url": preferred_url,
                "source_page": ii.get("descriptionurl") or f"https://commons.wikimedia.org/wiki/{urllib.parse.quote(title)}",
                "width": width,
                "height": height,
                "mime": mime,
                "author": author[:180],
                "license": lic[:80],
                "description": desc[:300],
            }
        )
    return items


def wikimedia_search_images(query: str, limit: int = 10, iiurlwidth: int = 1280) -> list[dict[str, Any]]:
    params = urllib.parse.urlencode(
        {
            "action": "query",
            "generator": "search",
            "gsrsearch": query,
            "gsrnamespace": 6,
            "gsrlimit": min(limit, 50),
            "prop": "imageinfo",
            "iiprop": "url|size|mime|extmetadata",
            "iiurlwidth": iiurlwidth,
            "format": "json",
        }
    )
    url = f"https://commons.wikimedia.org/w/api.php?{params}"
    data = fetch_json(url, cache_key=f"wm_search:{query}:{limit}:{iiurlwidth}")
    return _extract_wikimedia_pages(data)


def wikimedia_file_info(file_title: str, iiurlwidth: int = 1280) -> dict[str, Any] | None:
    normalized = file_title if file_title.startswith("File:") else f"File:{file_title}"
    params = urllib.parse.urlencode(
        {
            "action": "query",
            "titles": normalized,
            "prop": "imageinfo",
            "iiprop": "url|size|mime|extmetadata",
            "iiurlwidth": iiurlwidth,
            "format": "json",
        }
    )
    url = f"https://commons.wikimedia.org/w/api.php?{params}"
    data = fetch_json(url, cache_key=f"wm_file:{normalized}:{iiurlwidth}")
    items = _extract_wikimedia_pages(data)
    return items[0] if items else None


def wikimedia_category_images(category: str, limit: int = 40, iiurlwidth: int = 1280) -> list[dict[str, Any]]:
    cat = category if category.startswith("Category:") else f"Category:{category}"
    params = urllib.parse.urlencode(
        {
            "action": "query",
            "generator": "categorymembers",
            "gcmtitle": cat,
            "gcmnamespace": 6,
            "gcmlimit": min(limit, 50),
            "prop": "imageinfo",
            "iiprop": "url|size|mime|extmetadata",
            "iiurlwidth": iiurlwidth,
            "format": "json",
        }
    )
    url = f"https://commons.wikimedia.org/w/api.php?{params}"
    data = fetch_json(url, cache_key=f"wm_cat:{cat}:{limit}:{iiurlwidth}")
    return _extract_wikimedia_pages(data)


def openverse_search_images(query: str, page_size: int = 20, page: int = 1) -> list[dict[str, Any]]:
    params = urllib.parse.urlencode(
        {
            "q": query,
            "page_size": min(page_size, 20),
            "page": page,
            "extension": "jpg",
            "license": "cc0,pdm,by,by-sa",
            "mature": "false",
        }
    )
    url = f"https://api.openverse.org/v1/images/?{params}"
    try:
        data = fetch_json(url, cache_key=f"ov:{query}:{page_size}:{page}")
    except Exception:
        return []
    items: list[dict[str, Any]] = []
    for row in data.get("results") or []:
        title = row.get("title") or ""
        width = int(row.get("width") or 800)
        height = int(row.get("height") or 600)
        lic = str(row.get("license") or "").upper()
        if lic in {"BY", "BY-SA"}:
            lic = f"CC {lic}"
        elif lic == "CC0":
            lic = "CC0"
        elif lic == "PDM":
            lic = "Public domain"
        if not _valid_image_candidate(title, "image/jpeg", width, height, lic):
            continue
        img_url = row.get("url") or ""
        thumb = row.get("thumbnail") or img_url
        if not img_url and not thumb:
            continue
        items.append(
            {
                "source": "openverse",
                "title": title[:180] or query,
                "url": img_url,
                "thumburl": thumb,
                "preferred_url": img_url or thumb,
                "source_page": row.get("foreign_landing_url") or img_url,
                "width": width,
                "height": height,
                "mime": "image/jpeg",
                "author": (row.get("creator") or "Openverse contributor")[:180],
                "license": lic[:80],
                "description": "",
            }
        )
    return items


def compute_dhash(img: Image.Image) -> str:
    small = img.convert("L").resize((9, 8), Image.Resampling.BILINEAR)
    px = list(small.getdata())
    bits = 0
    for row in range(8):
        offset = row * 9
        for col in range(8):
            bits = (bits << 1) | (1 if px[offset + col] > px[offset + col + 1] else 0)
    return f"{bits:016x}"


def dhash_hamming(h1: str, h2: str) -> int:
    return (int(h1, 16) ^ int(h2, 16)).bit_count()


def is_duplicate_dhash(new_hash: str, seen_dhash: set[str], max_dist: int = 3) -> bool:
    for existing in seen_dhash:
        if dhash_hamming(new_hash, existing) <= max_dist:
            return True
    return False


def _save_jpeg_under_budget(img: Image.Image, dest_path: Path, max_kb: int) -> tuple[bytes, str]:
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    for quality in (82, 76, 70, 64, 58):
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=quality, optimize=True, progressive=True)
        raw = buf.getvalue()
        if len(raw) <= max_kb * 1024 or quality == 58:
            dest_path.write_bytes(raw)
            return raw, hashlib.sha256(raw).hexdigest()
    raise RuntimeError("Unreachable JPEG save state")


def download_and_optimize_jpeg(
    item: dict[str, Any],
    dest_path: Path,
    *,
    max_dim: int = 1024,
    square_crop: bool = False,
    max_kb: int = 120,
    seen_hashes: set[str] | None = None,
    seen_dhash: set[str] | None = None,
) -> dict[str, Any] | None:
    urls = []
    for candidate in (item.get("preferred_url"), item.get("thumburl"), item.get("url")):
        if candidate and candidate not in urls:
            urls.append(candidate)

    raw_bytes: bytes | None = None
    used_url = ""
    for u in urls:
        try:
            raw_bytes = fetch_bytes(u, timeout=20, retries=2)
            used_url = u
            break
        except Exception:
            continue
    if not raw_bytes or len(raw_bytes) < 2500:
        return None

    try:
        with Image.open(io.BytesIO(raw_bytes)) as opened:
            img = ImageOps.exif_transpose(opened).convert("RGB")
    except Exception:
        return None

    w, h = img.size
    if w < 240 or h < 200:
        return None

    stat = ImageStat.Stat(img)
    if sum(stat.stddev) / 3.0 < 10.0:
        return None

    dh = compute_dhash(img)
    if seen_dhash is not None and is_duplicate_dhash(dh, seen_dhash):
        return None

    if square_crop:
        side = min(w, h)
        left = (w - side) // 2
        # Bias slightly higher for portraits so faces stay centered.
        top = int((h - side) * 0.22) if h > side else 0
        img = img.crop((left, top, left + side, top + side))
        img = img.resize((max_dim, max_dim), Image.Resampling.LANCZOS)
    else:
        img.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)

    saved_bytes, sha256 = _save_jpeg_under_budget(img, dest_path, max_kb)
    if seen_hashes is not None:
        if sha256 in seen_hashes:
            dest_path.unlink(missing_ok=True)
            return None
        seen_hashes.add(sha256)
    if seen_dhash is not None:
        seen_dhash.add(dh)

    out_w, out_h = img.size
    return {
        "localRelPath": dest_path.relative_to(SEED_DIR).as_posix(),
        "width": out_w,
        "height": out_h,
        "sizeBytes": len(saved_bytes),
        "sha256": sha256,
        "dhash": dh,
        "source": item.get("source", "wikimedia"),
        "sourceUrl": used_url,
        "sourcePage": item.get("source_page", used_url),
        "title": item.get("title", ""),
        "author": item.get("author", ""),
        "license": item.get("license", ""),
    }


def make_jpeg_variant(
    src_path: Path, dest_path: Path, *, max_dim: int, max_kb: int
) -> dict[str, Any]:
    with Image.open(src_path) as opened:
        img = opened.convert("RGB")
        img.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
        saved_bytes, sha256 = _save_jpeg_under_budget(img, dest_path, max_kb)
        return {
            "localRelPath": dest_path.relative_to(SEED_DIR).as_posix(),
            "width": img.size[0],
            "height": img.size[1],
            "sizeBytes": len(saved_bytes),
            "sha256": sha256,
        }


def compute_cv_qc_metrics(jpeg_path: Path) -> dict[str, Any]:
    with Image.open(jpeg_path) as opened:
        rgb = opened.convert("RGB")
        rgb.thumbnail((512, 512), Image.Resampling.BILINEAR)
        gray = rgb.convert("L")
        pixels = list(gray.getdata())
        total = max(len(pixels), 1)

        mean_lum = sum(pixels) / total
        dark_ratio = sum(1 for p in pixels if p < 30) / total
        bright_ratio = sum(1 for p in pixels if p > 235) / total

        lap = gray.filter(
            ImageFilter.Kernel((3, 3), [0, 1, 0, 1, -4, 1, 0, 1, 0], scale=1, offset=128)
        )
        lap_stat = ImageStat.Stat(lap)
        lap_var = lap_stat.var[0]

        rgb_stat = ImageStat.Stat(rgb)
        r_m, g_m, b_m = rgb_stat.mean
        avg_m = (r_m + g_m + b_m) / 3.0
        color_cast = math.sqrt(((r_m - avg_m) ** 2 + (g_m - avg_m) ** 2 + (b_m - avg_m) ** 2) / 3.0)

        edges = gray.filter(ImageFilter.FIND_EDGES)
        edge_pixels = list(edges.getdata())
        dust_est = min(18, sum(1 for p in edge_pixels if p > 220) // max(total // 250, 1))

        # Heuristic status aligned with ScanQcReport enum values
        if lap_var < 65:
            qc_status = "BLURRY"
            score = max(48.0, min(72.0, 52.0 + lap_var * 0.28))
        elif dark_ratio > 0.34 or mean_lum < 58:
            qc_status = "UNDEREXPOSED"
            score = max(55.0, min(78.0, 82.0 - dark_ratio * 45.0))
        elif bright_ratio > 0.28 or mean_lum > 205:
            qc_status = "OVEREXPOSED"
            score = max(56.0, min(79.0, 84.0 - bright_ratio * 45.0))
        elif color_cast > 22.0 and dust_est > 10:
            qc_status = "LIGHT_LEAK"
            score = 68.5
        elif dust_est > 12:
            qc_status = "DUST_SCRATCH"
            score = 74.0
        else:
            qc_status = "GOOD"
            sharp_bonus = min(14.0, math.log1p(lap_var) * 2.1)
            bal_penalty = min(8.0, color_cast * 0.25)
            score = max(80.0, min(97.5, 84.5 + sharp_bonus - bal_penalty))

        return {
            "qcStatus": qc_status,
            "qcOverallScore": round(score, 2),
            "laplacianSharpnessScore": round(lap_var, 2),
            "exposureMeanLuminance": round(mean_lum, 2),
            "darkPixelRatio": round(dark_ratio, 4),
            "brightPixelRatio": round(bright_ratio, 4),
            "dustScratchBlobCount": int(dust_est),
            "colorCastCieScore": round(color_cast, 2),
        }


def build_contact_sheet(
    thumb_paths: list[Path],
    dest_path: Path,
    roll_label: str,
    stock_label: str,
    max_kb: int = 120,
) -> dict[str, Any]:
    cols = 3
    rows = max(1, math.ceil(len(thumb_paths) / cols))
    cell_w, cell_h = 260, 178
    pad_x, pad_y = 20, 44
    strip_top, strip_bottom = 52, 34
    width = cols * cell_w + (cols + 1) * pad_x
    height = strip_top + rows * (cell_h + pad_y) + strip_bottom

    canvas = Image.new("RGB", (width, height), (18, 18, 20))
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.load_default()

    # PIL's default bitmap font only handles ASCII cleanly; strip Vietnamese accents to avoid '?' glyphs.
    safe_roll = re.sub(r"[^A-Za-z0-9\s\-()/._#]", "", norm_vi(roll_label)).strip().upper()
    safe_stock = re.sub(r"[^A-Za-z0-9\s\-()/._#]", "", norm_vi(stock_label)).strip().upper()
    draw.text((pad_x, 16), f"ANALOGHUB CONTACT SHEET  |  {safe_roll}  |  {safe_stock}", fill=(235, 196, 110), font=font)

    for r in range(rows):
        y_row = strip_top + r * (cell_h + pad_y)
        # Sprocket perforations along top and bottom of each strip
        for sx in range(pad_x, width - pad_x, 22):
            draw.rounded_rectangle([sx, y_row - 16, sx + 11, y_row - 6], radius=2, fill=(45, 45, 48))
            draw.rounded_rectangle([sx, y_row + cell_h + 6, sx + 11, y_row + cell_h + 16], radius=2, fill=(45, 45, 48))

    for idx, tpath in enumerate(thumb_paths):
        r = idx // cols
        c = idx % cols
        x0 = pad_x + c * (cell_w + pad_x)
        y0 = strip_top + r * (cell_h + pad_y)
        draw.rectangle([x0 - 2, y0 - 2, x0 + cell_w + 2, y0 + cell_h + 2], outline=(60, 60, 64), width=1)
        with Image.open(tpath) as im:
            frame = ImageOps.fit(im.convert("RGB"), (cell_w, cell_h), Image.Resampling.LANCZOS)
            canvas.paste(frame, (x0, y0))
        draw.text((x0 + 4, y0 + cell_h + 20), f"{idx + 1:02d}A", fill=(215, 170, 88), font=font)

    saved_bytes, sha256 = _save_jpeg_under_budget(canvas, dest_path, max_kb)
    return {
        "localRelPath": dest_path.relative_to(SEED_DIR).as_posix(),
        "width": width,
        "height": height,
        "sizeBytes": len(saved_bytes),
        "sha256": sha256,
    }


def nominatim_geocode(query: str, cache: dict[str, Any]) -> dict[str, Any] | None:
    global _LAST_NOMINATIM_AT
    if query in cache:
        return cache[query]

    elapsed = time.time() - _LAST_NOMINATIM_AT
    if elapsed < 1.15:
        time.sleep(1.15 - elapsed)

    params = urllib.parse.urlencode(
        {
            "format": "jsonv2",
            "countrycodes": "vn",
            "addressdetails": 1,
            "limit": 3,
            "q": query,
        }
    )
    url = f"https://nominatim.openstreetmap.org/search?{params}"
    _LAST_NOMINATIM_AT = time.time()
    try:
        raw = fetch_bytes(url, timeout=15, retries=2)
        results = json.loads(raw.decode("utf-8"))
    except Exception:
        cache[query] = None
        return None

    for item in results:
        lat = float(item.get("lat", 0))
        lon = float(item.get("lon", 0))
        if 8.0 <= lat <= 23.5 and 102.0 <= lon <= 110.0:
            parsed = {
                "lat": round(lat, 6),
                "lon": round(lon, 6),
                "display_name": item.get("display_name", ""),
                "address": item.get("address") or {},
            }
            cache[query] = parsed
            return parsed

    cache[query] = None
    return None


class VietnamGsoLookup:
    """Official GSO province/district/ward resolver backed by provinces.open-api.vn."""

    def __init__(self, tree: list[dict[str, Any]]) -> None:
        self.provinces: list[dict[str, Any]] = tree
        self.prov_by_norm: dict[str, dict[str, Any]] = {}
        for p in tree:
            p_code = str(p["code"]).zfill(2)
            p["_code"] = p_code
            names = [p["name"]]
            stripped = re.sub(r"^(Thành phố|Tỉnh)\s+", "", p["name"]).strip()
            names.append(stripped)
            if stripped == "Hồ Chí Minh":
                names.extend(["TP HCM", "TP.HCM", "Sai Gon", "Sài Gòn", "HCM", "Ho Chi Minh City"])
            elif stripped == "Hà Nội":
                names.extend(["Ha Noi", "Hanoi"])
            elif stripped == "Thừa Thiên Huế":
                names.extend(["Huế", "Hue", "TP Huế"])
            elif stripped == "Bà Rịa - Vũng Tàu":
                names.extend(["Vũng Tàu", "Vung Tau", "BRVT"])
            elif stripped == "Đắk Lắk":
                names.extend(["Buôn Ma Thuột", "Buon Ma Thuot"])
            elif stripped == "Khánh Hòa":
                names.extend(["Nha Trang"])
            elif stripped == "Lâm Đồng":
                names.extend(["Đà Lạt", "Da Lat"])
            elif stripped == "Quảng Nam":
                names.extend(["Hội An", "Hoi An", "Tam Kỳ"])
            elif stripped == "Quảng Ninh":
                names.extend(["Hạ Long", "Ha Long"])
            elif stripped == "Bình Định":
                names.extend(["Quy Nhơn", "Quy Nhon"])
            elif stripped == "Nghệ An":
                names.extend(["Vinh"])
            elif stripped == "Đồng Nai":
                names.extend(["Biên Hòa", "Bien Hoa"])
            elif stripped == "Bình Dương":
                names.extend(["Thủ Dầu Một", "Thu Dau Mot"])
            elif stripped == "Bình Thuận":
                names.extend(["Phan Thiết", "Phan Thiet"])
            elif stripped == "An Giang":
                names.extend(["Long Xuyên", "Long Xuyen"])
            elif stripped == "Kiên Giang":
                names.extend(["Rạch Giá", "Phú Quốc", "Phu Quoc"])
            elif stripped == "Tiền Giang":
                names.extend(["Mỹ Tho", "My Tho"])
            elif stripped == "Gia Lai":
                names.extend(["Pleiku"])
            elif stripped == "Lào Cai":
                names.extend(["Sa Pa", "Sapa"])
            for alias in names:
                self.prov_by_norm[norm_vi(alias)] = p

    @classmethod
    def load(cls) -> "VietnamGsoLookup":
        data = fetch_json("https://provinces.open-api.vn/api/?depth=3", cache_key="vn_provinces_d3", timeout=30)
        return cls(data)

    def resolve(self, province_hint: str, district_hint: str = "", ward_hint: str = "") -> dict[str, Any]:
        p = self.prov_by_norm.get(norm_vi(province_hint))
        if not p:
            p_norm = norm_vi(province_hint)
            for k, cand in self.prov_by_norm.items():
                if k and (k in p_norm or p_norm in k):
                    p = cand
                    break
        if not p:
            p = self.prov_by_norm["ho chi minh"]

        districts = p.get("districts") or []
        d_match = None
        dist_strip_re = re.compile(
            r"^(Thành phố|TP\.?|Thị xã|TX\.?|Quận|Q\.?|Huyện|H\.?|District)\s+",
            re.IGNORECASE,
        )
        d_norm = norm_vi(dist_strip_re.sub("", (district_hint or "").strip()).strip())
        if d_norm:
            for d in districts:
                dn = norm_vi(dist_strip_re.sub("", d["name"]).strip())
                if dn == d_norm or (d_norm.isdigit() and dn == d_norm):
                    d_match = d
                    break
            if not d_match:
                for d in districts:
                    dn = norm_vi(dist_strip_re.sub("", d["name"]).strip())
                    if len(d_norm) >= 2 and (d_norm in dn or dn in d_norm):
                        d_match = d
                        break
        district_matched = d_match is not None
        if not d_match and districts:
            d_match = districts[0]

        wards = (d_match or {}).get("wards") or []
        w_match = None
        ward_strip_re = re.compile(
            r"^(Phường|P\.?|Xã|X\.?|Thị trấn|TT\.?|Ward)\s+",
            re.IGNORECASE,
        )
        w_norm = norm_vi(ward_strip_re.sub("", (ward_hint or "").strip()).strip())
        if w_norm and wards:
            for w in wards:
                wn = norm_vi(ward_strip_re.sub("", w["name"]).strip())
                if wn == w_norm:
                    w_match = w
                    break
            if not w_match:
                for w in wards:
                    wn = norm_vi(ward_strip_re.sub("", w["name"]).strip())
                    if len(w_norm) >= 3 and (w_norm in wn or wn in w_norm):
                        w_match = w
                        break

        return {
            "provinceCode": str(p["code"]).zfill(2),
            "provinceName": p["name"],
            "districtCode": str(d_match["code"]).zfill(3) if d_match else "001",
            "districtName": d_match["name"] if d_match else "",
            "districtMatched": district_matched,
            "wardCode": str(w_match["code"]).zfill(5) if w_match else None,
            "wardName": w_match["name"] if w_match else "",
            "wardMatched": w_match is not None,
        }


def load_manifest() -> dict[str, Any]:
    return read_json(MANIFEST_PATH, {"assets": []})


def upsert_manifest_assets(category: str, records: list[dict[str, Any]]) -> None:
    manifest = load_manifest()
    by_id = {
        a["id"]: a
        for a in manifest.get("assets", [])
        if a.get("category") != category
    }
    for rec in records:
        rec_copy = dict(rec)
        rec_copy["category"] = category
        by_id[rec_copy["id"]] = rec_copy
    manifest["assets"] = sorted(by_id.values(), key=lambda x: (x["category"], x["id"]))
    manifest["totalAssets"] = len(manifest["assets"])
    manifest["totalBytes"] = sum(a.get("sizeBytes", 0) for a in manifest["assets"])
    write_json(MANIFEST_PATH, manifest)


def write_attributions_md() -> None:
    manifest = load_manifest()
    assets = manifest.get("assets", [])
    lines = [
        "# AnalogHub Seed Media Attributions",
        "",
        f"Total real media assets: **{len(assets)}** "
        f"({manifest.get('totalBytes', 0) / (1024 * 1024):.2f} MB total).",
        "",
        "All images in `scripts/seed/assets/` were collected from permissive open-license repositories "
        "(Wikimedia Commons / Openverse) or derived directly from those real photographs (thumbnails, web previews, contact sheets).",
        "",
        "| ID | Category | Object Key | License | Author | Source |",
        "|---|---|---|---|---|---|",
    ]
    for a in assets:
        if a.get("derivedFrom"):
            continue
        author = str(a.get("author", "")).replace("|", "/")[:60]
        lic = str(a.get("license", "")).replace("|", "/")
        src = a.get("sourcePage") or a.get("sourceUrl") or ""
        lines.append(f"| `{a['id']}` | `{a['category']}` | `{a['objectKey']}` | {lic} | {author} | [link]({src}) |")
    ATTRIBUTIONS_PATH.write_text("\n".join(lines) + "\n", encoding="utf-8")
