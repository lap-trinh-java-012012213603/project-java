"""Part 6: Collect real CC/PD portraits (avatars), parcel proof-of-delivery photos, and dispute evidence photos."""

from __future__ import annotations

import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common

OUT_PATH = common.DATA_DIR / "06_ops_media.json"

AVATAR_QUERIES = [
    ("openverse", "portrait photographer headshot smiling", 20),
    ("openverse", "young asian portrait headshot outdoor", 20),
    ("openverse", "street photographer holding camera portrait", 20),
    ("openverse", "creative artist portrait natural light", 20),
    ("openverse", "asian woman portrait cafe natural light", 20),
    ("openverse", "asian man portrait glasses smiling", 20),
    ("wikimedia", "photographer holding film camera portrait", 25),
]

POD_QUERIES = [
    ("wikimedia", "cardboard box package", 20),
    ("wikimedia", "postal parcel delivery", 20),
    ("wikimedia", "delivery motorcycle courier", 20),
    ("openverse", "cardboard box", 20),
    ("openverse", "parcel delivery box", 20),
]

EVIDENCE_QUERIES = [
    ("wikimedia", "35mm film negatives", 20),
    ("wikimedia", "photographic negative strip", 20),
    ("wikimedia", "camera shutter curtain", 20),
    ("openverse", "film negatives strip", 20),
    ("openverse", "vintage camera lens scratch", 20),
]


def _collect_group(
    group_name: str,
    folder: str,
    prefix: str,
    s3_prefix: str,
    queries: list[tuple[str, str, int]],
    target: int,
    *,
    max_dim: int,
    square_crop: bool,
    max_kb: int,
) -> list[dict[str, Any]]:
    candidates: list[dict[str, Any]] = []
    seen_u: set[str] = set()
    for src, q, limit in queries:
        items = (
            common.wikimedia_search_images(q, limit=limit, iiurlwidth=800)
            if src == "wikimedia"
            else common.openverse_search_images(q, page_size=20, page=1)
        )
        if src == "openverse":
            items += common.openverse_search_images(q, page_size=20, page=2)
        for it in items:
            u = it.get("preferred_url") or it.get("url")
            if u and u not in seen_u:
                seen_u.add(u)
                candidates.append(it)

    seen_hashes: set[str] = set()
    seen_dhash: set[str] = set()
    saved: list[dict[str, Any]] = []
    cursor = 0

    def worker(pair: tuple[int, dict[str, Any]]) -> dict[str, Any] | None:
        idx, item = pair
        tmp = common.ASSETS_DIR / folder / f"_tmp_{idx:04d}.jpg"
        return common.download_and_optimize_jpeg(
            item, tmp, max_dim=max_dim, square_crop=square_crop, max_kb=max_kb
        )

    with ThreadPoolExecutor(max_workers=4) as pool:
        while len(saved) < target and cursor < len(candidates):
            chunk = [(cursor + i, candidates[cursor + i]) for i in range(min(12, len(candidates) - cursor))]
            cursor += len(chunk)
            futs = [pool.submit(worker, pair) for pair in chunk]
            for fut in as_completed(futs):
                res = fut.result()
                if not res:
                    continue
                tmp_file = common.SEED_DIR / res["localRelPath"]
                if res["sha256"] in seen_hashes or common.is_duplicate_dhash(res["dhash"], seen_dhash):
                    tmp_file.unlink(missing_ok=True)
                    continue
                if len(saved) >= target:
                    tmp_file.unlink(missing_ok=True)
                    continue
                seen_hashes.add(res["sha256"])
                seen_dhash.add(res["dhash"])
                num = len(saved) + 1
                fname = f"{prefix}-{num:03d}.jpg"
                final_path = common.ASSETS_DIR / folder / fname
                tmp_file.replace(final_path)
                res["localRelPath"] = final_path.relative_to(common.SEED_DIR).as_posix()
                res["id"] = f"{prefix}-{num:03d}"
                res["objectKey"] = f"{s3_prefix}/{fname}"
                saved.append(res)

    for leftover in (common.ASSETS_DIR / folder).glob("_tmp_*.jpg"):
        leftover.unlink(missing_ok=True)
    print(f"[part6:{group_name}] Collected {len(saved)}/{target} real photos")
    return saved


def main() -> None:
    common.ensure_dirs()
    existing_manifest = common.load_manifest()
    existing_avatars = [
        a for a in existing_manifest.get("assets", [])
        if a.get("category") == "avatars" and (common.SEED_DIR / a.get("localRelPath", "")).exists()
    ]
    if len(existing_avatars) >= 85:
        avatars = existing_avatars
        print(f"[part6:avatars] Reusing {len(avatars)} existing avatar photos on disk.")
    else:
        avatars = _collect_group(
            "avatars", "avatars", "avatar", "public/avatars/seed",
            AVATAR_QUERIES, 90, max_dim=320, square_crop=True, max_kb=22,
        )
    pods = _collect_group(
        "pod", "pod", "pod", "public/community/seed/pod",
        POD_QUERIES, 16, max_dim=800, square_crop=False, max_kb=45,
    )
    evidences = _collect_group(
        "evidence", "evidence", "ev", "public/community/seed/evidence",
        EVIDENCE_QUERIES, 18, max_dim=800, square_crop=False, max_kb=48,
    )

    common.upsert_manifest_assets("avatars", avatars)
    common.upsert_manifest_assets("pod", pods)
    common.upsert_manifest_assets("evidence", evidences)
    common.write_json(
        OUT_PATH,
        {
            "avatars": [{"id": a["id"], "objectKey": a["objectKey"], "localRelPath": a["localRelPath"]} for a in avatars],
            "pods": [{"id": p["id"], "objectKey": p["objectKey"], "localRelPath": p["localRelPath"]} for p in pods],
            "evidences": [{"id": e["id"], "objectKey": e["objectKey"], "localRelPath": e["localRelPath"]} for e in evidences],
        },
    )
    print(f"[part6] DONE: {len(avatars)} avatars, {len(pods)} POD, {len(evidences)} evidence -> {OUT_PATH}")


if __name__ == "__main__":
    main()
