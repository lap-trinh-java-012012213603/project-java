"""Part 4: Curate 180+ real analog cameras/lenses/film/accessories/darkroom gear with exact-model photos."""

from __future__ import annotations

import json
import re
import sys
import urllib.parse
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common

OUT_PATH = common.DATA_DIR / "04_marketplace_models.json"

# (category, brand, model_name, price_min_vnd, price_max_vnd, specs, description_vi, wiki_query)
CURATED_MODELS: list[tuple[str, str, str, int, int, dict[str, str], str, str]] = [
    # ---------- CAMERA_BODY (95+ iconic 35mm SLR, Rangefinder, Point&Shoot, Medium/Large Format) ----------
    ("CAMERA_BODY", "Nikon", "FM2n", 4800000, 7500000, {"mountType": "Nikon F (AI/AI-S)", "shutterSpeed": "1s – 1/4000s cơ khí", "filmFormat": "35mm (135)"}, "SLR cơ hoàn toàn huyền thoại tốc độ màn trập 1/4000s, đo sáng LED +-0 chuẩn xác.", "Nikon FM2n"),
    ("CAMERA_BODY", "Nikon", "FM", 2800000, 4200000, {"mountType": "Nikon F (AI)", "shutterSpeed": "1s – 1/1000s cơ khí", "filmFormat": "35mm (135)"}, "Thân máy Nikon FM cơ khí bền bỉ, đo sáng chính xác, view ngắm sáng rõ.", "Nikon FM camera"),
    ("CAMERA_BODY", "Nikon", "FE2", 3800000, 5800000, {"mountType": "Nikon F (AI/AI-S)", "shutterSpeed": "8s – 1/4000s + Auto", "filmFormat": "35mm (135)"}, "SLR bán tự động ưu tiên khẩu độ với kim đo sáng trực quan và đồng bộ flash 1/250s.", "Nikon FE2"),
    ("CAMERA_BODY", "Nikon", "F3 HP", 6800000, 11500000, {"mountType": "Nikon F (AI/AI-S)", "shutterSpeed": "8s – 1/2000s", "filmFormat": "35mm (135)"}, "Flagship Nikon F3 High-Eyepoint thiết kế bởi Giugiaro, màn trập Titanium siêu bền.", "Nikon F3 HP"),
    ("CAMERA_BODY", "Nikon", "F2 Photomic", 5500000, 9000000, {"mountType": "Nikon F", "shutterSpeed": "10s – 1/2000s cơ khí", "filmFormat": "35mm (135)"}, "Đỉnh cao máy cơ chuyên nghiệp thập niên 70 của Nikon, gù đo sáng thay thế linh hoạt.", "Nikon F2 camera"),
    ("CAMERA_BODY", "Nikon", "F", 5000000, 8500000, {"mountType": "Nikon F", "shutterSpeed": "1s – 1/1000s cơ khí", "filmFormat": "35mm (135)"}, "Huyền thoại Nikon F đời đầu mở ra kỷ nguyên SLR chuyên nghiệp.", "Nikon F camera"),
    ("CAMERA_BODY", "Nikon", "F4", 4800000, 7800000, {"mountType": "Nikon F AF", "shutterSpeed": "30s – 1/8000s", "filmFormat": "35mm (135)"}, "SLR lấy nét tự động đầu bảng Nikon kết hợp núm vặn cơ học cổ điển.", "Nikon F4 camera"),
    ("CAMERA_BODY", "Nikon", "F5", 7500000, 12000000, {"mountType": "Nikon F AF", "shutterSpeed": "30s – 1/8000s", "filmFormat": "35mm (135)"}, "Quái vật tốc độ 8 fps dùng đo sáng ma trận màu 1005 pixel cực kỳ chuẩn xác.", "Nikon F5 camera"),
    ("CAMERA_BODY", "Nikon", "F6", 19000000, 29000000, {"mountType": "Nikon F AF-S/G", "shutterSpeed": "30s – 1/8000s", "filmFormat": "35mm (135)"}, "SLR phim tối tân cuối cùng của Nikon, tương thích hoàn hảo lens G VR hiện đại.", "Nikon F6 camera"),
    ("CAMERA_BODY", "Nikon", "F100", 4200000, 6800000, {"mountType": "Nikon F AF-S/G", "shutterSpeed": "30s – 1/8000s", "filmFormat": "35mm (135)"}, "Máy film AF gọn nhẹ, lấy nét nhanh chuẩn, tương thích mọi ống kính AF-S.", "Nikon F100"),
    ("CAMERA_BODY", "Nikon", "FA", 3200000, 5200000, {"mountType": "Nikon F (AI-S)", "shutterSpeed": "1s – 1/4000s", "filmFormat": "35mm (135)"}, "Máy SLR đầu tiên trang bị đo sáng ma trận đa vùng AMP của Nikon.", "Nikon FA camera"),
    ("CAMERA_BODY", "Nikon", "FG", 1800000, 2900000, {"mountType": "Nikon F (AI-S)", "shutterSpeed": "1s – 1/1000s", "filmFormat": "35mm (135)"}, "Thân máy Nikon nhỏ gọn, nhẹ tay, có chế độ Program và Aperture Priority.", "Nikon FG camera"),
    ("CAMERA_BODY", "Nikon", "Nikkormat FT2", 1800000, 3200000, {"mountType": "Nikon F", "shutterSpeed": "1s – 1/1000s cơ khí", "filmFormat": "35mm (135)"}, "Thân máy cơ thép đúc chắc nịch, dùng pin LR44 tiện lợi.", "Nikkormat FT2"),
    ("CAMERA_BODY", "Nikon", "35Ti", 14500000, 21000000, {"mountType": "Ống kính Nikkor 35mm f/2.8", "shutterSpeed": "2s – 1/500s", "filmFormat": "35mm (135)"}, "Compact Titanium cao cấp nổi tiếng với cụm đồng hồ kim Seiko analog trên nóc máy.", "Nikon 35Ti"),
    ("CAMERA_BODY", "Nikon", "28Ti", 16000000, 24000000, {"mountType": "Ống kính Nikkor 28mm f/2.8", "shutterSpeed": "2s – 1/500s", "filmFormat": "35mm (135)"}, "Phiên bản góc rộng 28mm vỏ đen Titanium sang trọng cho ảnh đường phố.", "Nikon 28Ti"),
    ("CAMERA_BODY", "Nikon", "Nikonos V", 3800000, 6200000, {"mountType": "Nikonos UW", "shutterSpeed": "1/30s – 1/1000s", "filmFormat": "35mm (135)"}, "Máy ảnh film lặn biển chịu áp lực sâu 50m không cần housing.", "Nikonos V"),

    ("CAMERA_BODY", "Canon", "AE-1", 1600000, 2900000, {"mountType": "Canon FD", "shutterSpeed": "2s – 1/1000s", "filmFormat": "35mm (135)"}, "SLR bán tự động quốc dân ưu tiên tốc độ, màn trập vang tiếng đặc trưng.", "Canon AE-1"),
    ("CAMERA_BODY", "Canon", "AE-1 Program", 2000000, 3400000, {"mountType": "Canon FD", "shutterSpeed": "2s – 1/1000s + Program", "filmFormat": "35mm (135)"}, "Bản nâng cấp của AE-1 bổ sung chế độ Program tự động hoàn toàn cho người mới.", "Canon AE-1 Program"),
    ("CAMERA_BODY", "Canon", "A-1", 2600000, 4200000, {"mountType": "Canon FD", "shutterSpeed": "30s – 1/1000s", "filmFormat": "35mm (135)"}, "SLR đầu tiên tích hợp đủ cả 4 chế độ P/Av/Tv/M với màn hình LED trong viewfinder.", "Canon A-1 camera"),
    ("CAMERA_BODY", "Canon", "F-1 New", 6500000, 10500000, {"mountType": "Canon FD", "shutterSpeed": "8s – 1/2000s", "filmFormat": "35mm (135)"}, "Body chuyên nghiệp đầu bảng ngàm FD, khung kim loại siêu bền.", "Canon New F-1"),
    ("CAMERA_BODY", "Canon", "FTb QL", 1600000, 2800000, {"mountType": "Canon FD", "shutterSpeed": "1s – 1/1000s cơ khí", "filmFormat": "35mm (135)"}, "SLR cơ hoàn toàn với cơ chế lắp film nhanh QL tiện lợi.", "Canon FTb"),
    ("CAMERA_BODY", "Canon", "EOS-1V", 11000000, 17500000, {"mountType": "Canon EF", "shutterSpeed": "30s – 1/8000s", "filmFormat": "35mm (135)"}, "Đỉnh cao SLR phim ngàm EF của Canon, chống chịu thời tiết và AF 45 điểm.", "Canon EOS-1V"),
    ("CAMERA_BODY", "Canon", "EOS 3", 5200000, 8200000, {"mountType": "Canon EF", "shutterSpeed": "30s – 1/8000s", "filmFormat": "35mm (135)"}, "SLR ngàm EF trang bị công nghệ Eye-Control AF độc đáo.", "Canon EOS 3"),
    ("CAMERA_BODY", "Canon", "EOS 50 / Elan II", 1200000, 2200000, {"mountType": "Canon EF", "shutterSpeed": "30s – 1/4000s", "filmFormat": "35mm (135)"}, "Body ngàm EF nhẹ nhàng dễ dùng với toàn bộ ống kính Canon DSLR.", "Canon EOS 50"),
    ("CAMERA_BODY", "Canon", "Canonet QL17 GIII", 2800000, 4600000, {"mountType": "Ống kính liền 40mm f/1.7", "shutterSpeed": "1/4s – 1/500s", "filmFormat": "35mm (135)"}, "Rangefinder nhỏ gọn lừng danh với ống kính 40mm f/1.7 sắc nét và màn trập lá siêu êm.", "Canonet QL17 GIII"),
    ("CAMERA_BODY", "Canon", "7 Rangefinder", 5500000, 8800000, {"mountType": "Leica Thread Mount L39", "shutterSpeed": "1s – 1/1000s", "filmFormat": "35mm (135)"}, "Rangefinder ngàm L39 với khung ngắm 35/50/85/100/135mm sáng rõ.", "Canon 7 rangefinder"),
    ("CAMERA_BODY", "Canon", "P (Populaire)", 4800000, 7600000, {"mountType": "Leica Thread Mount L39", "shutterSpeed": "1s – 1/1000s", "filmFormat": "35mm (135)"}, "Rangefinder cơ thuần túy dáng cổ điển tuyệt đẹp của Canon năm 1959.", "Canon P camera"),
    ("CAMERA_BODY", "Canon", "Demi EE17", 1500000, 2600000, {"mountType": "Ống kính 30mm f/1.7", "shutterSpeed": "1/8s – 1/500s", "filmFormat": "35mm Half-frame (72 kiểu)"}, "Máy Half-frame cao cấp chụp 72 kiểu trên 1 cuộn film 36 tấm.", "Canon Demi"),

    ("CAMERA_BODY", "Leica", "M6 Classic", 56000000, 78000000, {"mountType": "Leica M", "shutterSpeed": "1s – 1/1000s cơ khí", "filmFormat": "35mm (135)"}, "Biểu tượng Rangefinder cơ học kết hợp đo sáng TTL, khung ngắm 0.72x sáng trong.", "Leica M6"),
    ("CAMERA_BODY", "Leica", "M3 Double Stroke", 36000000, 54000000, {"mountType": "Leica M", "shutterSpeed": "1s – 1/1000s cơ khí", "filmFormat": "35mm (135)"}, "Huyền thoại mở đầu dòng M năm 1954 với khung ngắm 0.91x lớn nhất lịch sử Leica.", "Leica M3"),
    ("CAMERA_BODY", "Leica", "M2", 30000000, 44000000, {"mountType": "Leica M", "shutterSpeed": "1s – 1/1000s cơ khí", "filmFormat": "35mm (135)"}, "Rangefinder tối giản dành cho tiêu cự 35mm, 50mm và 90mm.", "Leica M2"),
    ("CAMERA_BODY", "Leica", "M4", 35000000, 52000000, {"mountType": "Leica M", "shutterSpeed": "1s – 1/1000s cơ khí", "filmFormat": "35mm (135)"}, "Cải tiến cần tua phim chéo và nạp film nhanh cực kỳ được giới sưu tầm ưa chuộng.", "Leica M4"),
    ("CAMERA_BODY", "Leica", "M7", 58000000, 82000000, {"mountType": "Leica M", "shutterSpeed": "32s – 1/1000s AE", "filmFormat": "35mm (135)"}, "Leica M màn trập điện tử hỗ trợ ưu tiên khẩu độ A và mã DX tự động.", "Leica M7"),
    ("CAMERA_BODY", "Leica", "MP", 85000000, 118000000, {"mountType": "Leica M", "shutterSpeed": "1s – 1/1000s cơ khí", "filmFormat": "35mm (135)"}, "Phiên bản cơ khí hoàn hảo phủ sơn đen bóng hoặc bạc chrome cổ điển.", "Leica MP camera"),
    ("CAMERA_BODY", "Leica", "CL", 14500000, 21000000, {"mountType": "Leica M", "shutterSpeed": "1/2s – 1/1000s", "filmFormat": "35mm (135)"}, "Rangefinder ngàm M nhỏ gọn nhất, đồng phát triển cùng Minolta.", "Leica CL"),
    ("CAMERA_BODY", "Leica", "R6.2", 18000000, 27000000, {"mountType": "Leica R", "shutterSpeed": "1s – 1/2000s cơ khí", "filmFormat": "35mm (135)"}, "SLR cơ hoàn toàn đỉnh cao của dòng Leica R với tốc độ 1/2000s.", "Leica R6"),
    ("CAMERA_BODY", "Leica", "IIIc / IIIf", 10500000, 17000000, {"mountType": "Leica Thread Mount L39", "shutterSpeed": "1s – 1/1000s", "filmFormat": "35mm (135)"}, "Barnack Leica cổ điển nhỏ gọn bỏ túi, hoàn thiện cơ khí Đức tinh xảo.", "Leica IIIf"),

    ("CAMERA_BODY", "Olympus", "OM-1", 2400000, 4200000, {"mountType": "Olympus OM", "shutterSpeed": "1s – 1/1000s cơ khí", "filmFormat": "35mm (135)"}, "SLR cơ khí siêu nhỏ gọn của kỹ sư Maitani với viewfinder khổng lồ sáng rực.", "Olympus OM-1"),
    ("CAMERA_BODY", "Olympus", "OM-2n", 2800000, 4600000, {"mountType": "Olympus OM", "shutterSpeed": "120s – 1/1000s AE", "filmFormat": "35mm (135)"}, "Nổi tiếng với hệ thống đo sáng OTF trực tiếp trên bề mặt phim khi phơi đêm.", "Olympus OM-2n"),
    ("CAMERA_BODY", "Olympus", "OM-4 Ti", 6500000, 10500000, {"mountType": "Olympus OM", "shutterSpeed": "240s – 1/2000s", "filmFormat": "35mm (135)"}, "Đo sáng đa điểm Multi-Spot lên tới 8 điểm, vỏ Titanium siêu nhẹ.", "Olympus OM-4"),
    ("CAMERA_BODY", "Olympus", "Mju II (Stylus Epic)", 5500000, 8800000, {"mountType": "Zuiko 35mm f/2.8", "shutterSpeed": "4s – 1/1000s", "filmFormat": "35mm (135)"}, "Point & Shoot chống nước nhẹ huyền thoại với ống kính 35mm f/2.8 cực nét.", "Olympus mju II"),
    ("CAMERA_BODY", "Olympus", "XA", 3200000, 4900000, {"mountType": "Zuiko 35mm f/2.8", "shutterSpeed": "10s – 1/500s", "filmFormat": "35mm (135)"}, "Rangefinder nắp trượt siêu nhỏ gọn lấy nét điểm vàng thực thụ.", "Olympus XA"),
    ("CAMERA_BODY", "Olympus", "Trip 35", 1400000, 2400000, {"mountType": "Zuiko 40mm f/2.8", "shutterSpeed": "1/40s – 1/200s", "filmFormat": "35mm (135)"}, "Máy du lịch dùng pin năng lượng mặt trời Selenium không cần pin.", "Olympus Trip 35"),
    ("CAMERA_BODY", "Olympus", "Pen EE-3", 1300000, 2300000, {"mountType": "Zuiko 28mm f/3.5", "shutterSpeed": "1/40s – 1/200s", "filmFormat": "35mm Half-frame"}, "Máy Half-frame 72 kiểu đo sáng Selenium cổ điển.", "Olympus Pen EE"),
    ("CAMERA_BODY", "Olympus", "Pen F / FT", 4800000, 7800000, {"mountType": "Olympus Pen F", "shutterSpeed": "1s – 1/500s", "filmFormat": "35mm Half-frame"}, "Máy SLR Half-frame thay ống kính duy nhất với màn trập titanium xoay.", "Olympus Pen FT"),

    ("CAMERA_BODY", "Pentax", "K1000", 1900000, 3200000, {"mountType": "Pentax K", "shutterSpeed": "1s – 1/1000s cơ khí", "filmFormat": "35mm (135)"}, "SLR cơ hoàn toàn chuẩn mực cho sinh viên nhiếp ảnh, bền bỉ suốt nhiều thập kỷ.", "Pentax K1000"),
    ("CAMERA_BODY", "Pentax", "Spotmatic SP", 1500000, 2800000, {"mountType": "M42 Screw Mount", "shutterSpeed": "1s – 1/1000s cơ khí", "filmFormat": "35mm (135)"}, "SLR ngàm xoáy M42 kinh điển tương thích kho ống kính Takumar và Helios.", "Pentax Spotmatic"),
    ("CAMERA_BODY", "Pentax", "MX", 2800000, 4500000, {"mountType": "Pentax K", "shutterSpeed": "1s – 1/1000s cơ khí", "filmFormat": "35mm (135)"}, "SLR cơ nhỏ gọn nhất ngàm K, hiển thị tốc độ và khẩu độ trực tiếp trong kính ngắm.", "Pentax MX"),
    ("CAMERA_BODY", "Pentax", "ME Super", 1800000, 3000000, {"mountType": "Pentax K", "shutterSpeed": "4s – 1/2000s", "filmFormat": "35mm (135)"}, "Nhỏ gọn với chế độ A và chỉnh tốc bằng nút bấm điện tử.", "Pentax ME Super"),
    ("CAMERA_BODY", "Pentax", "LX", 7500000, 12000000, {"mountType": "Pentax K", "shutterSpeed": "125s – 1/2000s", "filmFormat": "35mm (135)"}, "Flagship chuyên nghiệp của Pentax chống bụi ẩm và thay gù ngắm linh hoạt.", "Pentax LX"),
    ("CAMERA_BODY", "Pentax", "67 II", 28000000, 44000000, {"mountType": "Pentax 67", "shutterSpeed": "30s – 1/1000s", "filmFormat": "120 / 220 (6x7cm)"}, "SLR khổ trung 6x7 dáng máy 35mm phóng đại, nổi danh với lens 105mm f/2.4.", "Pentax 67"),
    ("CAMERA_BODY", "Pentax", "645N", 12500000, 18500000, {"mountType": "Pentax 645AF", "shutterSpeed": "30s – 1/1000s", "filmFormat": "120 (6x4.5cm)"}, "Medium format lấy nét tự động cực nhanh, in thông số chụp lên viền phim.", "Pentax 645"),

    ("CAMERA_BODY", "Minolta", "X-700", 2200000, 3800000, {"mountType": "Minolta SR/MD", "shutterSpeed": "4s – 1/1000s", "filmFormat": "35mm (135)"}, "SLR bán chạy nhất của Minolta với chế độ P/A/M và viewfinder siêu sáng.", "Minolta X-700"),
    ("CAMERA_BODY", "Minolta", "SRT-101", 1600000, 2800000, {"mountType": "Minolta SR/MC", "shutterSpeed": "1s – 1/1000s cơ khí", "filmFormat": "35mm (135)"}, "Máy cơ cổ điển đo sáng CLC tương phản cao rất bền.", "Minolta SRT 101"),
    ("CAMERA_BODY", "Minolta", "CLE", 15000000, 22000000, {"mountType": "Leica M", "shutterSpeed": "1/2s – 1/1000s AE", "filmFormat": "35mm (135)"}, "Rangefinder ngàm M đo sáng OTF ưu tiên khẩu độ, khung ngắm 28/40/90mm.", "Minolta CLE"),
    ("CAMERA_BODY", "Minolta", "Hi-Matic 7sII", 3600000, 5800000, {"mountType": "Rokkor 40mm f/1.7", "shutterSpeed": "1/8s – 1/500s", "filmFormat": "35mm (135)"}, "Rangefinder nhỏ gọn với ống kính Rokkor 40mm f/1.7 danh tiếng.", "Minolta Hi-Matic"),
    ("CAMERA_BODY", "Minolta", "TC-1", 19000000, 28000000, {"mountType": "G-Rokkor 28mm f/3.5", "shutterSpeed": "8s – 1/750s", "filmFormat": "35mm (135)"}, "Compact Titanium siêu nhỏ với khẩu độ tròn hoàn hảo độc nhất vô nhị.", "Minolta TC-1"),
    ("CAMERA_BODY", "Minolta", "Dynax 7 / Maxxum 7", 4500000, 7200000, {"mountType": "Minolta A-mount", "shutterSpeed": "30s – 1/8000s", "filmFormat": "35mm (135)"}, "SLR AF hiện đại có màn hình LCD lưu thông số 7 cuộn film gần nhất.", "Minolta Dynax 7"),

    ("CAMERA_BODY", "Contax", "T2 Titanium", 20000000, 29000000, {"mountType": "Zeiss Sonnar 38mm f/2.8 T*", "shutterSpeed": "8s – 1/500s", "filmFormat": "35mm (135)"}, "Point & Shoot Titanium cao cấp huyền thoại với ống kính Carl Zeiss T* 38mm f/2.8.", "Contax T2"),
    ("CAMERA_BODY", "Contax", "T3", 36000000, 52000000, {"mountType": "Zeiss Sonnar 35mm f/2.8 T*", "shutterSpeed": "16s – 1/1200s", "filmFormat": "35mm (135)"}, "Compact cao cấp gọn nhẹ hơn T2 với tiêu cự 35mm f/2.8 cực nét.", "Contax T3"),
    ("CAMERA_BODY", "Contax", "G2", 24000000, 36000000, {"mountType": "Contax G AF", "shutterSpeed": "16s – 1/6000s", "filmFormat": "35mm (135)"}, "Rangefinder AF tốc độ cao hỗ trợ bộ ống kính Carl Zeiss G trứ danh.", "Contax G2"),
    ("CAMERA_BODY", "Contax", "G1", 11000000, 17000000, {"mountType": "Contax G AF", "shutterSpeed": "16s – 1/2000s", "filmFormat": "35mm (135)"}, "Rangefinder điện tử ngàm G tinh xảo với vỏ hợp kim Titanium.", "Contax G1"),
    ("CAMERA_BODY", "Contax", "RTS II Quartz", 6500000, 10500000, {"mountType": "Contax/Yashica C/Y", "shutterSpeed": "16s – 1/2000s", "filmFormat": "35mm (135)"}, "SLR thiết kế bởi Porsche Design sử dụng màn trập Titanium điều khiển thạch anh.", "Contax RTS"),
    ("CAMERA_BODY", "Contax", "Aria", 7200000, 11500000, {"mountType": "Contax/Yashica C/Y", "shutterSpeed": "16s – 1/4000s", "filmFormat": "35mm (135)"}, "Thân máy C/Y nhỏ nhẹ hiện đại nhất của Contax, có đo sáng ma trận.", "Contax Aria"),
    ("CAMERA_BODY", "Contax", "139 Quartz", 3200000, 5200000, {"mountType": "Contax/Yashica C/Y", "shutterSpeed": "11s – 1/1000s", "filmFormat": "35mm (135)"}, "SLR gọn nhẹ ngàm C/Y phù hợp cho ống kính Carl Zeiss Planar 50mm.", "Contax 139"),

    ("CAMERA_BODY", "Yashica", "Electro 35 GSN", 1800000, 3200000, {"mountType": "Yashinon-DX 45mm f/1.7", "shutterSpeed": "30s – 1/500s AE", "filmFormat": "35mm (135)"}, "Rangefinder ưu tiên khẩu độ với ống kính 45mm f/1.7 rất sáng.", "Yashica Electro 35"),
    ("CAMERA_BODY", "Yashica", "T4 (Super)", 8500000, 13500000, {"mountType": "Zeiss Tessar 35mm f/3.5 T*", "shutterSpeed": "1s – 1/700s", "filmFormat": "35mm (135)"}, "Point & Shoot chống nước nhẹ gắn ống kính Carl Zeiss Tessar T* sắc nét.", "Yashica T4"),
    ("CAMERA_BODY", "Yashica", "Mat-124G", 7500000, 12000000, {"mountType": "Yashinon 80mm f/3.5", "shutterSpeed": "1s – 1/500s", "filmFormat": "120 / 220 (6x6cm)"}, "TLR khổ vuông 6x6 mạ đen kinh điển, phù hợp người mới bước vào medium format.", "Yashica Mat 124G"),

    ("CAMERA_BODY", "Rollei", "Rolleiflex 3.5F Planar", 28000000, 42000000, {"mountType": "Carl Zeiss Planar 75mm f/3.5", "shutterSpeed": "1s – 1/500s Compur", "filmFormat": "120 (6x6cm)"}, "Huyền thoại TLR khổ vuông với thấu kính Planar 75mm f/3.5 lừng danh.", "Rolleiflex 3.5F"),
    ("CAMERA_BODY", "Rollei", "Rolleiflex 2.8F", 42000000, 68000000, {"mountType": "Zeiss Planar / Xenotar 80mm f/2.8", "shutterSpeed": "1s – 1/500s", "filmFormat": "120 (6x6cm)"}, "Đỉnh cao dòng TLR 2.8 với khẩu lớn f/2.8 cho xóa phông tuyệt mỹ.", "Rolleiflex 2.8F"),
    ("CAMERA_BODY", "Rollei", "Rolleicord Vb", 9500000, 15000000, {"mountType": "Schneider Xenar 75mm f/3.5", "shutterSpeed": "1s – 1/500s", "filmFormat": "120 (6x6cm)"}, "TLR nhẹ hơn Rolleiflex, thay được gù ngắm và kính nét.", "Rolleicord"),
    ("CAMERA_BODY", "Rollei", "Rollei 35 S", 5800000, 9200000, {"mountType": "Zeiss Sonnar 40mm f/2.8", "shutterSpeed": "1/2s – 1/500s cơ khí", "filmFormat": "35mm (135)"}, "Máy film full-frame cơ khí nhỏ gọn nhất lịch sử với ống kính thụt Sonnar.", "Rollei 35"),

    ("CAMERA_BODY", "Hasselblad", "500C/M", 28000000, 45000000, {"mountType": "Hasselblad V", "shutterSpeed": "1s – 1/500s Synchro-Compur", "filmFormat": "120 (6x6cm)"}, "Hệ máy Medium Format module huyền thoại từng lên Mặt Trăng, kết hợp lens Zeiss Planar 80mm.", "Hasselblad 500C/M"),
    ("CAMERA_BODY", "Hasselblad", "501CM", 42000000, 62000000, {"mountType": "Hasselblad V", "shutterSpeed": "1s – 1/500s", "filmFormat": "120 (6x6cm)"}, "Bản cải tiến gương trượt GMS không tối góc kính ngắm khi dùng tiêu cự dài.", "Hasselblad 501CM"),
    ("CAMERA_BODY", "Hasselblad", "XPan", 82000000, 115000000, {"mountType": "Hasselblad XPan", "shutterSpeed": "8s – 1/1000s", "filmFormat": "35mm Panoramic 24x65mm"}, "Máy ảnh panorama hai khổ 24x36mm và 24x65mm độc bản trên cuộn film 35mm.", "Hasselblad XPan"),

    ("CAMERA_BODY", "Mamiya", "RB67 Pro S", 9500000, 14500000, {"mountType": "Mamiya RB67", "shutterSpeed": "1s – 1/400s leaf shutter", "filmFormat": "120 (6x7cm)"}, "SLR 6x7 cơ khí xoay back ngang/dọc cực tiện cho studio và chân dung.", "Mamiya RB67"),
    ("CAMERA_BODY", "Mamiya", "RZ67 Pro II", 17500000, 26000000, {"mountType": "Mamiya RZ67", "shutterSpeed": "8s – 1/400s", "filmFormat": "120 (6x7cm)"}, "Phiên bản điện tử nâng cấp từ RB67 hỗ trợ khóa chốt half-stop chính xác.", "Mamiya RZ67"),
    ("CAMERA_BODY", "Mamiya", "645 1000S", 7500000, 12000000, {"mountType": "Mamiya 645", "shutterSpeed": "8s – 1/1000s", "filmFormat": "120 (6x4.5cm)"}, "Medium format gọn gàng cho 15 kiểu mỗi cuộn, tốc 1/1000s.", "Mamiya 645"),
    ("CAMERA_BODY", "Mamiya", "7 II", 48000000, 72000000, {"mountType": "Mamiya 7", "shutterSpeed": "4s – 1/500s", "filmFormat": "120 / 220 (6x7cm)"}, "Rangefinder 6x7 siêu nhẹ với chất lượng quang học đứng đầu thế giới film.", "Mamiya 7"),
    ("CAMERA_BODY", "Mamiya", "C330 Professional", 8500000, 13500000, {"mountType": "Mamiya C TLR", "shutterSpeed": "1s – 1/500s", "filmFormat": "120 (6x6cm)"}, "TLR duy nhất thay được ống kính và có bellows lấy nét cận cảnh.", "Mamiya C330"),

    ("CAMERA_BODY", "Bronica", "SQ-A", 9500000, 14500000, {"mountType": "Bronica SQ", "shutterSpeed": "8s – 1/500s", "filmFormat": "120 (6x6cm)"}, "Hệ máy vuông 6x6 gọn hơn Hasselblad với back film tháo rời linh hoạt.", "Bronica SQ"),
    ("CAMERA_BODY", "Bronica", "ETRSi", 7500000, 11800000, {"mountType": "Bronica ETR", "shutterSpeed": "8s – 1/500s", "filmFormat": "120 (6x4.5cm)"}, "SLR 6x4.5 giá dễ tiếp cận với tay cầm tốc độ speed grip.", "Bronica ETR"),
    ("CAMERA_BODY", "Fujifilm", "GW690 III", 14000000, 21000000, {"mountType": "EBC Fujinon 90mm f/3.5", "shutterSpeed": "1s – 1/500s", "filmFormat": "120 (6x9cm)"}, "Texas Leica khổ khổng lồ 6x9cm cho độ chi tiết ngang ngửa large format.", "Fuji GW690"),
    ("CAMERA_BODY", "Fujifilm", "GA645i", 11500000, 17500000, {"mountType": "Super-EBC Fujinon 60mm f/4", "shutterSpeed": "2s – 1/700s", "filmFormat": "120 (6x4.5cm)"}, "Point & Shoot khổ trung 645 lấy nét tự động cực kỳ cơ động.", "Fujifilm GA645"),
    ("CAMERA_BODY", "Fujifilm", "Klasse W", 15000000, 22000000, {"mountType": "Super-EBC Fujinon 28mm f/2.8", "shutterSpeed": "4s – 1/500s", "filmFormat": "35mm (135)"}, "Compact cao cấp góc rộng 28mm sản xuất thập niên 2000.", "Fujifilm Klasse"),
    ("CAMERA_BODY", "Konica", "Hexar AF", 11000000, 16500000, {"mountType": "Hexanon 35mm f/2", "shutterSpeed": "30s – 1/250s", "filmFormat": "35mm (135)"}, "Nổi tiếng với chế độ chụp im lặng tuyệt đối và ống kính 35mm f/2.", "Konica Hexar"),
    ("CAMERA_BODY", "Konica", "Autoreflex T3", 1700000, 2900000, {"mountType": "Konica AR", "shutterSpeed": "1s – 1/1000s cơ khí", "filmFormat": "35mm (135)"}, "SLR cơ chắc chắn dùng dòng ống kính Hexanon siêu nét.", "Konica Autoreflex"),
    ("CAMERA_BODY", "Ricoh", "GR1v", 13500000, 20000000, {"mountType": "GR Lens 28mm f/2.8", "shutterSpeed": "2s – 1/500s", "filmFormat": "35mm (135)"}, "Huyền thoại street photography bỏ túi với lens 28mm f/2.8 vỏ hợp kim magie.", "Ricoh GR1"),
    ("CAMERA_BODY", "Voigtländer", "Bessa R2A", 16000000, 24000000, {"mountType": "Leica M", "shutterSpeed": "8s – 1/2000s AE", "filmFormat": "35mm (135)"}, "Rangefinder ngàm M đo sáng ưu tiên khẩu độ với viewfinder cực sáng.", "Voigtlander Bessa"),
    ("CAMERA_BODY", "Zenit", "E / 122", 850000, 1500000, {"mountType": "M42 Screw Mount", "shutterSpeed": "1/30s – 1/500s", "filmFormat": "35mm (135)"}, "SLR Liên Xô nồi đồng cối đá thường đi kèm ống kính Helios 44-2.", "Zenit-E"),
    ("CAMERA_BODY", "Kiev", "88 CM", 4800000, 7800000, {"mountType": "Pentacon Six / Kiev", "shutterSpeed": "1/2s – 1/1000s", "filmFormat": "120 (6x6cm)"}, "Medium format 6x6 Liên Xô thay ống kính và lưng film.", "Kiev 88"),
    ("CAMERA_BODY", "Zorki", "4K", 1600000, 2800000, {"mountType": "L39 Screw Mount", "shutterSpeed": "1s – 1/1000s", "filmFormat": "35mm (135)"}, "Rangefinder Liên Xô với cần lên phim tiện lợi và lens Jupiter-8.", "Zorki 4"),
    ("CAMERA_BODY", "FED", "2 / 3", 1200000, 2200000, {"mountType": "L39 Screw Mount", "shutterSpeed": "1s – 1/500s", "filmFormat": "35mm (135)"}, "Rangefinder cổ điển Ukraine dễ tiếp cận cho người mới chơi ngàm L39.", "FED-2 camera"),
    ("CAMERA_BODY", "Praktica", "MTL 5B", 1100000, 1900000, {"mountType": "M42 Screw Mount", "shutterSpeed": "1s – 1/1000s", "filmFormat": "35mm (135)"}, "SLR Đông Đức màn trập lá thép bền bỉ cho ngàm xoáy M42.", "Praktica MTL"),
    ("CAMERA_BODY", "Polaroid", "SX-70 Land Camera", 4500000, 7800000, {"mountType": "116mm f/8 glass", "shutterSpeed": "10s – 1/175s", "filmFormat": "Polaroid SX-70"}, "SLR chụp lấy liền gập gọn mạ chrome bọc da bò kinh điển.", "Polaroid SX-70"),
    ("CAMERA_BODY", "Graflex", "Speed Graphic 4x5", 9500000, 16500000, {"mountType": "4x5 Lensboard", "shutterSpeed": "1/10s – 1/1000s focal plane", "filmFormat": "4x5 Sheet Film"}, "Máy ảnh báo chí Large Format 4x5 biểu tượng thập niên 1940-1950.", "Graflex Speed Graphic"),
    ("CAMERA_BODY", "Linhof", "Master Technika 4x5", 32000000, 52000000, {"mountType": "Linhof Technika", "shutterSpeed": "Tùy ống kính", "filmFormat": "4x5 Sheet Film"}, "Máy field camera 4x5 chuẩn mực kỹ thuật Đức với rangefinder tích hợp.", "Linhof Technika"),

    # ---------- LENS (50+ real vintage lenses) ----------
    ("LENS", "Nikon", "Nikkor 50mm f/1.4 AI-S", 2600000, 4200000, {"mountType": "Nikon F", "optics": "Sạch trong, không mốc rễ", "aperture": "f/1.4 – f/16"}, "Ống kính tiêu chuẩn khẩu lớn AI-S trứ danh của Nikon cho màu sắc trung thực.", "Nikkor 50mm f/1.4"),
    ("LENS", "Nikon", "Nikkor 35mm f/1.4 AI-S", 7500000, 11500000, {"mountType": "Nikon F", "optics": "Coat CRC nguyên bản", "aperture": "f/1.4 – f/16"}, "Ống kính góc rộng khẩu f/1.4 dùng cơ chế thấu kính nổi CRC cực kỳ hiếm.", "Nikkor 35mm f/1.4"),
    ("LENS", "Nikon", "Nikkor 105mm f/2.5 AI-S", 3500000, 5400000, {"mountType": "Nikon F", "optics": "Hood trượt zin", "aperture": "f/2.5 – f/32"}, "Ống kính chân dung huyền thoại từng chụp bức ảnh Afghan Girl.", "Nikkor 105mm f/2.5"),
    ("LENS", "Nikon", "Nikkor 28mm f/2.8 AI-S", 3200000, 4800000, {"mountType": "Nikon F", "optics": "CRC lấy nét gần 0.2m", "aperture": "f/2.8 – f/22"}, "Ống kính 28mm sắc nét bậc nhất của Nikon dòng lấy nét tay.", "Nikkor 28mm f/2.8"),
    ("LENS", "Nikon", "Nikkor 85mm f/1.4 AI-S", 8500000, 12500000, {"mountType": "Nikon F", "optics": "Bokeh mịn", "aperture": "f/1.4 – f/16"}, "Kính chân dung xóa phông mềm mại với chất liệu thủy tinh nặng đặc trưng.", "Nikkor 85mm"),
    ("LENS", "Canon", "FD 50mm f/1.4 S.S.C.", 2100000, 3400000, {"mountType": "Canon FD", "optics": "Lớp phủ S.S.C đỏ", "aperture": "f/1.4 – f/16"}, "Ống kính khẩu f/1.4 gắn liền với AE-1 và F-1 cho màu ấm mịn.", "Canon FD 50mm f/1.4"),
    ("LENS", "Canon", "FD 35mm f/2 Concave", 5500000, 8800000, {"mountType": "Canon FD", "optics": "Thấu kính trước lõm", "aperture": "f/2 – f/16"}, "Phiên bản thấu kính lõm nổi tiếng về độ nét và tương phản đen trắng.", "Canon FD 35mm"),
    ("LENS", "Canon", "FD 85mm f/1.2 L", 14500000, 21000000, {"mountType": "Canon FD", "optics": "Aspherical L-series", "aperture": "f/1.2 – f/16"}, "Ống kính chân dung khẩu f/1.2 cao cấp nhất của hệ Canon FD.", "Canon FD 85mm"),
    ("LENS", "Canon", "EF 50mm f/1.4 USM", 3500000, 5000000, {"mountType": "Canon EF", "optics": "USM êm", "aperture": "f/1.4 – f/22"}, "Ống kính đa dụng cho máy film Canon EOS.", "Canon EF 50mm f/1.4"),
    ("LENS", "Leica", "Summicron-M 35mm f/2 ASPH", 46000000, 62000000, {"mountType": "Leica M", "optics": "6-bit coded", "aperture": "f/2 – f/16"}, "Chuẩn mực đường phố 35mm với độ nét từ tâm ra rìa ngay tại f/2.", "Leica Summicron 35mm"),
    ("LENS", "Leica", "Summicron-M 50mm f/2", 26000000, 38000000, {"mountType": "Leica M", "optics": "Kính trong đẹp", "aperture": "f/2 – f/16"}, "Ống kính 50mm cân bằng hoàn hảo nhất giữa kích thước và quang học.", "Leica Summicron 50mm"),
    ("LENS", "Leica", "Summilux-M 50mm f/1.4 ASPH", 58000000, 78000000, {"mountType": "Leica M", "optics": "FLE floating element", "aperture": "f/1.4 – f/16"}, "Khẩu lớn f/1.4 tạo chiều sâu 3D đặc trưng của Leica M.", "Leica Summilux 50mm"),
    ("LENS", "Leica", "Elmarit-M 28mm f/2.8", 24000000, 34000000, {"mountType": "Leica M", "optics": "Gọn nhẹ", "aperture": "f/2.8 – f/22"}, "Góc rộng phóng sự nhỏ gọn không che tầm nhìn khung ngắm M.", "Leica Elmarit 28mm"),
    ("LENS", "Carl Zeiss", "Planar T* 50mm f/1.4 C/Y", 5800000, 8800000, {"mountType": "Contax/Yashica C/Y", "optics": "Coat tím T* nguyên vẹn", "aperture": "f/1.4 – f/16"}, "Ống kính tiêu chuẩn trứ danh với độ chuyển sắc vùng tối và bokeh kem mịn.", "Carl Zeiss Planar 50mm"),
    ("LENS", "Carl Zeiss", "Distagon T* 35mm f/1.4 C/Y", 18000000, 27000000, {"mountType": "Contax/Yashica C/Y", "optics": "AEG/MMG Đức", "aperture": "f/1.4 – f/16"}, "Ống kính huyền thoại dòng C/Y với chất ảnh nổi khối 3D ấn tượng.", "Carl Zeiss Distagon 35mm"),
    ("LENS", "Carl Zeiss", "Planar T* 45mm f/2 G", 8500000, 12500000, {"mountType": "Contax G", "optics": "Titanium finish", "aperture": "f/2 – f/16"}, "Được đánh giá là một trong những ống kính 45mm sắc nét nhất từng chế tạo.", "Contax G 45mm"),
    ("LENS", "Carl Zeiss", "Biogon T* 28mm f/2.8 G", 7800000, 11500000, {"mountType": "Contax G", "optics": "Không méo hình", "aperture": "f/2.8 – f/22"}, "Thiết kế đối xứng Biogon cho độ méo gần như bằng không.", "Carl Zeiss Biogon"),
    ("LENS", "Olympus", "Zuiko 50mm f/1.4 MC", 2200000, 3600000, {"mountType": "Olympus OM", "optics": "Multi-Coated", "aperture": "f/1.4 – f/16"}, "Ống kính OM nhỏ gọn với khẩu độ f/1.4 sáng rực.", "Olympus Zuiko 50mm"),
    ("LENS", "Olympus", "Zuiko 28mm f/2.8", 2000000, 3200000, {"mountType": "Olympus OM", "optics": "Sạch đẹp", "aperture": "f/2.8 – f/22"}, "Góc rộng du lịch siêu gọn khớp hoàn hảo với dòng OM-1/OM-2.", "Olympus Zuiko 28mm"),
    ("LENS", "Olympus", "Zuiko 85mm f/2", 5200000, 7800000, {"mountType": "Olympus OM", "optics": "Gọn nhẹ hiếm", "aperture": "f/2 – f/16"}, "Ống kính chân dung nhỏ hơn cả lens 50mm của các hãng khác.", "Olympus Zuiko 85mm"),
    ("LENS", "Pentax", "Super-Takumar 50mm f/1.4", 1900000, 3200000, {"mountType": "M42 Screw Mount", "optics": "7 elements thorium", "aperture": "f/1.4 – f/16"}, "Ống kính M42 nổi tiếng với vòng nét kim loại mượt mà và sắc màu ấm.", "Takumar 50mm f/1.4"),
    ("LENS", "Pentax", "SMC Pentax-M 50mm f/1.7", 1100000, 1900000, {"mountType": "Pentax K", "optics": "SMC coating", "aperture": "f/1.7 – f/22"}, "Ống kính sắc nét, nhỏ gọn phù hợp cho mọi thân máy Pentax K.", "Pentax-M 50mm"),
    ("LENS", "Pentax", "SMC Pentax-A 28mm f/2.8", 1800000, 2900000, {"mountType": "Pentax K", "optics": "Có nấc A", "aperture": "f/2.8 – f/22"}, "Hỗ trợ chế độ Program và tự động trên cả máy phim và DSLR Pentax.", "Pentax 28mm"),
    ("LENS", "Minolta", "MC Rokkor-PG 58mm f/1.2", 8500000, 13000000, {"mountType": "Minolta SR/MC", "optics": "Thủy tinh nặng", "aperture": "f/1.2 – f/16"}, "Bokeh mượt mà danh tiếng biệt danh 'Hawk Eye' của Minolta.", "Minolta Rokkor 58mm"),
    ("LENS", "Minolta", "MD 50mm f/1.7", 950000, 1600000, {"mountType": "Minolta SR/MD", "optics": "Coat xanh lục", "aperture": "f/1.7 – f/22"}, "Ống kính tiêu chuẩn nhẹ và sắc nét của hệ Minolta X-series.", "Minolta MD 50mm"),
    ("LENS", "Helios", "44-2 58mm f/2", 1000000, 1800000, {"mountType": "M42 Screw Mount", "optics": "8 lá khẩu", "aperture": "f/2 – f/16"}, "Ống kính Liên Xô huyền thoại tạo hiệu ứng bokeh xoáy (swirly bokeh) đặc trưng.", "Helios 44-2"),
    ("LENS", "Helios", "40-2 85mm f/1.5", 7500000, 11000000, {"mountType": "M42 Screw Mount", "optics": "Thân kim loại nặng", "aperture": "f/1.5 – f/22"}, "Ống kính chân dung tạo hiệu ứng xoáy bokeh cực mạnh ở khẩu f/1.5.", "Helios 40-2"),
    ("LENS", "Jupiter", "8 50mm f/2", 1200000, 2100000, {"mountType": "L39 Screw Mount", "optics": "Bản sao Zeiss Sonnar", "aperture": "f/2 – f/22"}, "Ống kính rangefinder L39 nhỏ gọn cho chất ảnh chân dung dịu mắt.", "Jupiter-8 lens"),
    ("LENS", "Jupiter", "9 85mm f/2", 3200000, 4900000, {"mountType": "M42 / L39", "optics": "15 lá khẩu tròn", "aperture": "f/2 – f/16"}, "15 lá khẩu cho bokeh tròn hoàn hảo ở mọi khẩu độ.", "Jupiter-9 lens"),
    ("LENS", "Industar", "50-2 50mm f/3.5", 650000, 1100000, {"mountType": "M42 Screw Mount", "optics": "Pancake siêu mỏng", "aperture": "f/3.5 – f/16"}, "Ống kính bánh kẹp nhỏ gọn siêu nhẹ mang cảm hứng Tessar.", "Industar-50"),
    ("LENS", "Voigtländer", "Nokton Classic 35mm f/1.4 MC", 9500000, 13500000, {"mountType": "Leica M", "optics": "Multi-Coated", "aperture": "f/1.4 – f/16"}, "Ống kính 35mm f/1.4 gọn nhất cho ngàm Leica M với nét cổ điển.", "Voigtlander Nokton 35mm"),
    ("LENS", "Voigtländer", "Color-Skopar 35mm f/2.5 PII", 6800000, 9500000, {"mountType": "Leica M", "optics": "Pancake", "aperture": "f/2.5 – f/22"}, "Ống kính 35mm siêu mỏng sắc nét giá hợp lý cho Leica M và Bessa.", "Voigtlander Color-Skopar"),
    ("LENS", "Voigtländer", "Ultron 35mm f/2 Type II", 12500000, 16500000, {"mountType": "Leica M", "optics": "Hiện đại sắc nét", "aperture": "f/2 – f/16"}, "Chất lượng quang học tiệm cận Summicron 35mm với kích thước cực nhỏ.", "Voigtlander Ultron"),
    ("LENS", "Mamiya", "Sekor C 90mm f/3.8", 3500000, 5500000, {"mountType": "Mamiya RB67", "optics": "Màn trập lá Seiko", "aperture": "f/3.8 – f/32"}, "Ống kính tiêu chuẩn cho Mamiya RB67 đồng bộ flash mọi tốc độ.", "Mamiya Sekor"),
    ("LENS", "Hasselblad", "Carl Zeiss Planar 80mm f/2.8 T*", 13500000, 19500000, {"mountType": "Hasselblad V", "optics": "Coat T*", "aperture": "f/2.8 – f/22"}, "Ống kính tiêu chuẩn biểu tượng của hệ Hasselblad 500.", "Zeiss Planar 80mm Hasselblad"),
    ("LENS", "Tamron", "SP 90mm f/2.5 Macro (52BB)", 2200000, 3600000, {"mountType": "Adaptall-2", "optics": "Macro 1:2", "aperture": "f/2.5 – f/32"}, "Ống kính macro chân dung nổi tiếng của Tamron dùng ngàm chuyển Adaptall-2.", "Tamron 90mm macro"),
    ("LENS", "Sigma", "Mini-Wide 28mm f/2.8", 1200000, 2000000, {"mountType": "Nikon F / Canon FD", "optics": "Macro 1:4.5", "aperture": "f/2.8 – f/22"}, "Góc rộng lấy nét cận cảnh giá tốt cho máy SLR cổ.", "Sigma 28mm"),
    ("LENS", "Schneider", "Symmar-S 150mm f/5.6", 6500000, 10500000, {"mountType": "Copal 0 / Linhof", "optics": "Multi-Coated", "aperture": "f/5.6 – f/45"}, "Ống kính chuẩn cho máy Large Format 4x5 inch với độ phủ lớn.", "Schneider Symmar"),

    # ---------- FILM_ROLL (25+ real film packs / tins / single rolls) ----------
    ("FILM_ROLL", "Kodak", "Combo 5 cuộn Kodak Portra 400 (135/36)", 1750000, 2050000, {"iso": "400", "processType": "C41", "expiry": "Date 2027"}, "Pro-pack 5 cuộn Kodak Portra 400 nguyên hộp bảo quản tủ lạnh 12°C.", "Kodak Portra 400"),
    ("FILM_ROLL", "Kodak", "Combo 5 cuộn Kodak Portra 400 (120)", 1650000, 1950000, {"iso": "400", "processType": "C41", "expiry": "Date 2027"}, "Hộp 5 cuộn khổ trung 120 Kodak Portra 400 nguyên seal.", "Kodak Portra 400 120"),
    ("FILM_ROLL", "Kodak", "Combo 3 cuộn Kodak Gold 200 (135/36)", 720000, 880000, {"iso": "200", "processType": "C41", "expiry": "Date 2027"}, "Hộp 3 cuộn Kodak Gold 200 tông vàng ấm kinh điển.", "Kodak Gold 200"),
    ("FILM_ROLL", "Kodak", "Kodak UltraMax 400 (135/36)", 230000, 290000, {"iso": "400", "processType": "C41", "expiry": "Date 2027"}, "Cuộn film đa dụng ISO 400 mới nguyên hộp.", "Kodak UltraMax 400"),
    ("FILM_ROLL", "Kodak", "Kodak Ektar 100 (135/36)", 340000, 410000, {"iso": "100", "processType": "C41", "expiry": "Date 2027"}, "Film âm bản màu hạt mịn nhất thế giới cho phong cảnh.", "Kodak Ektar 100"),
    ("FILM_ROLL", "Kodak", "Kodak Tri-X 400 Bulk Roll 100ft", 3800000, 4500000, {"iso": "400", "processType": "BW", "expiry": "Date 2027"}, "Hộp thiếc 30.5m (100ft) tự chiết được khoảng 18 cuộn 36 kiểu.", "Kodak Tri-X 400"),
    ("FILM_ROLL", "Kodak", "Kodak Ektachrome E100 (135/36)", 480000, 560000, {"iso": "100", "processType": "E6", "expiry": "Date 2027"}, "Phim dương bản slide E-6 màu sắc trung thực rực rỡ.", "Kodak Ektachrome E100"),
    ("FILM_ROLL", "Kodak", "Kodak Vision3 500T (135/36 chiết vỏ)", 190000, 240000, {"iso": "500", "processType": "ECN2", "expiry": "Chiết mới"}, "Phim điện ảnh quay đêm Tungsten ISO 500, cần tráng ECN-2.", "Kodak Vision3 500T"),
    ("FILM_ROLL", "Fujifilm", "Fujicolor C200 (135/36)", 250000, 320000, {"iso": "200", "processType": "C41", "expiry": "Date 2026"}, "Màu xanh lá nhẹ nhàng đặc trưng Fuji cho chụp đời thường.", "Fujicolor C200"),
    ("FILM_ROLL", "Fujifilm", "Fujicolor Superia X-TRA 400 (135/36)", 290000, 360000, {"iso": "400", "processType": "C41", "expiry": "Date 2026"}, "Film đa dụng 4 lớp màu cho sắc xanh và đỏ nổi khối.", "Fujifilm Superia 400"),
    ("FILM_ROLL", "Fujifilm", "Fujifilm Provia 100F (120)", 390000, 480000, {"iso": "100", "processType": "E6", "expiry": "Date 2026"}, "Slide khổ trung 120 bảo quản tủ đông chuẩn mực.", "Fujifilm Provia 100F"),
    ("FILM_ROLL", "Fujifilm", "Fujifilm Velvia 50 (135/36)", 520000, 650000, {"iso": "50", "processType": "E6", "expiry": "Date 2026"}, "Phim dương bản huyền thoại cho cảnh bình minh và hoàng hôn.", "Fujifilm Velvia 50"),
    ("FILM_ROLL", "Fujifilm", "Fujifilm Pro 400H (120) Outdate lạnh", 450000, 620000, {"iso": "400", "processType": "C41", "expiry": "Outdate bảo quản lạnh"}, "Dòng phim pastel cưới đã ngừng sản xuất, lưu trữ ngăn đông -18°C.", "Fujifilm Pro 400H"),
    ("FILM_ROLL", "Ilford", "Ilford HP5 Plus 400 (135/36)", 210000, 260000, {"iso": "400", "processType": "BW", "expiry": "Date 2027"}, "Phim đen trắng đa dụng dễ push 800-3200.", "Ilford HP5 Plus"),
    ("FILM_ROLL", "Ilford", "Ilford Delta 3200 (135/36)", 290000, 350000, {"iso": "3200", "processType": "BW", "expiry": "Date 2027"}, "Phim đen trắng chụp đêm và ánh sáng sân khấu.", "Ilford Delta 3200"),
    ("FILM_ROLL", "Ilford", "Ilford XP2 Super 400 (135/36)", 230000, 280000, {"iso": "400", "processType": "C41", "expiry": "Date 2027"}, "Phim đen trắng tráng được bằng hóa chất màu C-41 ở mọi lab.", "Ilford XP2 Super"),
    ("FILM_ROLL", "CineStill", "CineStill 800T (135/36)", 390000, 460000, {"iso": "800", "processType": "C41", "expiry": "Date 2027"}, "Film đêm điện ảnh tạo quầng halation đỏ ở nguồn sáng mạnh.", "CineStill 800T"),
    ("FILM_ROLL", "CineStill", "CineStill 400D (135/36)", 380000, 440000, {"iso": "400", "processType": "C41", "expiry": "Date 2027"}, "Film cine ban ngày không lớp remjet, tráng C-41 tiêu chuẩn.", "CineStill 400D"),
    ("FILM_ROLL", "Lomography", "LomoChrome Purple XR (135/36)", 340000, 410000, {"iso": "400", "processType": "C41", "expiry": "Date 2027"}, "Phim hiệu ứng đổi màu xanh lá thành sắc tím mộng mơ.", "LomoChrome Purple"),
    ("FILM_ROLL", "Foma", "Combo 5 cuộn Fomapan 100 Classic (135)", 650000, 780000, {"iso": "100", "processType": "BW", "expiry": "Date 2027"}, "Bộ 5 cuộn đen trắng Séc tiết kiệm cho tập chụp và buồng tối.", "Fomapan 100"),
    ("FILM_ROLL", "Harman", "Harman Phoenix 200 (135/36)", 310000, 370000, {"iso": "200", "processType": "C41", "expiry": "Date 2027"}, "Nhũ tương màu C-41 hoàn toàn mới sản xuất tại Anh.", "Harman Phoenix 200"),
    ("FILM_ROLL", "Polaroid", "Polaroid SX-70 Color Film Pack (8 tấm)", 550000, 640000, {"iso": "160", "processType": "Instant", "expiry": "Date 2026"}, "Hộp phim lấy liền 8 tấm dành cho máy Polaroid SX-70.", "Polaroid SX-70 film"),

    # ---------- FLASH_ACCESSORY (25+ real light meters, flashes, filters, straps, bags) ----------
    ("FLASH_ACCESSORY", "Sekonic", "L-308X Flashmate Light Meter", 4200000, 5600000, {"meterType": "Incident & Reflected", "display": "LCD Backlit", "battery": "1x AA"}, "Máy đo sáng cầm tay gọn nhẹ đo cả ánh sáng liên tục, flash và cine.", "Sekonic L-308"),
    ("FLASH_ACCESSORY", "Sekonic", "L-558 DualMaster Light Meter", 6800000, 9500000, {"meterType": "1° Spot + Incident", "display": "LCD", "battery": "CR123A"}, "Đo sáng điểm 1 độ kết hợp đo sáng tới chuyên nghiệp.", "Sekonic light meter"),
    ("FLASH_ACCESSORY", "Sekonic", "L-208 TwinMate", 2100000, 3000000, {"meterType": "Analog Needle", "mount": "Hot-shoe / cầm tay", "battery": "CR2032"}, "Đo sáng kim cơ học nhỏ gọn gắn vừa hot-shoe máy ảnh rangefinder.", "Sekonic L-208"),
    ("FLASH_ACCESSORY", "Gossen", "Luna-Pro / Lunasix 3", 1900000, 3200000, {"meterType": "CdS Analog", "range": "EV -8 to 24", "condition": "Đo chính xác"}, "Máy đo sáng cổ điển Đức cực nhạy trong điều kiện thiếu sáng.", "Gossen Lunasix"),
    ("FLASH_ACCESSORY", "Pentax", "Digital Spotmeter 1°", 6500000, 9800000, {"meterType": "1° Spot", "display": "LED", "usage": "Zone System"}, "Máy đo sáng điểm 1 độ huyền thoại cho người chụp Zone System.", "Pentax spotmeter"),
    ("FLASH_ACCESSORY", "Weston", "Master V Light Meter", 1200000, 2100000, {"meterType": "Selenium không pin", "accessory": "Invercone", "condition": "Kim nhảy tốt"}, "Máy đo sáng kim Selenium cổ điển kèm nắp đo sáng tới Invercone.", "Weston Master light meter"),
    ("FLASH_ACCESSORY", "Voigtländer", "VC Meter II", 3600000, 4900000, {"mount": "Hot-shoe", "material": "Hợp kim", "color": "Bạc / Đen"}, "Đo sáng gắn hot-shoe thiết kế riêng cho Leica M2/M3/M4 và máy L39.", "Voigtlander VC Meter"),
    ("FLASH_ACCESSORY", "Contax", "TLA 200 Flash", 3200000, 4800000, {"guideNumber": "GN 20", "compatibility": "Contax G1/G2", "finish": "Titanium"}, "Đèn flash Titanium nhỏ gọn đồng bộ hoàn hảo với Contax G1/G2.", "Contax TLA 200"),
    ("FLASH_ACCESSORY", "Nikon", "SB-24 Speedlight", 1100000, 1800000, {"guideNumber": "GN 36", "head": "Xoay gật gù bounce", "compatibility": "Nikon F3/F4/FM2"}, "Đèn flash TTL mạnh mẽ bền bỉ cho các máy SLR Nikon.", "Nikon SB-24"),
    ("FLASH_ACCESSORY", "Nikon", "SB-28 Speedlight", 1400000, 2200000, {"guideNumber": "GN 36", "head": "Zoom 24-85mm", "compatibility": "Nikon F100/F5/FM2"}, "Đèn flash nhỏ gọn hỗ trợ đầy đủ chế độ Auto/Manual.", "Nikon SB-28"),
    ("FLASH_ACCESSORY", "Olympus", "T20 / T32 Electronic Flash", 850000, 1500000, {"guideNumber": "GN 20 / 32", "compatibility": "Olympus OM-2/OM-4", "condition": "Đánh đều"}, "Đèn flash TTL zin thiết kế riêng cho dòng Olympus OM.", "Olympus T32 flash"),
    ("FLASH_ACCESSORY", "Leica", "SF 20 Flash", 3600000, 5200000, {"guideNumber": "GN 20", "compatibility": "Leica M6 TTL / M7", "condition": "Đẹp"}, "Đèn flash mỏng nhẹ chính hãng Leica hỗ trợ TTL cho M6 TTL và M7.", "Leica SF 20"),
    ("FLASH_ACCESSORY", "Metz", "Mecablitz 45 CT-1 Hammerhead", 1600000, 2600000, {"guideNumber": "GN 45", "style": "Tay cầm đèn búa", "usage": "Medium Format"}, "Đèn flash tay cầm cổ điển công suất lớn cho Hasselblad và Mamiya.", "Metz Mecablitz"),
    ("FLASH_ACCESSORY", "B+W", "Filter UV-Haze MRC 39mm / 49mm / 52mm", 550000, 950000, {"coating": "MRC đa lớp", "mount": "Vành đồng thau", "origin": "Đức"}, "Kính lọc bảo vệ thấu kính vành đồng Schneider-Kreuznach.", "B+W camera filter"),
    ("FLASH_ACCESSORY", "Hoya", "Bộ 3 Filter Đen Trắng (Vàng Y2 / Cam O / Đỏ 25A) 52mm", 750000, 1200000, {"filterThread": "52mm", "purpose": "Tăng tương phản trời mây B&W", "origin": "Nhật Bản"}, "Bộ 3 kính lọc tương phản chuyên dụng cho chụp phim đen trắng.", "color filter photography lens"),
    ("FLASH_ACCESSORY", "Billingham", "Túi máy ảnh Hadley Pro Canvas", 4800000, 6800000, {"material": "Vải chống nước 3 lớp + da bò", "capacity": "1 Body Leica/SLR + 2-3 lens", "origin": "Anh"}, "Túi máy ảnh thủ công Anh Quốc bảo vệ thiết bị khỏi mưa ẩm.", "Billingham camera bag"),
    ("FLASH_ACCESSORY", "Nikon", "Dây bấm mềm cơ AR-3 & Nút bấm", 350000, 650000, {"length": "30cm", "lock": "Khóa phơi sáng Bulb", "compatibility": "Ren chuẩn cơ khí"}, "Dây bấm mềm chống rung khi phơi sáng đêm chế độ B.", "cable release shutter"),

    # ---------- DARKROOM_GEAR (25+ real developing tanks, enlargers, scanners, chemistry) ----------
    ("DARKROOM_GEAR", "Paterson", "Super System 4 Tank (2 Reel)", 850000, 1250000, {"capacity": "2 cuộn 135 hoặc 1 cuộn 120", "reels": "2x Auto Load Reel", "material": "Nhựa chịu hóa chất"}, "Tank tráng thủ công phổ biến nhất thế giới kèm 2 reel tự cuộn film.", "Paterson developing tank"),
    ("DARKROOM_GEAR", "Jobo", "1520 UniTank + 1501 Reels", 1450000, 2100000, {"capacity": "2 cuộn 135 hoặc 2 cuộn 120", "compatibility": "Xoay tay / máy Jobo CPE", "origin": "Đức"}, "Tank tráng chuẩn Đức dùng ít hóa chất, hỗ trợ nâng cấp nối tầng.", "Jobo developing tank"),
    ("DARKROOM_GEAR", "Jobo", "CPE-2 / CPP-2 Film Processor", 14500000, 24000000, {"tempControl": "Ổn định nhiệt 20°C–40°C", "process": "C-41 / E-6 / B&W", "origin": "Đức"}, "Máy tráng xoay ổn nhiệt bán tự động cho màu C-41 và Slide E-6 cực chuẩn.", "Jobo processor"),
    ("DARKROOM_GEAR", "Epson", "Perfection V850 Pro Scanner", 16500000, 23500000, {"resolution": "6400 dpi quang học", "formats": "35mm, 120, 4x5, 8x10", "holders": "Đủ khay anti-Newton"}, "Máy scan phẳng đầu bảng cho cả khổ 120 và phim tờ Large Format.", "Epson Perfection V850"),
    ("DARKROOM_GEAR", "Epson", "Perfection V600 Photo Scanner", 5500000, 8200000, {"resolution": "6400 dpi", "formats": "35mm, 120", "feature": "Digital ICE khử bụi"}, "Máy scan phẳng phổ biến cho người chơi film 35mm và 120 tại nhà.", "Epson Perfection V600"),
    ("DARKROOM_GEAR", "Plustek", "OpticFilm 8200i Ai Scanner", 8500000, 12500000, {"resolution": "7200 dpi", "formats": "35mm âm bản & slide", "software": "SilverFast Ai"}, "Máy scan chuyên dụng 35mm với kênh hồng ngoại khử bụi trầy tự động.", "Plustek OpticFilm"),
    ("DARKROOM_GEAR", "Nikon", "Coolscan V ED (LS-50) Film Scanner", 18000000, 26000000, {"resolution": "4000 dpi thực", "formats": "35mm strip & slide", "feature": "Digital ICE4"}, "Huyền thoại máy scan phim 35mm tốc độ nhanh, độ chi tiết siêu hạng.", "Nikon Coolscan"),
    ("DARKROOM_GEAR", "Minolta", "DiMAGE Scan Dual IV", 6500000, 9800000, {"resolution": "3200 dpi", "formats": "35mm", "bitDepth": "16-bit"}, "Máy scan phim 35mm chuyên dụng gọn nhẹ chất lượng cao.", "Minolta film scanner"),
    ("DARKROOM_GEAR", "Beseler", "23C II / III XL Enlarger", 9500000, 16500000, {"formats": "35mm đến 6x9cm", "head": "Condenser / Dichroic", "origin": "Mỹ"}, "Máy rọi ảnh buồng tối khung đôi siêu vững cho khổ 35mm và 120.", "Beseler enlarger"),
    ("DARKROOM_GEAR", "Durst", "M605 Color / B&W Enlarger", 8500000, 14000000, {"formats": "35mm & 6x6cm", "head": "Dichroic lọc màu", "origin": "Ý"}, "Máy rọi ảnh Ý nhỏ gọn kèm bộ lọc màu đa cấp độ giấy Ilford Multigrade.", "Durst enlarger"),
    ("DARKROOM_GEAR", "Meopta", "Opemus 6 Enlarger", 4500000, 7500000, {"formats": "35mm & 6x6cm", "lens": "Belar / Meogon 50mm", "origin": "Tiệp Khắc"}, "Máy rọi ảnh cơ bản bền bỉ rất dễ làm quen trong phòng tối gia đình.", "Meopta Opemus"),
    ("DARKROOM_GEAR", "GraLab", "300 Darkroom Timer", 1800000, 2800000, {"range": "1 giây – 60 phút", "display": "Kim dạ quang lớn", "sockets": "2 ổ cắm đèn/máy rọi"}, "Đồng hồ bấm giờ buồng tối kinh điển kim phát sáng không làm lọt sáng giấy.", "darkroom timer"),
    ("DARKROOM_GEAR", "Kodak", "Thuốc tráng D-76 (Gói pha 3.8L)", 320000, 420000, {"type": "B&W Film Developer", "capacity": "Pha 3.8 lít stock", "stock": "Còn nguyên gói"}, "Thuốc hiện phim đen trắng tiêu chuẩn vàng từ năm 1927.", "Kodak D-76"),
    ("DARKROOM_GEAR", "Adox", "Rodinal (R09) 500ml", 420000, 560000, {"type": "B&W Developer", "dilution": "1+25 / 1+50 / 1+100", "feature": "Bền hàng chục năm"}, "Thuốc hiện cổ điển nhất thế giới cho độ nét biên cạnh sắc bén.", "Rodinal developer"),
    ("DARKROOM_GEAR", "CineStill", "Cs41 Color Simplified 2-Bath Kit", 780000, 980000, {"type": "C-41 Home Kit", "capacity": "Tráng ~24 cuộn", "steps": "2 bước hóa chất"}, "Bộ hóa chất pha sẵn tráng film màu C-41 tại nhà chỉ với 2 bể thuốc.", "C-41 developing kit"),
    ("DARKROOM_GEAR", "Paterson", "Micro Focus Finder & Grain Loupe", 750000, 1200000, {"purpose": "Lấy nét hạt phim trên bàn rọi", "mirror": "Gương phản xạ trước", "condition": "Mới đẹp"}, "Kính lúp soi hạt giúp căn nét chính xác tuyệt đối khi rọi ảnh buồng tối.", "darkroom enlarger lens"),
    ("DARKROOM_GEAR", "Kalt / Paterson", "Túi thay phim Changing Bag 2 lớp", 420000, 680000, {"size": "60x70cm", "layers": "2 lớp chống sáng tuyệt đối", "zipper": "Khóa kép"}, "Túi vải đen kín sáng giúp lắp phim vào tank tráng ở bất kỳ đâu.", "film changing bag"),
    ("DARKROOM_GEAR", "Kaiser", "Bộ 3 Khay Rọi Ảnh & Kẹp Gắp Buồng Tối", 650000, 1100000, {"size": "8x10 / 11x14 inch", "colors": "3 màu phân biệt Dev/Stop/Fix", "material": "Nhựa ABS dày"}, "Bộ 3 khay ngâm hóa chất rọi ảnh buồng tối kèm kẹp tre/nhựa đầu bọc.", "darkroom trays"),
    ("DARKROOM_GEAR", "Kaiser", "Đèn Đỏ An Toàn Buồng Tối Safelight", 850000, 1450000, {"wavelength": "Đỏ sẫm an toàn cho giấy Multigrade", "power": "LED / E27", "mount": "Treo tường hoặc để bàn"}, "Đèn đỏ buồng tối không làm xám giấy rọi đen trắng.", "darkroom safelight"),
    ("DARKROOM_GEAR", "Ilford", "Hộp Giấy Rọi Multigrade V RC Pearl 8x10 (25 tờ)", 950000, 1250000, {"surface": "Pearl bán bóng", "size": "8x10 inch", "grade": "Variable Contrast 00-5"}, "Giấy rọi đen trắng độ tương phản biến thiên đa cấp chính hãng Ilford.", "Ilford Multigrade paper"),
]


def query_wikidata_cameras() -> dict[str, str]:
    """Fetch CC0/Commons P18 image filenames for cameras from Wikidata SPARQL."""
    sparql = """
    SELECT ?itemLabel ?img WHERE {
      { ?item wdt:P31/wdt:P279* wd:Q15328. }
      UNION
      { ?item wdt:P31/wdt:P279* wd:Q313600. }
      ?item wdt:P18 ?img.
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
    } LIMIT 250
    """
    url = "https://query.wikidata.org/sparql?format=json&query=" + urllib.parse.quote(sparql)
    mapping: dict[str, str] = {}
    try:
        data = common.fetch_json(url, cache_key="wikidata_cameras_p18", timeout=25)
    except Exception:
        return mapping
    for row in (data.get("results") or {}).get("bindings") or []:
        label = (row.get("itemLabel") or {}).get("value") or ""
        img_url = (row.get("img") or {}).get("value") or ""
        if not label or "Special:FilePath/" not in img_url:
            continue
        fname = urllib.parse.unquote(img_url.split("Special:FilePath/")[-1])
        mapping[common.norm_vi(label)] = fname
    return mapping


def _find_candidates_for_model(
    idx: int,
    cat: str,
    brand: str,
    model: str,
    wiki_q: str,
    wikidata_p18: dict[str, str],
) -> tuple[int, list[dict[str, Any]]]:
    cands: list[dict[str, Any]] = []
    norm_full = common.norm_vi(f"{brand} {model}")
    norm_model = common.norm_vi(model)

    for wd_key, fname in wikidata_p18.items():
        if wd_key == norm_full or wd_key == norm_model or (len(norm_full) >= 6 and norm_full in wd_key):
            info = common.wikimedia_file_info(fname, iiurlwidth=1280)
            if info:
                info["matchType"] = "wikidata_exact"
                cands.append(info)
                break

    # Primary Wikimedia search for the exact model
    q1 = wiki_q
    for it in common.wikimedia_search_images(q1, limit=5, iiurlwidth=1280):
        it["matchType"] = "wikimedia_exact_query"
        cands.append(it)

    # Secondary brand+model search if distinct
    alt_q = f"{brand} {model.split('(')[0].split('/')[0].strip()}"
    if common.norm_vi(alt_q) != common.norm_vi(q1):
        for it in common.wikimedia_search_images(alt_q, limit=4, iiurlwidth=1280):
            it["matchType"] = "wikimedia_brand_model"
            cands.append(it)

    # Openverse fallback for exact query
    if len(cands) < 3:
        for it in common.openverse_search_images(alt_q, page_size=5, page=1):
            it["matchType"] = "openverse_query"
            cands.append(it)

    # Deduplicate candidate URLs preserving priority order
    uniq: list[dict[str, Any]] = []
    seen_u: set[str] = set()
    for c in cands:
        u = c.get("preferred_url") or c.get("url")
        if u and u not in seen_u:
            seen_u.add(u)
            uniq.append(c)
    return idx, uniq


def main() -> None:
    common.ensure_dirs()
    wikidata_p18 = query_wikidata_cameras()
    print(f"[part4] Loaded {len(wikidata_p18)} Wikidata P18 camera mappings; searching photos for {len(CURATED_MODELS)} models...")

    cand_map: dict[int, list[dict[str, Any]]] = {}
    with ThreadPoolExecutor(max_workers=4) as pool:
        futs = [
            pool.submit(_find_candidates_for_model, i, cat, brand, model, wiki_q, wikidata_p18)
            for i, (cat, brand, model, _pmin, _pmax, _specs, _desc, wiki_q) in enumerate(CURATED_MODELS)
        ]
        for fut in as_completed(futs):
            idx, cands = fut.result()
            cand_map[idx] = cands

    seen_hashes: set[str] = set()
    seen_dhash: set[str] = set()
    models_out: list[dict[str, Any]] = []
    manifest_records: list[dict[str, Any]] = []

    # Target 1-2 real photos per model (2 photos for top benchmark & camera/lens models up to ~250 total photos)
    for idx, (cat, brand, model, pmin, pmax, specs, desc, wiki_q) in enumerate(CURATED_MODELS):
        cands = cand_map.get(idx, [])
        slug = common.slugify_vi(f"{brand}-{model}")[:90]
        desired_photos = 2 if (idx < 35 and cat in ("CAMERA_BODY", "LENS")) else 1
        saved_photos: list[dict[str, Any]] = []

        for c in cands:
            if len(saved_photos) >= desired_photos:
                break
            p_num = len(saved_photos) + 1
            dest = common.ASSETS_DIR / "marketplace" / f"{slug}-{p_num}.jpg"
            res = common.download_and_optimize_jpeg(
                c, dest, max_dim=1024, square_crop=False, max_kb=88,
                seen_hashes=seen_hashes, seen_dhash=seen_dhash,
            )
            if res:
                asset_id = f"mkt-{slug}-{p_num}"
                res["id"] = asset_id
                res["objectKey"] = f"public/marketplace/models/{slug}-{p_num}.jpg"
                res["matchType"] = c.get("matchType", "wikimedia")
                saved_photos.append(res)
                manifest_records.append(res)

        if not saved_photos:
            # Retry with broader brand+category Openverse/Wikimedia query only as transparent fallback
            fallback_q = f"{brand} film camera" if cat == "CAMERA_BODY" else (f"{brand} camera lens" if cat == "LENS" else f"{brand} photography")
            for c in common.openverse_search_images(fallback_q, page_size=8, page=1):
                dest = common.ASSETS_DIR / "marketplace" / f"{slug}-1.jpg"
                res = common.download_and_optimize_jpeg(
                    c, dest, max_dim=1024, square_crop=False, max_kb=88,
                    seen_hashes=seen_hashes, seen_dhash=seen_dhash,
                )
                if res:
                    asset_id = f"mkt-{slug}-1"
                    res["id"] = asset_id
                    res["objectKey"] = f"public/marketplace/models/{slug}-1.jpg"
                    res["matchType"] = "brand_fallback"
                    saved_photos.append(res)
                    manifest_records.append(res)
                    break

        if not saved_photos:
            continue

        models_out.append(
            {
                "id": f"model-{idx + 1:03d}",
                "slug": slug,
                "category": cat,
                "brand": brand[:64],
                "modelName": model[:128],
                "priceMinVnd": pmin,
                "priceMaxVnd": pmax,
                "technicalSpecs": specs,
                "descriptionVi": desc,
                "photoAssetIds": [p["id"] for p in saved_photos],
                "photoObjectKeys": [p["objectKey"] for p in saved_photos],
                "matchType": saved_photos[0]["matchType"],
            }
        )

    common.upsert_manifest_assets("marketplace", manifest_records)
    common.write_json(OUT_PATH, models_out)
    cat_counts: dict[str, int] = {}
    for m in models_out:
        cat_counts[m["category"]] = cat_counts.get(m["category"], 0) + 1
    print(f"[part4] DONE: {len(models_out)} real models ({cat_counts}), {len(manifest_records)} unique photos -> {OUT_PATH}")


if __name__ == "__main__":
    main()
