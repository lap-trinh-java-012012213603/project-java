"""Part 5: Download real CC/PD film photography & Vietnam scans, create orig/preview/thumb + stitched contact sheets + CV QC metrics."""

from __future__ import annotations

import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common

OUT_PATH = common.DATA_DIR / "05_archive_photos.json"

# (src, query, theme, is_bw, location_vi, stock_code, camera_model, lens_model, iso, limit)
SCAN_THEMES = [
    ("openverse", "Kodak Portra 400 film photography", "portra-street", False, "TP. Hồ Chí Minh", "KODAK_PORTRA_400", "Nikon FM2n", "Nikkor 50mm f/1.4 AI-S", 400, 18),
    ("openverse", "Ilford HP5 black and white film street", "bw-street", True, "Hà Nội", "ILFORD_HP5_PLUS", "Leica M6", "Summicron-M 35mm f/2", 400, 18),
    ("openverse", "CineStill 800T night neon film", "night-neon", False, "Quận 1, TP. Hồ Chí Minh", "CINESTILL_800T", "Contax T2", "Zeiss Sonnar 38mm f/2.8", 800, 15),
    ("openverse", "Kodak Tri-X 400 monochrome street", "trix-mono", True, "Phố cổ Hà Nội", "KODAK_TRIX_400", "Olympus OM-1", "Zuiko 50mm f/1.4", 400, 15),
    ("openverse", "Kodak Gold 200 warm film sunlight", "gold-warm", False, "Đà Lạt", "KODAK_GOLD_200", "Canon AE-1", "Canon FD 50mm f/1.4", 200, 16),
    ("openverse", "Kodak Ektar 100 landscape film", "ektar-landscape", False, "Đà Nẵng", "KODAK_EKTAR_100", "Mamiya RB67 Pro S", "Sekor C 90mm f/3.8", 100, 14),
    ("openverse", "Fujifilm Velvia slide nature landscape", "velvia-slide", False, "Vịnh Hạ Long", "FUJI_VELVIA_50", "Hasselblad 500C/M", "Zeiss Planar 80mm f/2.8", 50, 14),
    ("openverse", "medium format 120 film portrait", "portrait-120", False, "Quận 3, TP. Hồ Chí Minh", "KODAK_PORTRA_160_120", "Rolleiflex 3.5F", "Zeiss Planar 75mm f/3.5", 160, 14),
    ("wikimedia", "Ho Chi Minh City Saigon street life", "saigon-street", False, "TP. Hồ Chí Minh", "KODAK_ULTRAMAX_400", "Pentax K1000", "SMC Pentax 50mm f/1.7", 400, 15),
    ("wikimedia", "Hanoi Old Quarter Vietnam street", "hanoi-quarter", False, "Hoàn Kiếm, Hà Nội", "FUJI_C200", "Nikon FE2", "Nikkor 35mm f/2 AI-S", 200, 15),
    ("wikimedia", "Hoi An ancient town lanterns Vietnam", "hoi-an", False, "Hội An, Quảng Nam", "CINESTILL_800T", "Minolta X-700", "Minolta MD 50mm f/1.7", 800, 12),
    ("wikimedia", "Hue Imperial City Vietnam", "hue-heritage", False, "TP. Huế", "KODAK_VISION3_250D", "Canonet QL17 GIII", "Canon 40mm f/1.7", 250, 12),
    ("wikimedia", "Da Lat Vietnam pine hills lake", "dalat-hills", False, "TP. Đà Lạt", "FUJI_PRO_400H_120", "Bronica SQ-A", "Zenzanon 80mm f/2.8", 400, 12),
    ("wikimedia", "Sa Pa Vietnam terraced rice fields", "sapa-terraces", False, "Sa Pa, Lào Cai", "KODAK_EKTACHROME_E100", "Nikon F3 HP", "Nikkor 28mm f/2.8 AI-S", 100, 12),
    ("wikimedia", "Mekong Delta Vietnam floating market", "mekong-river", False, "Cần Thơ", "KODAK_GOLD_200", "Olympus Mju II", "Zuiko 35mm f/2.8", 200, 12),
    ("wikimedia", "Ha Long Bay Vietnam boats mist", "halong-bay", False, "Hạ Long, Quảng Ninh", "FUJI_PROVIA_100F", "Leica M3", "Summicron 50mm f/2", 100, 12),
    ("openverse", "analog film photography coffee shop rain", "cafe-analog", False, "Phú Nhuận, TP. Hồ Chí Minh", "FUJI_SUPERIA_400", "Contax Aria", "Zeiss Planar 50mm f/1.4", 400, 14),
    ("openverse", "vintage railway train film photography", "railway-film", True, "Ga Hà Nội", "KODAK_DOUBLE_X_5222", "Pentax Spotmatic", "Takumar 50mm f/1.4", 250, 12),
]


def main() -> None:
    common.ensure_dirs()
    target_scans = 156

    theme_buckets: list[tuple[tuple, list[dict[str, Any]]]] = []
    seen_urls: set[str] = set()
    for t in SCAN_THEMES:
        src, q, theme, is_bw, loc_vi, stock_code, cam, lens, iso, limit = t
        items = (
            common.wikimedia_search_images(q, limit=limit + 6, iiurlwidth=1280)
            if src == "wikimedia"
            else common.openverse_search_images(q, page_size=20, page=1)
        )
        if src == "openverse":
            items += common.openverse_search_images(q, page_size=20, page=2)
        filtered = []
        for it in items:
            u = it.get("preferred_url") or it.get("url")
            if u and u not in seen_urls:
                seen_urls.add(u)
                filtered.append(it)
        theme_buckets.append((t, filtered))

    seen_hashes: set[str] = set()
    seen_dhash: set[str] = set()
    scans_out: list[dict[str, Any]] = []
    manifest_records: list[dict[str, Any]] = []

    def process_candidate(item: dict[str, Any], idx_hint: int) -> dict[str, Any] | None:
        tmp_orig = common.ASSETS_DIR / "archive" / f"_tmp_{idx_hint:04d}_orig.jpg"
        return common.download_and_optimize_jpeg(
            item, tmp_orig, max_dim=1200, square_crop=False, max_kb=98
        )

    # Interleave across themes to keep wide variety even if capped at target_scans
    max_per_theme = 10
    cursor_by_theme = [0] * len(theme_buckets)
    count_by_theme = [0] * len(theme_buckets)
    round_num = 0
    while len(scans_out) < target_scans and round_num < 35:
        round_num += 1
        batch_jobs = []
        for ti, (tmeta, cand_list) in enumerate(theme_buckets):
            if count_by_theme[ti] >= max_per_theme or cursor_by_theme[ti] >= len(cand_list):
                continue
            cand = cand_list[cursor_by_theme[ti]]
            cursor_by_theme[ti] += 1
            batch_jobs.append((ti, tmeta, cand))

        if not batch_jobs:
            break

        with ThreadPoolExecutor(max_workers=4) as pool:
            futs = {
                pool.submit(process_candidate, cand, round_num * 100 + ti): (ti, tmeta, cand)
                for ti, tmeta, cand in batch_jobs
            }
            for fut in as_completed(futs):
                ti, tmeta, _cand = futs[fut]
                res = fut.result()
                if not res:
                    continue
                tmp_file = common.SEED_DIR / res["localRelPath"]
                if res["sha256"] in seen_hashes or common.is_duplicate_dhash(res["dhash"], seen_dhash):
                    tmp_file.unlink(missing_ok=True)
                    continue
                if len(scans_out) >= target_scans or count_by_theme[ti] >= max_per_theme:
                    tmp_file.unlink(missing_ok=True)
                    continue

                seen_hashes.add(res["sha256"])
                seen_dhash.add(res["dhash"])
                count_by_theme[ti] += 1
                num = len(scans_out) + 1
                slug = f"scan-{num:03d}"

                orig_path = common.ASSETS_DIR / "archive" / f"{slug}_orig.jpg"
                prev_path = common.ASSETS_DIR / "archive" / f"{slug}_preview.jpg"
                thumb_path = common.ASSETS_DIR / "archive" / f"{slug}_thumb.jpg"
                tmp_file.replace(orig_path)

                prev_meta = common.make_jpeg_variant(orig_path, prev_path, max_dim=800, max_kb=44)
                thumb_meta = common.make_jpeg_variant(orig_path, thumb_path, max_dim=320, max_kb=14)
                qc_metrics = common.compute_cv_qc_metrics(prev_path)

                _src, _q, theme, is_bw, loc_vi, stock_code, cam, lens, iso, _lim = tmeta

                orig_rec = {
                    **res,
                    "id": f"{slug}-orig",
                    "localRelPath": orig_path.relative_to(common.SEED_DIR).as_posix(),
                    "objectKey": f"private/tenants/seed-pool/frames/{slug}_original.jpg",
                }
                prev_rec = {
                    "id": f"{slug}-preview",
                    "derivedFrom": orig_rec["id"],
                    **prev_meta,
                    "objectKey": f"private/tenants/seed-pool/frames/{slug}_preview.jpg",
                    "source": orig_rec["source"],
                    "license": orig_rec["license"],
                }
                thumb_rec = {
                    "id": f"{slug}-thumb",
                    "derivedFrom": orig_rec["id"],
                    **thumb_meta,
                    "objectKey": f"private/tenants/seed-pool/frames/{slug}_thumb.jpg",
                    "source": orig_rec["source"],
                    "license": orig_rec["license"],
                }
                manifest_records.extend([orig_rec, prev_rec, thumb_rec])

                scans_out.append(
                    {
                        "id": slug,
                        "theme": theme,
                        "isBw": is_bw,
                        "locationVi": loc_vi,
                        "filmStockCode": stock_code,
                        "cameraModel": cam,
                        "lensModel": lens,
                        "iso": iso,
                        "widthPx": res["width"],
                        "heightPx": res["height"],
                        "origSizeBytes": res["sizeBytes"],
                        "origSha256": res["sha256"],
                        "origKey": orig_rec["objectKey"],
                        "webKey": prev_rec["objectKey"],
                        "thumbKey": thumb_rec["objectKey"],
                        "origRelPath": orig_rec["localRelPath"],
                        "webRelPath": prev_rec["localRelPath"],
                        "thumbRelPath": thumb_rec["localRelPath"],
                        "qc": qc_metrics,
                    }
                )

    for leftover in (common.ASSETS_DIR / "archive").glob("_tmp_*.jpg"):
        leftover.unlink(missing_ok=True)

    # Build 26 real stitched contact sheets from groups of 6 consecutive scans
    contact_sheets: list[dict[str, Any]] = []
    sheet_idx = 0
    for start in range(0, len(scans_out), 6):
        group = scans_out[start : start + 6]
        if len(group) < 4:
            break
        sheet_idx += 1
        sid = f"sheet-{sheet_idx:02d}"
        dest = common.ASSETS_DIR / "archive" / "contact-sheets" / f"{sid}.jpg"
        thumb_paths = [common.SEED_DIR / g["thumbRelPath"] for g in group]
        roll_label = f"ROLL-{sheet_idx:03d} ({group[0]['locationVi']})"
        stock_label = group[0]["filmStockCode"]
        cs_meta = common.build_contact_sheet(thumb_paths, dest, roll_label, stock_label, max_kb=110)
        obj_key = f"private/tenants/seed-pool/contact-sheets/{sid}.jpg"
        manifest_records.append(
            {
                "id": sid,
                "derivedFrom": ",".join(g["id"] for g in group),
                **cs_meta,
                "objectKey": obj_key,
                "source": "derived_contact_sheet",
                "license": "CC-BY-SA",
            }
        )
        contact_sheets.append(
            {
                "id": sid,
                "objectKey": obj_key,
                "localRelPath": cs_meta["localRelPath"],
                "sizeBytes": cs_meta["sizeBytes"],
                "scanIds": [g["id"] for g in group],
                "filmStockCode": stock_label,
                "cameraModel": group[0]["cameraModel"],
                "lensModel": group[0]["lensModel"],
                "locationVi": group[0]["locationVi"],
            }
        )

    common.upsert_manifest_assets("archive", manifest_records)
    common.write_json(OUT_PATH, {"scans": scans_out, "contactSheets": contact_sheets})
    print(f"[part5] DONE: {len(scans_out)} real film scans (orig/preview/thumb) + {len(contact_sheets)} stitched contact sheets -> {OUT_PATH}")


if __name__ == "__main__":
    main()
