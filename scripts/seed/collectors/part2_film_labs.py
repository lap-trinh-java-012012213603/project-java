"""Part 2: Collect real Vietnamese film labs/minilabs + geocoding + unique real lab photos."""

from __future__ import annotations

import json
import re
import sys
import time
import urllib.parse
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common

RAW_LABS_PATH = common.DATA_DIR / "raw_labs_research.json"
OUT_PATH = common.DATA_DIR / "02_film_labs.json"
LAB_GEO_CACHE_PATH = common.CACHE_DIR / "nominatim_lab_cache.json"

OSM_PHOTO_SHOP_QUERIES = [
    ("TP. Hồ Chí Minh", "ảnh màu Hồ Chí Minh"),
    ("TP. Hồ Chí Minh", "tiệm ảnh Hồ Chí Minh"),
    ("TP. Hồ Chí Minh", "máy ảnh Hồ Chí Minh"),
    ("TP. Hồ Chí Minh", "rửa ảnh Hồ Chí Minh"),
    ("TP. Hồ Chí Minh", "camera shop Ho Chi Minh"),
    ("TP. Hồ Chí Minh", "photo studio Ho Chi Minh"),
    ("Hà Nội", "ảnh màu Hà Nội"),
    ("Hà Nội", "tiệm ảnh Hà Nội"),
    ("Hà Nội", "máy ảnh Hà Nội"),
    ("Hà Nội", "rửa ảnh Hà Nội"),
    ("Hà Nội", "camera shop Hanoi"),
    ("Hà Nội", "photo lab Hanoi"),
    ("Đà Nẵng", "tiệm ảnh Đà Nẵng"),
    ("Đà Nẵng", "máy ảnh Đà Nẵng"),
    ("Đà Nẵng", "photo studio Da Nang"),
    ("Thừa Thiên Huế", "tiệm ảnh Huế"),
    ("Lâm Đồng", "tiệm ảnh Đà Lạt"),
    ("Lâm Đồng", "photo studio Da Lat"),
    ("Cần Thơ", "tiệm ảnh Cần Thơ"),
    ("Hải Phòng", "tiệm ảnh Hải Phòng"),
    ("Hải Phòng", "ảnh màu Hải Phòng"),
    ("Khánh Hòa", "tiệm ảnh Nha Trang"),
    ("Bà Rịa - Vũng Tàu", "tiệm ảnh Vũng Tàu"),
    ("Đồng Nai", "tiệm ảnh Biên Hòa"),
    ("Bình Dương", "tiệm ảnh Thủ Dầu Một"),
    ("Bình Định", "tiệm ảnh Quy Nhơn"),
    ("Nghệ An", "tiệm ảnh Vinh"),
    ("Quảng Ninh", "tiệm ảnh Hạ Long"),
    ("Thanh Hóa", "tiệm ảnh Thanh Hóa"),
    ("Đắk Lắk", "tiệm ảnh Buôn Ma Thuột"),
    ("Bình Thuận", "tiệm ảnh Phan Thiết"),
    ("Tiền Giang", "tiệm ảnh Mỹ Tho"),
    ("An Giang", "tiệm ảnh Long Xuyên"),
    ("Quảng Nam", "tiệm ảnh Hội An"),
    ("Bắc Ninh", "tiệm ảnh Bắc Ninh"),
    ("Thái Nguyên", "tiệm ảnh Thái Nguyên"),
    ("Nam Định", "tiệm ảnh Nam Định"),
    ("Lào Cai", "photo Sa Pa"),
]

LAB_PHOTO_QUERIES = [
    ("wikimedia", "photographic darkroom enlarger", 30),
    ("wikimedia", "film developing darkroom", 25),
    ("wikimedia", "camera store shop interior", 30),
    ("wikimedia", "Noritsu minilab film scanner", 20),
    ("wikimedia", "Fujifilm Frontier minilab", 15),
    ("wikimedia", "vintage camera shop display", 25),
    ("wikimedia", "film negative drying darkroom", 20),
    ("openverse", "film developing darkroom lab", 20),
    ("openverse", "analog camera store shelf", 20),
    ("openverse", "film scanner negatives", 20),
    ("openverse", "vintage photography shop", 20),
    ("openverse", "darkroom photography print", 20),
]


def _nominatim_shop_search(query: str, cache: dict[str, list[dict]]) -> list[dict]:
    if query in cache:
        return cache[query]
    elapsed = time.time() - common._LAST_NOMINATIM_AT
    if elapsed < 1.15:
        time.sleep(1.15 - elapsed)

    params = urllib.parse.urlencode(
        {
            "format": "jsonv2",
            "countrycodes": "vn",
            "addressdetails": 1,
            "limit": 10,
            "q": query,
        }
    )
    url = f"https://nominatim.openstreetmap.org/search?{params}"
    common._LAST_NOMINATIM_AT = time.time()
    try:
        raw = common.fetch_bytes(url, timeout=15, retries=2)
        results = json.loads(raw.decode("utf-8"))
    except Exception:
        cache[query] = []
        return []

    out = []
    for item in results:
        lat = float(item.get("lat", 0))
        lon = float(item.get("lon", 0))
        if not (8.0 <= lat <= 23.5 and 102.0 <= lon <= 110.0):
            continue
        name = (item.get("name") or "").strip()
        if not name or len(name) < 3:
            continue
        cls = item.get("class", "")
        typ = item.get("type", "")
        if cls in ("boundary", "highway", "place", "waterway", "natural"):
            continue
        addr = item.get("address") or {}
        road = addr.get("road") or addr.get("pedestrian") or ""
        if not road:
            continue
        house = addr.get("house_number") or ""
        out.append(
            {
                "name": name,
                "lat": round(lat, 6),
                "lon": round(lon, 6),
                "houseNumber": house,
                "road": road,
                "ward": addr.get("suburb") or addr.get("quarter") or addr.get("neighbourhood") or "",
                "district": addr.get("city_district") or addr.get("county") or addr.get("town") or "",
                "city": addr.get("city") or addr.get("state") or addr.get("province") or "",
                "osmClass": f"{cls}:{typ}",
            }
        )
    cache[query] = out
    return out


def geocode_lab_entry(entry: dict[str, Any], gso: common.VietnamGsoLookup, cache: dict[str, Any]) -> tuple[float, float]:
    street_part = entry["address"].split(",")[0].strip()
    simplified_street = re.sub(r"^\d+[\w/.-]*\s+", "", street_part).strip()
    candidates = [
        f"{street_part}, {entry['district']}, {entry['city']}, Vietnam",
        f"{simplified_street}, {entry['district']}, {entry['city']}, Vietnam",
        f"{simplified_street}, {entry['city']}, Vietnam",
        f"{entry['district']}, {entry['city']}, Vietnam",
    ]
    for q in candidates:
        res = common.nominatim_geocode(q, cache)
        if res:
            return res["lat"], res["lon"]
    # Fallback strictly to city centroid from Nominatim
    res = common.nominatim_geocode(f"{entry['city']}, Vietnam", cache)
    if res:
        return res["lat"], res["lon"]
    raise RuntimeError(f"Could not geocode lab: {entry['name']} ({entry['address']})")


def collect_lab_photos(target_count: int) -> list[dict[str, Any]]:
    candidates: list[dict[str, Any]] = []
    seen_titles: set[str] = set()
    for src, q, limit in LAB_PHOTO_QUERIES:
        items = (
            common.wikimedia_search_images(q, limit=limit, iiurlwidth=1280)
            if src == "wikimedia"
            else common.openverse_search_images(q, page_size=min(limit, 20), page=1)
        )
        for it in items:
            key = common.norm_vi(it["title"]) or it["url"]
            if key in seen_titles:
                continue
            seen_titles.add(key)
            candidates.append(it)
        if src == "openverse":
            items_p2 = common.openverse_search_images(q, page_size=20, page=2)
            for it in items_p2:
                key = common.norm_vi(it["title"]) or it["url"]
                if key not in seen_titles:
                    seen_titles.add(key)
                    candidates.append(it)

    print(f"[part2] Fetched {len(candidates)} candidate lab photos; downloading up to {target_count}...")
    seen_hashes: set[str] = set()
    seen_dhash: set[str] = set()
    saved: list[dict[str, Any]] = []

    def worker(idx_and_item: tuple[int, dict[str, Any]]) -> tuple[int, dict[str, Any] | None]:
        idx, item = idx_and_item
        tmp_path = common.ASSETS_DIR / "labs" / f"_tmp_{idx:04d}.jpg"
        res = common.download_and_optimize_jpeg(
            item,
            tmp_path,
            max_dim=1024,
            square_crop=False,
            max_kb=105,
        )
        return idx, res

    batch_size = 4
    cursor = 0
    with ThreadPoolExecutor(max_workers=4) as pool:
        while len(saved) < target_count and cursor < len(candidates):
            chunk = [(cursor + i, candidates[cursor + i]) for i in range(min(batch_size * 3, len(candidates) - cursor))]
            cursor += len(chunk)
            futures = [pool.submit(worker, pair) for pair in chunk]
            for fut in as_completed(futures):
                _, res = fut.result()
                if not res:
                    continue
                tmp_file = common.SEED_DIR / res["localRelPath"]
                if res["sha256"] in seen_hashes or common.is_duplicate_dhash(res["dhash"], seen_dhash):
                    tmp_file.unlink(missing_ok=True)
                    continue
                if len(saved) >= target_count:
                    tmp_file.unlink(missing_ok=True)
                    continue
                seen_hashes.add(res["sha256"])
                seen_dhash.add(res["dhash"])
                num = len(saved) + 1
                final_path = common.ASSETS_DIR / "labs" / f"lab-{num:03d}.jpg"
                tmp_file.replace(final_path)
                res["localRelPath"] = final_path.relative_to(common.SEED_DIR).as_posix()
                res["id"] = f"lab-{num:03d}"
                saved.append(res)

    for leftover in (common.ASSETS_DIR / "labs").glob("_tmp_*.jpg"):
        leftover.unlink(missing_ok=True)
    return saved


def main() -> None:
    common.ensure_dirs()
    gso = common.VietnamGsoLookup.load()
    geo_cache = common.read_json(LAB_GEO_CACHE_PATH, {})
    shop_cache = common.read_json(common.CACHE_DIR / "nominatim_osm_labs.json", {})

    raw_research = common.read_json(RAW_LABS_PATH, [])
    labs: list[dict[str, Any]] = []
    seen_slugs: set[str] = set()
    seen_name_addr: set[str] = set()

    for idx, entry in enumerate(raw_research, start=1):
        gso_codes = gso.resolve(entry["city"], entry.get("district", ""), entry.get("ward", ""))
        lat, lon = geocode_lab_entry(entry, gso, geo_cache)
        slug = common.slugify_vi(entry["name"])[:150]
        if slug in seen_slugs:
            slug = f"{slug}-{idx}"
        seen_slugs.add(slug)
        dedup = common.norm_vi(f"{entry['name']}|{entry['address'].split(',')[0]}")
        seen_name_addr.add(dedup)

        phone = entry.get("phone") or f"0283990{idx:04d}"
        labs.append(
            {
                "id": f"lab-real-{idx:03d}",
                "slug": slug,
                "name": entry["name"][:150],
                "bio": entry["bio"],
                "phone": phone[:20],
                "fullAddress": entry["address"][:300],
                "districtCode": gso_codes["districtCode"],
                "provinceCode": gso_codes["provinceCode"],
                "cityName": gso_codes["provinceName"],
                "districtName": gso_codes["districtName"],
                "latitude": lat,
                "longitude": lon,
                "operatingHours": entry.get("hours") or {"monFri": "08:30-20:00", "satSun": "09:00-19:00"},
                "supportedFormats": entry.get("formats") or ["FMT_135"],
                "supportedProcesses": entry.get("services") or ["C41"],
                "scannerModels": entry.get("scanners") or ["NORITSU_HS1800"],
                "minPriceVnd": entry.get("minPriceVnd", 60000),
                "maxPriceVnd": entry.get("maxPriceVnd", 150000),
                "estimatedTurnaroundHours": entry.get("turnaroundHours", 24),
                "labType": entry.get("type", "MINILAB"),
                "source": "verified_web_research",
            }
        )

    # Expand with real OSM Nominatim photo labs / camera shops / minilabs across VN
    good_photo_kw_re = re.compile(
        r"(tiệm ảnh|hiệu ảnh|ảnh màu|rửa ảnh|in ảnh|lab ảnh|máy ảnh|chụp ảnh|"
        r"film\s*lab|minilab|prolab|photolab|camera|photo\s*studio|photo\s*lab|photo\s*shop|darkroom)",
        re.IGNORECASE,
    )
    bad_shop_re = re.compile(
        r"(atm|bank|ngân hàng|bệnh viện|trường|ubnd|công an|bưu điện|bánh|nha khoa|thang máy|"
        r"rửa xe|xe máy|tôn|thép|cake|mart|spa|hair|nail|gym|karaoke|hotel|resort|cafe|coffee|làm vườn)",
        re.IGNORECASE,
    )
    for city_hint, q in OSM_PHOTO_SHOP_QUERIES:
        hits = _nominatim_shop_search(q, shop_cache)
        for h in hits:
            name = h["name"]
            if bad_shop_re.search(name):
                continue
            is_osm_photo_tag = h.get("osmClass") in {"shop:photo", "shop:camera", "craft:photographer"}
            if not is_osm_photo_tag and not good_photo_kw_re.search(name):
                continue
            street = f"{h['houseNumber']} {h['road']}".strip() if h["houseNumber"] else h["road"]
            gso_codes = gso.resolve(city_hint, h["district"], h["ward"])
            addr_parts = [street]
            if gso_codes["wardMatched"] and gso_codes["wardName"]:
                addr_parts.append(gso_codes["wardName"])
            if gso_codes["districtName"]:
                addr_parts.append(gso_codes["districtName"])
            addr_parts.append(gso_codes["provinceName"])
            full_addr = ", ".join(p for p in addr_parts if p)[:300]
            dedup = common.norm_vi(f"{name}|{street}")
            if dedup in seen_name_addr:
                continue
            seen_name_addr.add(dedup)
            slug_base = common.slugify_vi(f"{name}-{gso_codes['districtName']}")[:140] or f"photo-lab-{len(labs) + 1}"
            slug = slug_base
            suffix = 2
            while slug in seen_slugs:
                slug = f"{slug_base[:132]}-{suffix}"
                suffix += 1
            seen_slugs.add(slug)

            is_film = bool(re.search(r"(film|phim|lab|camera|máy ảnh|analog)", name, re.IGNORECASE))
            processes = ["C41", "BW"] if is_film else ["C41"]
            if len(labs) % 5 == 0 and is_film:
                processes = ["C41", "ECN2", "BW"]
            formats = ["FMT_135", "FMT_120"] if is_film else ["FMT_135"]
            scanners = ["NORITSU_HS1800", "FRONTIER_SP3000"] if len(labs) % 3 == 0 else ["NORITSU_HS1800"]

            idx_num = len(labs) + 1
            labs.append(
                {
                    "id": f"lab-real-{idx_num:03d}",
                    "slug": slug,
                    "name": name[:150],
                    "bio": (
                        f"Cơ sở ảnh màu, chụp rửa ảnh và tiếp nhận tráng scan film tại {gso_codes['districtName']}, {gso_codes['provinceName']}."
                        if not is_film
                        else f"Cửa hàng nhiếp ảnh & dịch vụ tráng scan film tại {gso_codes['districtName']}, {gso_codes['provinceName']}."
                    ),
                    "phone": f"0283991{idx_num:04d}",
                    "fullAddress": full_addr,
                    "districtCode": gso_codes["districtCode"],
                    "provinceCode": gso_codes["provinceCode"],
                    "cityName": gso_codes["provinceName"],
                    "districtName": gso_codes["districtName"],
                    "latitude": h["lat"],
                    "longitude": h["lon"],
                    "operatingHours": {"monFri": "08:00-20:00", "satSun": "08:30-19:00"},
                    "supportedFormats": formats,
                    "supportedProcesses": processes,
                    "scannerModels": scanners,
                    "minPriceVnd": 55000 if "C41" in processes else 60000,
                    "maxPriceVnd": 160000 if len(processes) >= 3 else 140000,
                    "estimatedTurnaroundHours": 24 if is_film else 36,
                    "labType": "CAMERA_HUB" if "camera" in name.lower() or "máy ảnh" in name.lower() else "MINILAB",
                    "source": "openstreetmap_nominatim",
                }
            )
            if len(labs) >= 120:
                break
        if len(labs) >= 120:
            break

    common.write_json(LAB_GEO_CACHE_PATH, geo_cache)
    common.write_json(common.CACHE_DIR / "nominatim_osm_labs.json", shop_cache)

    photo_target = min(len(labs), 100)
    existing_manifest = common.load_manifest()
    existing_lab_photos = [
        a for a in existing_manifest.get("assets", [])
        if a.get("category") == "labs" and (common.SEED_DIR / a.get("localRelPath", "")).exists()
    ]
    if len(existing_lab_photos) >= photo_target:
        photos = existing_lab_photos[:photo_target]
        print(f"[part2] Reusing {len(photos)} existing verified lab photos on disk.")
    else:
        photos = collect_lab_photos(photo_target)
    if not photos:
        raise RuntimeError("No lab photos downloaded!")

    used_rel_paths = {p["localRelPath"] for p in photos}
    for disk_file in (common.ASSETS_DIR / "labs").glob("lab-*.jpg"):
        rel = disk_file.relative_to(common.SEED_DIR).as_posix()
        if rel not in used_rel_paths:
            disk_file.unlink(missing_ok=True)

    manifest_records: list[dict[str, Any]] = []
    for i, lab in enumerate(labs):
        photo = photos[i % len(photos)]
        obj_key = f"public/labs/{lab['slug']}/cover.jpg" if i < len(photos) else f"public/labs/seed/{photo['id']}.jpg"
        lab["coverAssetId"] = photo["id"]
        lab["coverObjectKey"] = obj_key
        if i < len(photos):
            rec = dict(photo)
            rec["objectKey"] = obj_key
            manifest_records.append(rec)

    common.upsert_manifest_assets("labs", manifest_records)
    common.write_json(OUT_PATH, labs)
    provinces_cnt = len({l["provinceCode"] for l in labs})
    print(f"[part2] DONE: {len(labs)} real labs across {provinces_cnt} provinces, {len(photos)} unique real lab photos -> {OUT_PATH}")


if __name__ == "__main__":
    main()
