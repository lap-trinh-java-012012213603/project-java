"""Part 1: Collect real Vietnamese street addresses with official GSO codes & GPS coordinates."""

from __future__ import annotations

import json
import sys
import urllib.parse
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common

OUT_PATH = common.DATA_DIR / "01_geo_addresses.json"
NOMINATIM_CACHE_PATH = common.CACHE_DIR / "nominatim_geo_cache.json"

# Diverse real Vietnam cities/districts + landmark/street search queries for Nominatim
CITY_QUERIES = [
    ("TP. Hồ Chí Minh", "Quận 1", ["cafe Quan 1 Ho Chi Minh", "nha sach Quan 1 Ho Chi Minh", "Nguyen Hue Quan 1 Ho Chi Minh", "Le Loi Quan 1 Ho Chi Minh", "Tran Hung Dao Quan 1 Ho Chi Minh", "Hai Ba Trung Quan 1 Ho Chi Minh", "Nguyen Dinh Chieu Quan 1 Ho Chi Minh"]),
    ("TP. Hồ Chí Minh", "Quận 3", ["Vo Van Tan Quan 3 Ho Chi Minh", "Le Van Sy Quan 3 Ho Chi Minh", "Nguyen Thi Minh Khai Quan 3 Ho Chi Minh", "Nam Ky Khoi Nghia Quan 3 Ho Chi Minh", "Cach Mang Thang 8 Quan 3 Ho Chi Minh"]),
    ("TP. Hồ Chí Minh", "Quận Bình Thạnh", ["Phan Dang Luu Binh Thanh Ho Chi Minh", "Xo Viet Nghe Tinh Binh Thanh Ho Chi Minh", "Dinh Bo Linh Binh Thanh Ho Chi Minh", "Dien Bien Phu Binh Thanh Ho Chi Minh"]),
    ("TP. Hồ Chí Minh", "Quận Phú Nhuận", ["Phan Xich Long Phu Nhuan Ho Chi Minh", "Huynh Van Banh Phu Nhuan Ho Chi Minh", "Nguyen Van Troi Phu Nhuan Ho Chi Minh", "Hoang Van Thu Phu Nhuan Ho Chi Minh"]),
    ("TP. Hồ Chí Minh", "TP. Thủ Đức", ["Thao Dien Thu Duc Ho Chi Minh", "Xuan Thuy Thao Dien Ho Chi Minh", "Vo Van Ngan Thu Duc Ho Chi Minh", "Le Van Viet Thu Duc Ho Chi Minh"]),
    ("TP. Hồ Chí Minh", "Quận 5", ["Tran Hung Dao Quan 5 Ho Chi Minh", "Nguyen Trai Quan 5 Ho Chi Minh", "An Duong Vuong Quan 5 Ho Chi Minh"]),
    ("TP. Hồ Chí Minh", "Quận 10", ["Su Van Hanh Quan 10 Ho Chi Minh", "Ba Thang Hai Quan 10 Ho Chi Minh", "Thanh Thai Quan 10 Ho Chi Minh"]),
    ("TP. Hồ Chí Minh", "Quận Tân Bình", ["Cong Hoa Tan Binh Ho Chi Minh", "Hoang Van Thu Tan Binh Ho Chi Minh", "Truong Chinh Tan Binh Ho Chi Minh"]),
    ("TP. Hồ Chí Minh", "Quận 7", ["Nguyen Van Linh Quan 7 Ho Chi Minh", "Nguyen Thi Thap Quan 7 Ho Chi Minh", "Ton Dat Tien Quan 7 Ho Chi Minh"]),
    ("Hà Nội", "Quận Hoàn Kiếm", ["Hang Bong Hoan Kiem Ha Noi", "Trang Tien Hoan Kiem Ha Noi", "Ly Thuong Kiet Hoan Kiem Ha Noi", "Tran Hung Dao Hoan Kiem Ha Noi", "Hang Gai Hoan Kiem Ha Noi", "Hang Bac Hoan Kiem Ha Noi"]),
    ("Hà Nội", "Quận Ba Đình", ["Doi Can Ba Dinh Ha Noi", "Phan Dinh Phung Ba Dinh Ha Noi", "Kim Ma Ba Dinh Ha Noi", "Hoang Dieu Ba Dinh Ha Noi", "Giang Vo Ba Dinh Ha Noi"]),
    ("Hà Nội", "Quận Đống Đa", ["Tay Son Dong Da Ha Noi", "Xa Dan Dong Da Ha Noi", "Chua Boc Dong Da Ha Noi", "Nguyen Chi Thanh Dong Da Ha Noi", "Chua Lang Dong Da Ha Noi"]),
    ("Hà Nội", "Quận Tây Hồ", ["Xuan Dieu Tay Ho Ha Noi", "Thuy Khue Tay Ho Ha Noi", "Au Co Tay Ho Ha Noi", "Lac Long Quan Tay Ho Ha Noi"]),
    ("Hà Nội", "Quận Cầu Giấy", ["Xuan Thuy Cau Giay Ha Noi", "To Hieu Cau Giay Ha Noi", "Tran Thai Tong Cau Giay Ha Noi", "Cau Giay Ha Noi"]),
    ("Hà Nội", "Quận Hai Bà Trưng", ["Bach Mai Hai Ba Trung Ha Noi", "Pho Hue Hai Ba Trung Ha Noi", "Ba Trieu Hai Ba Trung Ha Noi", "Dai Co Viet Hai Ba Trung Ha Noi"]),
    ("Hà Nội", "Quận Thanh Xuân", ["Nguyen Trai Thanh Xuan Ha Noi", "Le Van Luong Thanh Xuan Ha Noi", "Khuat Duy Tien Thanh Xuan Ha Noi"]),
    ("Đà Nẵng", "Quận Hải Châu", ["Phan Chau Trinh Hai Chau Da Nang", "Bach Dang Hai Chau Da Nang", "Le Duan Hai Chau Da Nang", "Tran Phu Hai Chau Da Nang", "Nguyen Van Linh Da Nang"]),
    ("Đà Nẵng", "Quận Sơn Trà", ["Vo Nguyen Giap Son Tra Da Nang", "Ngo Quyen Son Tra Da Nang", "Pham Van Dong Da Nang"]),
    ("Thừa Thiên Huế", "TP. Huế", ["Le Loi Hue Vietnam", "Hung Vuong Hue Vietnam", "Phan Chu Trinh Hue Vietnam", "Nguyen Hue Hue Vietnam", "Tran Hung Dao Hue Vietnam"]),
    ("Quảng Nam", "TP. Hội An", ["Tran Phu Hoi An Vietnam", "Nguyen Thai Hoc Hoi An Vietnam", "Bach Dang Hoi An Vietnam", "Cua Dai Hoi An Vietnam"]),
    ("Lâm Đồng", "TP. Đà Lạt", ["Ha Huy Tap Da Lat", "Tran Phu Da Lat", "Phan Dinh Phung Da Lat", "Nguyen Chi Thanh Da Lat", "Ba Thang Hai Da Lat", "Ho Xuan Huong Da Lat"]),
    ("Cần Thơ", "Quận Ninh Kiều", ["Hoa Binh Ninh Kieu Can Tho", "Hai Ba Trung Ninh Kieu Can Tho", "Ba Thang Hai Ninh Kieu Can Tho", "Nguyen Van Cu Ninh Kieu Can Tho"]),
    ("Hải Phòng", "Quận Ngô Quyền", ["Tran Phu Ngo Quyen Hai Phong", "Le Hong Phong Hai Phong", "Lach Tray Hai Phong"]),
    ("Hải Phòng", "Quận Lê Chân", ["Me Linh Le Chan Hai Phong", "Ho Sen Le Chan Hai Phong", "To Hieu Hai Phong"]),
    ("Khánh Hòa", "TP. Nha Trang", ["Tran Phu Nha Trang", "Le Thanh Ton Nha Trang", "Thong Nhat Nha Trang", "Hung Vuong Nha Trang"]),
    ("Bà Rịa - Vũng Tàu", "TP. Vũng Tàu", ["Ha Long Vung Tau", "Thuy Van Vung Tau", "Le Loi Vung Tau", "Nguyen An Ninh Vung Tau"]),
    ("Đồng Nai", "TP. Biên Hòa", ["Pham Van Thuan Bien Hoa", "Nguyen Ai Quoc Bien Hoa", "Ha Huy Giap Bien Hoa"]),
    ("Bình Dương", "TP. Thủ Dầu Một", ["Dai lo Binh Duong Thu Dau Mot", "Cach Mang Thang 8 Thu Dau Mot", "Yersin Thu Dau Mot"]),
    ("Bình Định", "TP. Quy Nhơn", ["An Duong Vuong Quy Nhon", "Nguyen Tat Thanh Quy Nhon", "Xuan Dieu Quy Nhon"]),
    ("Nghệ An", "TP. Vinh", ["Quang Trung Vinh Nghe An", "Le Loi Vinh Nghe An", "Nguyen Van Cu Vinh Nghe An"]),
    ("Quảng Ninh", "TP. Hạ Long", ["Tran Quoc Nghien Ha Long", "Le Thanh Tong Ha Long", "Halong Marina Ha Long"]),
    ("Thanh Hóa", "TP. Thanh Hóa", ["Le Loi Thanh Hoa", "Tran Phu Thanh Hoa", "Dai lo Le Loi Thanh Hoa"]),
    ("Đắk Lắk", "TP. Buôn Ma Thuột", ["Nguyen Tat Thanh Buon Ma Thuot", "Le Duan Buon Ma Thuot", "Phan Chu Trinh Buon Ma Thuot"]),
    ("Bình Thuận", "TP. Phan Thiết", ["Tran Hung Dao Phan Thiet", "Nguyen Tat Thanh Phan Thiet", "Ton Duc Thang Phan Thiet"]),
    ("Tiền Giang", "TP. Mỹ Tho", ["Ap Bac My Tho", "Hung Vuong My Tho", "Ly Thuong Kiet My Tho"]),
    ("An Giang", "TP. Long Xuyên", ["Tran Hung Dao Long Xuyen", "Ha Hoang Ho Long Xuyen", "Ton Duc Thang Long Xuyen"]),
    ("Kiên Giang", "TP. Phú Quốc", ["Tran Hung Dao Duong Dong Phu Quoc", "30 Thang 4 Duong Dong Phu Quoc"]),
    ("Lào Cai", "Thị xã Sa Pa", ["Cau May Sa Pa", "Fansipan Sa Pa", "Thach Son Sa Pa"]),
    ("Ninh Bình", "TP. Ninh Bình", ["Tran Hung Dao Ninh Binh", "Le Dai Hanh Ninh Binh"]),
    ("Bắc Ninh", "TP. Bắc Ninh", ["Nguyen Gia Thieu Bac Ninh", "Tran Hung Dao Bac Ninh"]),
]


def _nominatim_multi(query: str, cache: dict[str, list[dict]]) -> list[dict]:
    if query in cache:
        return cache[query]
    import time

    elapsed = time.time() - common._LAST_NOMINATIM_AT
    if elapsed < 1.15:
        time.sleep(1.15 - elapsed)

    params = urllib.parse.urlencode(
        {
            "format": "jsonv2",
            "countrycodes": "vn",
            "addressdetails": 1,
            "limit": 6,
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
        addr = item.get("address") or {}
        road = addr.get("road") or addr.get("pedestrian") or addr.get("square") or ""
        house = addr.get("house_number") or ""
        amenity = item.get("name") or ""
        if not road and not amenity:
            continue
        out.append(
            {
                "lat": round(lat, 6),
                "lon": round(lon, 6),
                "name": amenity,
                "houseNumber": house,
                "road": road,
                "suburb": addr.get("suburb") or addr.get("quarter") or addr.get("neighbourhood") or "",
                "district": addr.get("city_district") or addr.get("county") or addr.get("town") or addr.get("city") or "",
                "city": addr.get("city") or addr.get("state") or addr.get("province") or "",
                "displayName": item.get("display_name", ""),
            }
        )
    cache[query] = out
    return out


def main() -> None:
    common.ensure_dirs()
    gso = common.VietnamGsoLookup.load()
    cache = common.read_json(NOMINATIM_CACHE_PATH, {})

    records: list[dict] = []
    seen_keys: set[str] = set()
    total_queries = sum(len(qs) for _, _, qs in CITY_QUERIES)
    q_idx = 0

    for city_hint, dist_hint, queries in CITY_QUERIES:
        for q in queries:
            q_idx += 1
            hits = _nominatim_multi(q, cache)
            if q_idx % 20 == 0 or q_idx == total_queries:
                common.write_json(NOMINATIM_CACHE_PATH, cache)
                print(f"[part1] Query {q_idx}/{total_queries}: collected {len(records)} unique addresses")
            for h in hits:
                road = h["road"] or h["name"]
                if not road:
                    continue
                prefix = f"{h['houseNumber']} {road}".strip() if h["houseNumber"] else (f"{h['name']}, {road}" if h["name"] and h["name"] != road else road)

                # Extract district & ward hints from structured address AND comma tokens of displayName
                tokens = [t.strip() for t in (h.get("displayName") or "").split(",") if t.strip()]
                dist_candidates = [h.get("district") or ""]
                ward_candidates = [h.get("suburb") or ""]
                for tok in tokens:
                    nt = common.norm_vi(tok)
                    if nt.startswith(("quan ", "huyen ", "thi xa ", "thanh pho ", "tp ")):
                        dist_candidates.append(tok)
                    elif nt.startswith(("phuong ", "xa ", "thi tran ")):
                        ward_candidates.append(tok)

                gso_codes = None
                for dc in dist_candidates:
                    if not dc:
                        continue
                    cand = gso.resolve(city_hint, dc, "")
                    if cand["districtMatched"]:
                        gso_codes = cand
                        break
                if not gso_codes:
                    gso_codes = gso.resolve(city_hint, dist_hint, "")

                for wc in ward_candidates:
                    if not wc:
                        continue
                    cand_w = gso.resolve(city_hint, gso_codes["districtName"], wc)
                    if cand_w["wardMatched"]:
                        gso_codes = cand_w
                        break

                parts = [prefix]
                if gso_codes["wardMatched"] and gso_codes["wardName"]:
                    parts.append(gso_codes["wardName"])
                if gso_codes["districtName"]:
                    parts.append(gso_codes["districtName"])
                parts.append(gso_codes["provinceName"])
                full_address = ", ".join(p for p in parts if p)[:295]

                dedup_key = common.norm_vi(f"{prefix}|{gso_codes['districtCode']}|{gso_codes['provinceCode']}")
                if not dedup_key or dedup_key in seen_keys:
                    continue
                seen_keys.add(dedup_key)

                records.append(
                    {
                        "id": f"addr-{len(records) + 1:04d}",
                        "fullAddress": full_address,
                        "street": prefix[:180],
                        "wardCode": gso_codes["wardCode"],
                        "wardName": gso_codes["wardName"],
                        "districtCode": gso_codes["districtCode"],
                        "districtName": gso_codes["districtName"],
                        "provinceCode": gso_codes["provinceCode"],
                        "provinceName": gso_codes["provinceName"],
                        "latitude": h["lat"],
                        "longitude": h["lon"],
                        "source": "openstreetmap_nominatim",
                    }
                )

    common.write_json(NOMINATIM_CACHE_PATH, cache)
    common.write_json(OUT_PATH, records)
    provinces_covered = len({r["provinceCode"] for r in records})
    print(f"[part1] DONE: {len(records)} real VN addresses across {provinces_covered} provinces -> {OUT_PATH}")


if __name__ == "__main__":
    main()
