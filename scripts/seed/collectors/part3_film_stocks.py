"""Part 3: Curate 100+ real film stocks and collect real film roll/box photographs."""

from __future__ import annotations

import re
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common

OUT_PATH = common.DATA_DIR / "03_film_stocks.json"

# Format: (code, brand, name, iso, film_format, process_type, color_balance, grain_level, tags, wm_query)
REAL_FILM_STOCKS: list[tuple[str, str, str, int, str, str, str, str, list[str], str]] = [
    # 8 core V5 stocks
    ("KODAK_GOLD_200", "Kodak", "Kodak Gold 200", 200, "FMT_135", "C41", "Ấm áp, dịu da (Daylight)", "Mịn vừa", ["ấm áp", "nắng đẹp", "đời thường"], "Kodak Gold 200 film"),
    ("KODAK_PORTRA_400", "Kodak", "Kodak Portra 400", 400, "FMT_135", "C41", "Trung tính ấm, chuyển sắc chân dung mượt", "Siêu mịn", ["chân dung", "ánh sáng tự nhiên", "đa dụng"], "Kodak Portra 400"),
    ("KODAK_ULTRAMAX_400", "Kodak", "Kodak UltraMax 400", 400, "FMT_135", "C41", "Tươi tắn, hơi rực xanh vàng", "Trung bình", ["du lịch", "đường phố", "tiết kiệm"], "Kodak UltraMax 400"),
    ("FUJI_C200", "Fujifilm", "Fujicolor C200", 200, "FMT_135", "C41", "Hoài cổ ngả xanh dịu (Fuji tone)", "Mịn vừa", ["nhẹ nhàng", "phong cảnh", "hoài cổ"], "Fujicolor C200"),
    ("FUJI_SUPERIA_400", "Fujifilm", "Fujicolor Superia X-TRA 400", 400, "FMT_135", "C41", "Xanh lá và đỏ nổi khối tương phản tốt", "Trung bình", ["đường phố", "trời râm", "ban chiều"], "Fujifilm Superia 400"),
    ("ILFORD_HP5_PLUS", "Ilford", "Ilford HP5 Plus 400", 400, "FMT_135", "BW", "Đen trắng giàu chi tiết vùng tối", "Hạt cổ điển đẹp", ["đen trắng", "đẩy sáng tốt", "đời thường"], "Ilford HP5 Plus"),
    ("KODAK_VISION3_250D", "Kodak", "Kodak Vision3 250D", 250, "FMT_135", "ECN2", "Tông điện ảnh trung tính chuẩn Daylight", "Siêu mịn (ECN-2)", ["điện ảnh", "ngược sáng", "ECN-2"], "Kodak Vision3 250D"),
    ("CINESTILL_800T", "CineStill", "CineStill 800T", 800, "FMT_135", "C41", "Lạnh điện ảnh, quầng halation đỏ ở đèn neon", "Mịn", ["ban đêm", "đèn neon", "điện ảnh"], "CineStill 800T"),

    # Kodak Color Negative & Cinema & Slide & B&W
    ("KODAK_PORTRA_160", "Kodak", "Kodak Portra 160", 160, "FMT_135", "C41", "Da người tự nhiên, pastel nhẹ", "Siêu mịn", ["chân dung", "studio", "nắng nhẹ"], "Kodak Portra 160"),
    ("KODAK_PORTRA_160_120", "Kodak", "Kodak Portra 160 (120)", 160, "FMT_120", "C41", "Da người mượt, dải động rộng", "Cực mịn", ["chân dung", "khổ trung", "thời trang"], "Kodak Portra 160 120"),
    ("KODAK_PORTRA_400_120", "Kodak", "Kodak Portra 400 (120)", 400, "FMT_120", "C41", "Trung tính ấm, chuyển sắc mịn", "Siêu mịn", ["khổ trung", "cưới", "đa dụng"], "Kodak Portra 400 120"),
    ("KODAK_PORTRA_400_4X5", "Kodak", "Kodak Portra 400 (4x5 Sheet)", 400, "FMT_SHEET", "C41", "Trung tính chuẩn mực Large Format", "Không hạt", ["4x5", "kiến trúc", "chân dung"], "Kodak Portra sheet film"),
    ("KODAK_PORTRA_800", "Kodak", "Kodak Portra 800", 800, "FMT_135", "C41", "Ấm áp, giữ chi tiết thiếu sáng tốt", "Mịn vừa", ["thiếu sáng", "ban tối", "chân dung"], "Kodak Portra 800"),
    ("KODAK_PORTRA_800_120", "Kodak", "Kodak Portra 800 (120)", 800, "FMT_120", "C41", "Tông ấm rực nhẹ cho ánh sáng yếu", "Mịn", ["thiếu sáng", "khổ trung", "tiệc tối"], "Kodak Portra 800"),
    ("KODAK_EKTAR_100", "Kodak", "Kodak Ektar 100", 100, "FMT_135", "C41", "Rực rỡ, bão hòa màu cao, tương phản gắt", "Cực mịn", ["phong cảnh", "du lịch", "nắng gắt"], "Kodak Ektar 100"),
    ("KODAK_EKTAR_100_120", "Kodak", "Kodak Ektar 100 (120)", 100, "FMT_120", "C41", "Màu sắc sống động, chi tiết sắc bén", "Cực mịn", ["phong cảnh", "khổ trung", "kiến trúc"], "Kodak Ektar 100 120"),
    ("KODAK_EKTAR_100_4X5", "Kodak", "Kodak Ektar 100 (4x5 Sheet)", 100, "FMT_SHEET", "C41", "Độ phân giải cực cao, màu rực", "Không hạt", ["4x5", "phong cảnh", "mỹ thuật"], "Kodak Ektar sheet"),
    ("KODAK_GOLD_200_120", "Kodak", "Kodak Gold 200 (120)", 200, "FMT_120", "C41", "Vàng ấm hoài cổ kinh điển", "Mịn vừa", ["khổ trung", "nắng chiều", "tiết kiệm"], "Kodak Gold 200 120"),
    ("KODAK_COLORPLUS_200", "Kodak", "Kodak ColorPlus 200", 200, "FMT_135", "C41", "Vàng hoài cổ đặc trưng, tương phản vừa", "Trung bình", ["đời thường", "ngân sách", "vintage"], "Kodak ColorPlus 200"),
    ("KODAK_PRO_IMAGE_100", "Kodak", "Kodak Pro Image 100", 100, "FMT_135", "C41", "Da người trung thực, ít lệch màu nhiệt đới", "Mịn", ["chân dung", "ngoại cảnh", "bền nhiệt"], "Kodak Pro Image 100"),
    ("KODAK_TRIX_400", "Kodak", "Kodak Tri-X 400", 400, "FMT_135", "BW", "Đen trắng tương phản mạnh, chất báo chí", "Hạt gai góc", ["báo chí", "đường phố", "đen trắng"], "Kodak Tri-X 400"),
    ("KODAK_TRIX_400_120", "Kodak", "Kodak Tri-X 400 (120)", 400, "FMT_120", "BW", "Tương phản cổ điển, bóng sâu", "Hạt đẹp", ["khổ trung", "đen trắng", "chân dung"], "Kodak Tri-X 120"),
    ("KODAK_TRIX_320_4X5", "Kodak", "Kodak Tri-X 320 (4x5 Sheet)", 320, "FMT_SHEET", "BW", "Chuyển tông xám mượt chuẩn studio", "Mịn", ["4x5", "studio", "đen trắng"], "Kodak Tri-X"),
    ("KODAK_TMAX_100", "Kodak", "Kodak T-Max 100", 100, "FMT_135", "BW", "T-grain sắc nét cực cao, dải xám mịn", "Cực mịn", ["kiến trúc", "phong cảnh", "đen trắng"], "Kodak T-Max 100"),
    ("KODAK_TMAX_100_120", "Kodak", "Kodak T-Max 100 (120)", 100, "FMT_120", "BW", "Độ nét cao, ít hạt cho in khổ lớn", "Cực mịn", ["khổ trung", "kiến trúc", "mỹ thuật"], "Kodak T-Max 100"),
    ("KODAK_TMAX_400", "Kodak", "Kodak T-Max 400", 400, "FMT_135", "BW", "Hiện đại, sắc nét hơn Tri-X ở ISO 400", "Siêu mịn", ["đời thường", "thể thao", "đen trắng"], "Kodak T-Max 400"),
    ("KODAK_TMAX_400_120", "Kodak", "Kodak T-Max 400 (120)", 400, "FMT_120", "BW", "Chi tiết cao, thích hợp đẩy sáng", "Siêu mịn", ["khổ trung", "đẩy sáng", "đen trắng"], "Kodak T-Max 400"),
    ("KODAK_TMAX_P3200", "Kodak", "Kodak T-Max P3200", 3200, "FMT_135", "BW", "Chuyên trị ánh sáng cực yếu, push 3200+", "Hạt rõ", ["ban đêm", "sân khấu", "ISO cao"], "Kodak P3200"),
    ("KODAK_EKTACHROME_E100", "Kodak", "Kodak Ektachrome E100", 100, "FMT_135", "E6", "Dương bản màu sắc chuẩn xác, trắng tinh khiết", "Cực mịn", ["slide", "E-6", "phong cảnh"], "Kodak Ektachrome E100"),
    ("KODAK_EKTACHROME_E100_120", "Kodak", "Kodak Ektachrome E100 (120)", 100, "FMT_120", "E6", "Dương bản khổ trung rực rỡ, độ nét cao", "Cực mịn", ["slide", "khổ trung", "E-6"], "Kodak Ektachrome 120"),
    ("KODAK_EKTACHROME_E100_4X5", "Kodak", "Kodak Ektachrome E100 (4x5)", 100, "FMT_SHEET", "E6", "Slide khổ lớn ngắm trên bàn đèn", "Không hạt", ["4x5", "slide", "triển lãm"], "Kodak Ektachrome"),
    ("KODAK_VISION3_50D", "Kodak", "Kodak Vision3 50D", 50, "FMT_135", "ECN2", "Phim điện ảnh ban ngày mịn nhất thế giới", "Cực mịn (ECN-2)", ["điện ảnh", "nắng đẹp", "ECN-2"], "Kodak Vision3 50D"),
    ("KODAK_VISION3_200T", "Kodak", "Kodak Vision3 200T", 200, "FMT_135", "ECN2", "Cân bằng đèn Tungsten, chuyển sắc mềm", "Siêu mịn (ECN-2)", ["điện ảnh", "trong nhà", "ECN-2"], "Kodak Vision3 200T"),
    ("KODAK_VISION3_500T", "Kodak", "Kodak Vision3 500T", 500, "FMT_135", "ECN2", "Phim điện ảnh quay đêm Tungsten ISO 500", "Mịn (ECN-2)", ["ban đêm", "điện ảnh", "ECN-2"], "Kodak Vision3 500T"),
    ("KODAK_VISION3_500T_120", "Kodak", "Kodak Vision3 500T (120)", 500, "FMT_120", "ECN2", "Phim cine khổ trung chụp đêm tuyệt đẹp", "Mịn (ECN-2)", ["khổ trung", "ban đêm", "ECN-2"], "Kodak Vision3"),
    ("KODAK_DOUBLE_X_5222", "Kodak", "Kodak Eastman Double-X 5222", 250, "FMT_135", "BW", "Đen trắng điện ảnh cổ điển tương phản sâu", "Hạt điện ảnh", ["điện ảnh", "đen trắng", "cổ điển"], "Kodak Double-X 5222"),
    ("KODAK_AEROCOLOR_IV", "Kodak", "Kodak Aerocolor IV 125", 125, "FMT_135", "C41", "Không mặt cam, màu tươi đỏ nổi bật", "Siêu mịn", ["hàng không", "màu lạ", "phong cảnh"], "Kodak Aerocolor"),

    # Fujifilm
    ("FUJICOLOR_100_JP", "Fujifilm", "Fujicolor 100 (Nội địa Nhật)", 100, "FMT_135", "C41", "Xanh lá tươi mát, da hồng nhẹ kiểu Nhật", "Mịn", ["nhật bản", "chân dung", "nắng nhẹ"], "Fujicolor 100"),
    ("FUJI_200", "Fujifilm", "Fujifilm 200", 200, "FMT_135", "C41", "Tông ấm cân bằng, dễ chụp mọi hoàn cảnh", "Mịn vừa", ["đa dụng", "du lịch", "tiết kiệm"], "Fujifilm 200 film"),
    ("FUJI_400", "Fujifilm", "Fujifilm 400", 400, "FMT_135", "C41", "Đa dụng ánh sáng yếu, màu sắc cân bằng", "Trung bình", ["đời thường", "đa dụng", "ISO 400"], "Fujifilm 400 film"),
    ("FUJI_PRO_400H", "Fujifilm", "Fujifilm Pro 400H", 400, "FMT_135", "C41", "Lớp nhũ tương thứ 4, pastel xanh ngọc trứ danh", "Siêu mịn", ["chân dung", "pastel", "huyền thoại"], "Fujifilm Pro 400H"),
    ("FUJI_PRO_400H_120", "Fujifilm", "Fujifilm Pro 400H (120)", 400, "FMT_120", "C41", "Chân dung cưới pastel dịu nhẹ trên khổ 120", "Siêu mịn", ["khổ trung", "chân dung", "cưới"], "Fujifilm Pro 400H 120"),
    ("FUJI_SUPERIA_PREMIUM_400", "Fujifilm", "Fujifilm Superia Premium 400", 400, "FMT_135", "C41", "Tái tạo da người châu Á rạng rỡ, xanh mát", "Mịn", ["nhật bản", "chân dung", "đời thường"], "Fujifilm Superia Premium 400"),
    ("FUJI_SUPERIA_VENUS_800", "Fujifilm", "Fujifilm Superia Venus 800", 800, "FMT_135", "C41", "ISO 800 bắt khoảnh khắc đêm, xanh Fuji", "Trung bình", ["ban đêm", "ISO cao", "sưu tầm"], "Fujifilm Superia 800"),
    ("FUJI_NATURA_1600", "Fujifilm", "Fujifilm Natura 1600", 1600, "FMT_135", "C41", "Chụp đêm không flash huyền thoại của Fuji", "Trung bình", ["ban đêm", "không flash", "hiếm"], "Fujifilm Natura 1600"),
    ("FUJI_ACROS_100_II", "Fujifilm", "Fujifilm Neopan Acros 100 II", 100, "FMT_135", "BW", "Orthopanchromatic, phơi sáng lâu không lệch", "Cực mịn", ["phơi sáng", "kiến trúc", "đen trắng"], "Fujifilm Acros 100"),
    ("FUJI_ACROS_100_II_120", "Fujifilm", "Fujifilm Neopan Acros 100 II (120)", 100, "FMT_120", "BW", "Độ nét cực cao, chống sai lệch phơi sáng dài", "Cực mịn", ["khổ trung", "phơi sáng", "đen trắng"], "Fujifilm Acros 120"),
    ("FUJI_PROVIA_100F", "Fujifilm", "Fujifilm Provia 100F", 100, "FMT_135", "E6", "Dương bản trung tính chuẩn xác, tương phản vừa", "Cực mịn", ["slide", "E-6", "trung thực"], "Fujifilm Provia 100F"),
    ("FUJI_PROVIA_100F_120", "Fujifilm", "Fujifilm Provia 100F (120)", 100, "FMT_120", "E6", "Slide khổ trung màu sắc trung thực cao", "Cực mịn", ["slide", "khổ trung", "E-6"], "Fujifilm Provia 100F 120"),
    ("FUJI_VELVIA_50", "Fujifilm", "Fujifilm Velvia 50", 50, "FMT_135", "E6", "Vua slide phong cảnh, màu bão hòa cực sâu", "Cực mịn", ["slide", "phong cảnh", "E-6"], "Fujifilm Velvia 50"),
    ("FUJI_VELVIA_50_120", "Fujifilm", "Fujifilm Velvia 50 (120)", 50, "FMT_120", "E6", "Slide 120 rực rỡ cho hoàng hôn và thiên nhiên", "Cực mịn", ["slide", "khổ trung", "phong cảnh"], "Fujifilm Velvia 50"),
    ("FUJI_VELVIA_100", "Fujifilm", "Fujifilm Velvia 100", 100, "FMT_135", "E6", "Slide rực rỡ nhanh hơn 1 stop so với Velvia 50", "Cực mịn", ["slide", "phong cảnh", "E-6"], "Fujifilm Velvia 100"),

    # Ilford / Harman / Kentmere
    ("ILFORD_HP5_PLUS_120", "Ilford", "Ilford HP5 Plus 400 (120)", 400, "FMT_120", "BW", "Độ latitude rộng, đẩy sáng lên 1600/3200 tốt", "Mịn", ["khổ trung", "đẩy sáng", "đen trắng"], "Ilford HP5 120"),
    ("ILFORD_HP5_PLUS_4X5", "Ilford", "Ilford HP5 Plus 400 (4x5)", 400, "FMT_SHEET", "BW", "Phim tờ 4x5 linh hoạt cho phòng tối", "Mịn", ["4x5", "đen trắng", "chân dung"], "Ilford HP5"),
    ("ILFORD_FP4_PLUS", "Ilford", "Ilford FP4 Plus 125", 125, "FMT_135", "BW", "Độ sắc nét và chuyển tông xám trung tính mượt", "Mịn", ["chân dung", "phong cảnh", "đen trắng"], "Ilford FP4 Plus"),
    ("ILFORD_FP4_PLUS_120", "Ilford", "Ilford FP4 Plus 125 (120)", 125, "FMT_120", "BW", "Dải tương phản trung bình chuẩn phòng tối", "Mịn", ["khổ trung", "studio", "đen trắng"], "Ilford FP4 120"),
    ("ILFORD_DELTA_100", "Ilford", "Ilford Delta 100", 100, "FMT_135", "BW", "Nhũ tương lõi vỏ hiện đại, độ nét vượt trội", "Cực mịn", ["kiến trúc", "chân dung", "đen trắng"], "Ilford Delta 100"),
    ("ILFORD_DELTA_100_120", "Ilford", "Ilford Delta 100 (120)", 100, "FMT_120", "BW", "Hạt mịn như lụa cho khổ 6x6 và 6x7", "Cực mịn", ["khổ trung", "kiến trúc", "đen trắng"], "Ilford Delta 100"),
    ("ILFORD_DELTA_400", "Ilford", "Ilford Delta 400", 400, "FMT_135", "BW", "Độ nhạy cao nhưng hạt rất mịn và sạch", "Siêu mịn", ["đời thường", "đa dụng", "đen trắng"], "Ilford Delta 400"),
    ("ILFORD_DELTA_400_120", "Ilford", "Ilford Delta 400 (120)", 400, "FMT_120", "BW", "Chi tiết cao cho chụp sự kiện và chân dung", "Siêu mịn", ["khổ trung", "sự kiện", "đen trắng"], "Ilford Delta 400"),
    ("ILFORD_DELTA_3200", "Ilford", "Ilford Delta 3200", 3200, "FMT_135", "BW", "Đen trắng siêu nhạy cho đêm tối và concert", "Hạt to nghệ thuật", ["ban đêm", "ISO cao", "đen trắng"], "Ilford Delta 3200"),
    ("ILFORD_DELTA_3200_120", "Ilford", "Ilford Delta 3200 (120)", 3200, "FMT_120", "BW", "Chụp đêm cầm tay trên máy khổ trung 120", "Hạt đẹp", ["khổ trung", "ban đêm", "đen trắng"], "Ilford Delta 3200"),
    ("ILFORD_XP2_SUPER", "Ilford", "Ilford XP2 Super 400", 400, "FMT_135", "C41", "Phim đen trắng tráng thuốc màu C-41 cực tiện", "Siêu mịn", ["C-41", "đen trắng", "tiện lợi"], "Ilford XP2 Super"),
    ("ILFORD_XP2_SUPER_120", "Ilford", "Ilford XP2 Super 400 (120)", 400, "FMT_120", "C41", "Đen trắng C-41 khổ trung vùng sáng khó cháy", "Siêu mịn", ["khổ trung", "C-41", "đen trắng"], "Ilford XP2"),
    ("ILFORD_PAN_F_PLUS_50", "Ilford", "Ilford Pan F Plus 50", 50, "FMT_135", "BW", "ISO chậm độ phân giải cực đại, tương phản cao", "Cực mịn", ["nắng đẹp", "phong cảnh", "đen trắng"], "Ilford Pan F"),
    ("ILFORD_SFX_200", "Ilford", "Ilford SFX 200", 200, "FMT_135", "BW", "Nhạy cận hồng ngoại tạo bầu trời đen kịch tính", "Mịn vừa", ["hồng ngoại", "phong cảnh", "nghệ thuật"], "Ilford SFX 200"),
    ("ILFORD_ORTHO_PLUS_80", "Ilford", "Ilford Ortho Plus 80", 80, "FMT_135", "BW", "Nhạy xanh lam-lục, không nhạy đỏ (da sẫm kịch tính)", "Cực mịn", ["orthochromatic", "chân dung", "đen trắng"], "Ilford Ortho Plus"),
    ("ILFORD_PAN_100", "Ilford", "Ilford Pan 100", 100, "FMT_135", "BW", "Phim đen trắng kinh tế dễ chụp ngoài trời", "Mịn", ["sinh viên", "tiết kiệm", "đen trắng"], "Ilford Pan 100"),
    ("ILFORD_PAN_400", "Ilford", "Ilford Pan 400", 400, "FMT_135", "BW", "Đen trắng giá tốt cho thực hành buồng tối", "Trung bình", ["sinh viên", "đời thường", "đen trắng"], "Ilford Pan 400"),
    ("HARMAN_PHOENIX_200", "Harman", "Harman Phoenix 200", 200, "FMT_135", "C41", "Màu thử nghiệm rực, tương phản cao và quầng sáng", "Hạt rõ", ["thử nghiệm", "tương phản cao", "màu mới"], "Harman Phoenix 200"),
    ("HARMAN_PHOENIX_200_120", "Harman", "Harman Phoenix 200 (120)", 200, "FMT_120", "C41", "Nhũ tương màu mới khổ 120 không lớp chống lóa", "Trung bình", ["khổ trung", "thử nghiệm", "C-41"], "Harman Phoenix"),
    ("KENTMERE_PAN_100", "Kentmere", "Kentmere Pan 100", 100, "FMT_135", "BW", "Dải xám trung tính, giá thành dễ tiếp cận", "Mịn", ["tiết kiệm", "đen trắng", "thực hành"], "Kentmere 100"),
    ("KENTMERE_PAN_400", "Kentmere", "Kentmere Pan 400", 400, "FMT_135", "BW", "Độ xám dịu, kéo push 800-1600 ổn định", "Trung bình", ["tiết kiệm", "đường phố", "đen trắng"], "Kentmere 400"),
    ("KENTMERE_PAN_400_120", "Kentmere", "Kentmere Pan 400 (120)", 400, "FMT_120", "BW", "Đen trắng 120 kinh tế do Harman Anh sản xuất", "Trung bình", ["khổ trung", "tiết kiệm", "đen trắng"], "Kentmere 400"),

    # CineStill
    ("CINESTILL_50D", "CineStill", "CineStill 50D", 50, "FMT_135", "C41", "Tông điện ảnh ban ngày không lớp remjet, siêu mịn", "Cực mịn", ["điện ảnh", "nắng đẹp", "halation"], "CineStill 50D"),
    ("CINESTILL_50D_120", "CineStill", "CineStill 50D (120)", 50, "FMT_120", "C41", "Chất điện ảnh khổ trung mịn mượt ở ISO 50", "Cực mịn", ["khổ trung", "điện ảnh", "nắng đẹp"], "CineStill 50D"),
    ("CINESTILL_400D", "CineStill", "CineStill 400D", 400, "FMT_135", "C41", "Phim cine Daylight đa dụng cho mọi thời tiết", "Mịn", ["điện ảnh", "đa dụng", "halation"], "CineStill 400D"),
    ("CINESTILL_400D_120", "CineStill", "CineStill 400D (120)", 400, "FMT_120", "C41", "Màu điện ảnh ấm áp khổ 120", "Mịn", ["khổ trung", "điện ảnh", "đa dụng"], "CineStill 400D"),
    ("CINESTILL_800T_120", "CineStill", "CineStill 800T (120)", 800, "FMT_120", "C41", "Chụp đêm đèn neon khổ trung với halation đỏ", "Mịn", ["khổ trung", "ban đêm", "đèn neon"], "CineStill 800T"),
    ("CINESTILL_BWXX", "CineStill", "CineStill BwXX (Double-X)", 250, "FMT_135", "BW", "Đen trắng điện ảnh cổ điển tương phản giàu kịch tính", "Hạt điện ảnh", ["điện ảnh", "đen trắng", "cổ điển"], "CineStill BwXX"),

    # Lomography
    ("LOMO_CN_100", "Lomography", "Lomography Color Negative 100", 100, "FMT_135", "C41", "Màu sắc rực rỡ tương phản tươi vui", "Mịn", ["rực rỡ", "nắng đẹp", "du lịch"], "Lomography Color Negative 100"),
    ("LOMO_CN_400", "Lomography", "Lomography Color Negative 400", 400, "FMT_135", "C41", "Màu tươi trẻ, hợp chụp đời thường ban ngày", "Trung bình", ["đa dụng", "du lịch", "rực rỡ"], "Lomography Color Negative 400"),
    ("LOMO_CN_800", "Lomography", "Lomography Color Negative 800", 800, "FMT_135", "C41", "Bắt sáng ban đêm tốt với tông vàng xanh nổi", "Trung bình", ["ban đêm", "ISO 800", "đường phố"], "Lomography Color Negative 800"),
    ("LOMO_PURPLE", "Lomography", "LomoChrome Purple XR 100-400", 400, "FMT_135", "C41", "Biến sắc xanh lá thành tím mộng mơ", "Mịn", ["sáng tạo", "đổi màu", "nghệ thuật"], "LomoChrome Purple"),
    ("LOMO_METROPOLIS", "Lomography", "LomoChrome Metropolis XR 100-400", 400, "FMT_135", "C41", "Giảm bão hòa, lạnh đô thị tương phản cao", "Mịn", ["đô thị", "trầm lắng", "sáng tạo"], "LomoChrome Metropolis"),
    ("LOMO_TURQUOISE", "Lomography", "LomoChrome Turquoise XR 100-400", 200, "FMT_135", "C41", "Đảo kênh màu xanh ngọc và vàng cam ấn tượng", "Mịn", ["sáng tạo", "xanh ngọc", "nghệ thuật"], "LomoChrome Turquoise"),
    ("LOMO_COLOR_92", "Lomography", "LomoChrome Color '92", 400, "FMT_135", "C41", "Hồi ức thập niên 90 với hạt rõ và xanh lạnh", "Hạt cổ điển", ["retro", "thập niên 90", "đường phố"], "LomoChrome Color 92"),
    ("LOMO_EARL_GREY_100", "Lomography", "Lomography Earl Grey 100", 100, "FMT_135", "BW", "Đen trắng mượt tương phản vừa phải", "Mịn", ["đen trắng", "chân dung", "cổ điển"], "Lomography Earl Grey"),
    ("LOMO_LADY_GREY_400", "Lomography", "Lomography Lady Grey 400", 400, "FMT_135", "BW", "Đen trắng đa dụng cho đường phố thiếu sáng", "Trung bình", ["đen trắng", "đường phố", "ISO 400"], "Lomography Lady Grey"),
    ("LOMO_BERLIN_KINO_400", "Lomography", "Lomography Berlin Kino 400", 400, "FMT_135", "BW", "Nhũ tương điện ảnh Đức tương phản kịch tính", "Hạt mịn", ["điện ảnh", "đen trắng", "Đức"], "Lomography Berlin Kino"),
    ("LOMO_REDSCALE_XR", "Lomography", "Lomography Redscale XR 50-200", 100, "FMT_135", "C41", "Phơi ngược đế phim tạo sắc đỏ cam rực cháy", "Trung bình", ["redscale", "sáng tạo", "hoàng hôn"], "Lomography Redscale"),

    # Fomapan & Rollei & European / Asian stocks
    ("FOMAPAN_100", "Foma", "Fomapan 100 Classic", 100, "FMT_135", "BW", "Đen trắng truyền thống Séc, vùng sáng êm", "Hạt cổ điển", ["cổ điển", "tiết kiệm", "đen trắng"], "Fomapan 100"),
    ("FOMAPAN_100_120", "Foma", "Fomapan 100 Classic (120)", 100, "FMT_120", "BW", "Khổ trung 120 giá mềm, độ sắc nét tốt", "Mịn", ["khổ trung", "tiết kiệm", "đen trắng"], "Fomapan 100 120"),
    ("FOMAPAN_200", "Foma", "Fomapan 200 Creative", 200, "FMT_135", "BW", "Dải xám rộng, phù hợp mọi điều kiện ánh sáng", "Mịn vừa", ["đa dụng", "tiết kiệm", "đen trắng"], "Fomapan 200"),
    ("FOMAPAN_400", "Foma", "Fomapan 400 Action", 400, "FMT_135", "BW", "Độ tương phản khỏe, hạt gai cổ điển", "Hạt rõ", ["đường phố", "tiết kiệm", "đen trắng"], "Fomapan 400"),
    ("FOMAPAN_400_120", "Foma", "Fomapan 400 Action (120)", 400, "FMT_120", "BW", "Đen trắng khổ trung tốc độ nhanh", "Hạt vừa", ["khổ trung", "đời thường", "đen trắng"], "Fomapan 400"),
    ("FOMAPAN_R_100", "Foma", "Fomapan R 100 (Slide B&W)", 100, "FMT_135", "BW", "Dương bản đen trắng chiếu máy cực kỳ trong trẻo", "Cực mịn", ["slide", "đen trắng", "hiếm"], "Fomapan R100"),
    ("ROLLEI_RETRO_80S", "Rollei", "Rollei Retro 80S", 80, "FMT_135", "BW", "Đế phim trong suốt, mở rộng phổ cận hồng ngoại", "Cực mịn", ["đế trong", "hồng ngoại", "đen trắng"], "Rollei Retro 80S"),
    ("ROLLEI_RETRO_400S", "Rollei", "Rollei Retro 400S", 400, "FMT_135", "BW", "Tương phản cao, nhạy cận hồng ngoại 730nm", "Mịn", ["tương phản cao", "hồng ngoại", "đen trắng"], "Rollei Retro 400S"),
    ("ROLLEI_RPX_100", "Rollei", "Rollei RPX 100", 100, "FMT_135", "BW", "Cổ điển, vùng midtone mượt cho chân dung", "Mịn", ["chân dung", "cổ điển", "đen trắng"], "Rollei RPX 100"),
    ("ROLLEI_RPX_400", "Rollei", "Rollei RPX 400", 400, "FMT_135", "BW", "Đen trắng linh hoạt dễ push lên 1600", "Mịn vừa", ["đẩy sáng", "đời thường", "đen trắng"], "Rollei RPX 400"),
    ("ROLLEI_INFRARED_400", "Rollei", "Rollei Infrared 400", 400, "FMT_135", "BW", "Chuyên dụng chụp hồng ngoại với kính lọc R72", "Mịn", ["hồng ngoại", "phong cảnh", "nghệ thuật"], "Rollei Infrared 400"),
    ("ADOX_CMS_20_II", "Adox", "Adox CMS 20 II Pro", 20, "FMT_135", "BW", "Độ phân giải cao nhất thế giới (>800 lp/mm)", "Không hạt", ["siêu nét", "phong cảnh", "đen trắng"], "Adox CMS 20"),
    ("ADOX_COLOR_MISSION_200", "Adox", "Adox Color Mission 200", 200, "FMT_135", "C41", "Tông màu đỏ cam rực ấm sản xuất tại Đức", "Mịn", ["Đức", "màu mới", "C-41"], "Adox Color Mission"),
    ("ORWO_WOLFEN_NC500", "ORWO", "ORWO Wolfen NC500", 400, "FMT_135", "C41", "Sắc xanh lạnh và trầm ấm điện ảnh kiểu Đức", "Hạt điện ảnh", ["Đức", "trầm lắng", "C-41"], "ORWO NC500"),
    ("ORWO_UN54", "ORWO", "ORWO Universal UN54", 100, "FMT_135", "BW", "Phim quay đen trắng kinh điển của Wolfen Đức", "Mịn", ["điện ảnh", "đen trắng", "Đức"], "ORWO UN54"),
    ("FERRANIA_P30_ALPHA", "Ferrania", "Film Ferrania P30 Alpha", 80, "FMT_135", "BW", "Phim điện ảnh Ý giàu bạc, tương phản sâu thẳm", "Cực mịn", ["Ý", "giàu bạc", "đen trắng"], "Ferrania P30"),
    ("BERGGER_PANCRO_400", "Bergger", "Bergger Pancro 400", 400, "FMT_135", "BW", "Hai lớp nhũ tương cho dải sắc xám rất dày", "Hạt đẹp", ["Pháp", "dải rộng", "đen trắng"], "Bergger Pancro 400"),
    ("AGFAPHOTO_APX_100", "AgfaPhoto", "AgfaPhoto APX 100", 100, "FMT_135", "BW", "Sắc nét, phù hợp kiến trúc và đời thường ban ngày", "Mịn", ["kiến trúc", "đen trắng", "cổ điển"], "AgfaPhoto APX 100"),
    ("AGFAPHOTO_APX_400", "AgfaPhoto", "AgfaPhoto APX 400", 400, "FMT_135", "BW", "Đen trắng tin cậy, tương phản vừa phải", "Trung bình", ["đời thường", "đen trắng", "đa dụng"], "AgfaPhoto APX 400"),
    ("AGFAPHOTO_VISTA_200", "AgfaPhoto", "AgfaPhoto Vista Plus 200", 200, "FMT_135", "C41", "Đỏ rực đặc trưng Agfa, hoài niệm thập niên 2000", "Mịn vừa", ["đỏ rực", "hoài cổ", "sưu tầm"], "AgfaPhoto Vista 200"),
    ("SHANGHAI_GP3_100", "Shanghai", "Shanghai GP3 100", 100, "FMT_120", "BW", "Đen trắng 120 giá rẻ phổ biến tại châu Á", "Hạt vừa", ["khổ trung", "tiết kiệm", "đen trắng"], "Shanghai GP3"),
    ("JCH_STREETPAN_400", "Japan Camera Hunter", "JCH StreetPan 400", 400, "FMT_135", "BW", "Tương phản cao chụp đường phố, nhạy đỏ sâu", "Mịn", ["đường phố", "tương phản cao", "đen trắng"], "JCH StreetPan 400"),
    ("SANTACOLOR_100", "SantaColor", "SantaColor 100", 100, "FMT_135", "C41", "Màu sắc rực sạch không lớp cam, tông đỏ nổi", "Cực mịn", ["rực rỡ", "nắng đẹp", "C-41"], "35mm color film canister"),
    ("REFLX_LAB_800T", "Reflx Lab", "Reflx Lab 800T", 800, "FMT_135", "C41", "Phim cine 500T tẩy sẵn remjet chụp đêm tiện lợi", "Mịn", ["ban đêm", "điện ảnh", "halation"], "35mm film cassette"),
    ("REFLX_LAB_PRO_100", "Reflx Lab", "Reflx Lab Pro 100", 100, "FMT_135", "C41", "Phim màu không mặt cam chi tiết sắc nét", "Cực mịn", ["ban ngày", "nét cao", "C-41"], "35mm film roll"),
]


BAD_SHOT_RE = re.compile(
    r"(explore|concert|konzert|festival|\bgrab\b|friedhof|memorial|ehrenmal|portrait|"
    r"wedding|sunset|sundown|beach|street|double exposure|soft rain|hillside|night|"
    r"party|church|bridge|landscape|selfie|dxo photolab|sample|shot on|taken on|"
    r"taken with|ao vivo|остов|ruin|museum|exhibition|migrant|magazine|tripod|enlarger|scanner)",
    re.I,
)
PRODUCT_RE = re.compile(
    r"\b(cartridge|cassette|canister|box|boxes|pack|packaging|spool|film\s*roll|rolls?|"
    r"patrone|filmdose|filmrolle|tin|foil|wrapper|backing\s*paper|135\s*film|120\s*film|"
    r"220\s*film|bulk\s*film|cinefilm|film\s*container|photographic\s*film)\b",
    re.I,
)
BRAND_HINT_RE = re.compile(
    r"(kodak|fuji|fujifilm|fujicolor|fujichrome|ilford|agfa|cinestill|foma|fomapan|"
    r"rollei|adox|orwo|lomography|ferrania|bergger|ektar|portra|gold|ultramax|"
    r"tri-x|tmax|hp5|fp4|delta|velvia|provia|superia|pro\s*400h|xp2|pan\s*f)",
    re.I,
)


def _is_film_product_title(title: str, from_product_cat: bool = False) -> bool:
    t = (title or "").strip()
    if not t or BAD_SHOT_RE.search(t):
        return False
    # Reject camera-only hits when no canister/box/packaging keyword accompanies them.
    if re.search(r"\b(camera|lens)\b", t, re.I) and not PRODUCT_RE.search(t):
        return False
    if PRODUCT_RE.search(t):
        return True
    if from_product_cat and BRAND_HINT_RE.search(t) and not re.search(r"\(\d{6,}\)", t):
        return True
    return False


def collect_film_stock_photos() -> tuple[dict[str, dict[str, Any]], list[dict[str, Any]]]:
    category_sources = [
        ("135 film", 50),
        ("120 film", 50),
        ("Kodak films", 50),
        ("Ilford photographic films", 50),
        ("Fujifilm photographic films", 50),
        ("Agfa films", 50),
        ("Foma photographic films", 50),
        ("Lomography films", 50),
        ("Film canisters", 50),
        ("Photographic film", 50),
        ("Color reversal film", 50),
        ("Black-and-white photographic film", 50),
    ]
    wm_product_queries = [
        ("135 film cartridge", 30),
        ("135 film box", 30),
        ("120 film roll box", 30),
        ("film canister 35mm", 30),
        ("Kodak film cartridge box", 30),
        ("Fujifilm 135 film cartridge", 30),
        ("Ilford 135 film cartridge", 30),
        ("Agfa 135 film box", 30),
    ]

    pool_candidates: list[dict[str, Any]] = []
    seen_titles: set[str] = set()
    for cat, limit in category_sources:
        items = common.wikimedia_category_images(cat, limit=limit, iiurlwidth=800)
        for it in items:
            if not _is_film_product_title(it.get("title", ""), from_product_cat=True):
                continue
            key = common.norm_vi(it["title"]) or it["url"]
            if key not in seen_titles:
                seen_titles.add(key)
                pool_candidates.append(it)

    for q, limit in wm_product_queries:
        items = common.wikimedia_search_images(q, limit=limit, iiurlwidth=800)
        for it in items:
            if not _is_film_product_title(it.get("title", ""), from_product_cat=False):
                continue
            key = common.norm_vi(it["title"]) or it["url"]
            if key not in seen_titles:
                seen_titles.add(key)
                pool_candidates.append(it)

    stock_photo_map: dict[str, dict[str, Any]] = {}
    manifest_records: list[dict[str, Any]] = []
    seen_hashes: set[str] = set()
    seen_dhash: set[str] = set()

    # Deduplicate search queries for unique brand/family targets, keeping brand metadata for fallback matching.
    unique_queries: list[tuple[str, str, str, str, str]] = []
    seen_q: set[str] = set()
    for code, brand, _name, _iso, fmt, proc, _cb, _gr, _tags, wm_q in REAL_FILM_STOCKS:
        if wm_q not in seen_q:
            seen_q.add(wm_q)
            unique_queries.append((code, wm_q, brand, fmt, proc))

    def try_query_pair(entry: tuple[str, str, str, str, str]) -> tuple[str, list[dict[str, Any]]]:
        code, q, _brand, _fmt, _proc = entry
        items = common.wikimedia_search_images(
            f"{q} film cartridge OR box OR roll OR 135 OR 120", limit=8, iiurlwidth=800
        )
        filtered = [it for it in items if _is_film_product_title(it.get("title", ""), from_product_cat=False)]
        if not filtered:
            items = common.wikimedia_search_images(f"{q} film", limit=8, iiurlwidth=800)
            filtered = [it for it in items if _is_film_product_title(it.get("title", ""), from_product_cat=False)]
        return code, filtered

    queried_results: list[tuple[str, list[dict[str, Any]]]] = []
    with ThreadPoolExecutor(max_workers=4) as pool:
        futs = [pool.submit(try_query_pair, entry) for entry in unique_queries]
        for fut in as_completed(futs):
            queried_results.append(fut.result())

    order_idx = {code: i for i, (code, *_rest) in enumerate(unique_queries)}
    queried_results.sort(key=lambda x: order_idx[x[0]])

    query_to_asset: dict[str, dict[str, Any]] = {}
    code_to_meta = {code: (q, brand, fmt, proc) for code, q, brand, fmt, proc in unique_queries}
    asset_meta_by_id: dict[str, tuple[str, str, str]] = {}

    for code, items in queried_results:
        q, brand, fmt, proc = code_to_meta[code]
        for it in items:
            slug = common.slugify_vi(code)
            dest = common.ASSETS_DIR / "film-stocks" / f"{slug}.jpg"
            res = common.download_and_optimize_jpeg(
                it, dest, max_dim=800, square_crop=False, max_kb=75,
                seen_hashes=seen_hashes, seen_dhash=seen_dhash,
            )
            if res:
                res["id"] = f"stock-{slug}"
                res["objectKey"] = f"public/film-stocks/{slug}.jpg"
                query_to_asset[q] = res
                manifest_records.append(res)
                asset_meta_by_id[res["id"]] = (brand.lower(), fmt, proc)
                break

    # Fill remaining unique queries from verified product pool, preferring matching brand first.
    used_pool_urls: set[str] = set()
    for code, q, brand, fmt, proc in unique_queries:
        if q in query_to_asset:
            continue
        brand_lower = brand.lower().split()[0]
        ordered_pool = sorted(
            [c for c in pool_candidates if c.get("url") not in used_pool_urls],
            key=lambda c: (0 if brand_lower in (c.get("title") or "").lower() else 1),
        )
        for it in ordered_pool:
            used_pool_urls.add(it.get("url", ""))
            slug = common.slugify_vi(code)
            dest = common.ASSETS_DIR / "film-stocks" / f"{slug}.jpg"
            res = common.download_and_optimize_jpeg(
                it, dest, max_dim=800, square_crop=False, max_kb=75,
                seen_hashes=seen_hashes, seen_dhash=seen_dhash,
            )
            if res:
                res["id"] = f"stock-{slug}"
                res["objectKey"] = f"public/film-stocks/{slug}.jpg"
                query_to_asset[q] = res
                manifest_records.append(res)
                asset_meta_by_id[res["id"]] = (brand.lower(), fmt, proc)
                break

    # Reuse already-verified film product photos if pool is exhausted (same brand, then format/process).
    for _code, q, brand, fmt, proc in unique_queries:
        if q in query_to_asset or not manifest_records:
            continue
        brand_lower = brand.lower()
        match = (
            next((a for a in manifest_records if asset_meta_by_id.get(a["id"], ("", "", ""))[0] == brand_lower), None)
            or next((a for a in manifest_records if asset_meta_by_id.get(a["id"], ("", "", ""))[1:] == (fmt, proc)), None)
            or manifest_records[0]
        )
        query_to_asset[q] = match

    for code, _brand, _name, _iso, _fmt, _proc, _cb, _gr, _tags, wm_q in REAL_FILM_STOCKS:
        asset = query_to_asset.get(wm_q) or (manifest_records[0] if manifest_records else None)
        if asset:
            stock_photo_map[code] = asset

    return stock_photo_map, manifest_records


def main() -> None:
    common.ensure_dirs()
    stock_photo_map, manifest_records = collect_film_stock_photos()

    stocks_out: list[dict[str, Any]] = []
    for code, brand, name, iso, fmt, proc, cb, grain, tags, _wm_q in REAL_FILM_STOCKS:
        assert len(code) <= 64, f"code too long: {code}"
        assert len(brand) <= 80, f"brand too long: {brand}"
        assert len(name) <= 120, f"name too long: {name}"
        assert len(cb) <= 64, f"color_balance too long: {cb}"
        assert len(grain) <= 32, f"grain_level too long: {grain}"
        asset = stock_photo_map[code]
        stocks_out.append(
            {
                "code": code,
                "brand": brand,
                "name": name,
                "iso": iso,
                "filmFormat": fmt,
                "processType": proc,
                "colorBalance": cb,
                "grainLevel": grain,
                "characteristicTags": tags,
                "photoAssetId": asset["id"],
                "photoObjectKey": asset["objectKey"],
            }
        )

    common.upsert_manifest_assets("film-stocks", manifest_records)
    common.write_json(OUT_PATH, stocks_out)
    print(f"[part3] DONE: {len(stocks_out)} real film stocks, {len(manifest_records)} unique film photos -> {OUT_PATH}")


if __name__ == "__main__":
    main()
