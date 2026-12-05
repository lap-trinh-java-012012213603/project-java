"""Part 7: Collect real community photos + authentic Vietnamese expert articles, Q&A, workshops, and reviews."""

from __future__ import annotations

import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common

OUT_PATH = common.DATA_DIR / "06_community_content.json"
WORKSHOP_GEO_CACHE_PATH = common.CACHE_DIR / "nominatim_workshop_cache.json"

COMMUNITY_PHOTO_QUERIES = [
    ("wikimedia", "photographic darkroom trays enlarger", 20),
    ("wikimedia", "film negatives hanging dry darkroom", 15),
    ("wikimedia", "vintage camera repair workbench", 15),
    ("wikimedia", "photography exhibition gallery prints", 15),
    ("openverse", "analog film photography camera workshop", 20),
    ("openverse", "photowalk street photographers camera", 20),
    ("openverse", "developing black and white film tank", 20),
    ("openverse", "film scanner negatives desk", 15),
]

WORKSHOP_VENUES: list[tuple[str, str, str, str, str, int, int]] = [
    # (workshop_type, title, location_address, district, city, ticket_price_vnd, max_participants)
    ("PHOTOWALK", "Photowalk Sáng Sớm Kiến Trúc Pháp Cổ Quận 1", "02 Công xã Paris, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh", "Quận 1", "TP. Hồ Chí Minh", 0, 28),
    ("PHOTOWALK", "Dạo Phim Cuối Tuần Bảo Tàng Mỹ Thuật & Chợ Cũ", "97A Phó Đức Chính, Phường Nguyễn Thái Bình, Quận 1, TP. Hồ Chí Minh", "Quận 1", "TP. Hồ Chí Minh", 50000, 25),
    ("PHOTOWALK", "Săn Ánh Nắng Chiều Chung Cư Tôn Thất Đạm", "14 Tôn Thất Đạm, Phường Nguyễn Thái Bình, Quận 1, TP. Hồ Chí Minh", "Quận 1", "TP. Hồ Chí Minh", 0, 20),
    ("PHOTOWALK", "Lang Thang Phim Chợ Bình Tây & Chợ Lớn", "57A Tháp Mười, Phường 2, Quận 6, TP. Hồ Chí Minh", "Quận 6", "TP. Hồ Chí Minh", 0, 25),
    ("PHOTOWALK", "Hoàng Hôn Trên Bến Bạch Đằng & Phà Thủ Thiêm", "02 Tôn Đức Thắng, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh", "Quận 1", "TP. Hồ Chí Minh", 0, 30),
    ("WORKSHOP", "Workshop Tráng Phim Đen Trắng Thủ Công Bằng D-76", "199bis Nguyễn Văn Hưởng, Phường Thảo Điền, TP. Thủ Đức, TP. Hồ Chí Minh", "TP. Thủ Đức", "TP. Hồ Chí Minh", 320000, 14),
    ("WORKSHOP", "Workshop Kiểm Tra & Thay Mút Chắn Sáng Máy SLR", "193/8 Nam Kỳ Khởi Nghĩa, Phường Võ Thị Sáu, Quận 3, TP. Hồ Chí Minh", "Quận 3", "TP. Hồ Chí Minh", 250000, 16),
    ("WORKSHOP", "Workshop Đọc Contact Sheet & Biên Tập Bộ Ảnh Phim", "525/74 Huỳnh Văn Bánh, Phường 14, Quận Phú Nhuận, TP. Hồ Chí Minh", "Quận Phú Nhuận", "TP. Hồ Chí Minh", 180000, 18),
    ("WORKSHOP", "Thực Hành Đo Sáng Zone System & Phim Khổ Trung 120", "8B Hồ Hảo Hớn, Phường Cô Giang, Quận 1, TP. Hồ Chí Minh", "Quận 1", "TP. Hồ Chí Minh", 290000, 15),
    ("PHOTOWALK", "Sài Gòn Đêm Với CineStill 800T & Đèn Neon", "Bùi Viện, Phường Phạm Ngũ Lão, Quận 1, TP. Hồ Chí Minh", "Quận 1", "TP. Hồ Chí Minh", 80000, 22),
    ("PHOTOWALK", "Photowalk Phố Cổ Hà Nội & Bờ Hồ Hoàn Kiếm", "Đinh Tiên Hoàng, Phường Hàng Trống, Quận Hoàn Kiếm, Hà Nội", "Quận Hoàn Kiếm", "Hà Nội", 0, 30),
    ("PHOTOWALK", "Chụp Phim Sớm Trên Cầu Long Biên & Bãi Giữa", "Cầu Long Biên, Phường Ngọc Thụy, Quận Long Biên, Hà Nội", "Quận Long Biên", "Hà Nội", 0, 25),
    ("PHOTOWALK", "Chuyến Tàu Sớm Phố Đường Tàu & Ga Hà Nội", "120 Lê Duẩn, Phường Cửa Nam, Quận Hoàn Kiếm, Hà Nội", "Quận Hoàn Kiếm", "Hà Nội", 0, 20),
    ("PHOTOWALK", "Nét Cổ Kính Văn Miếu Quốc Tử Giám Trên Film Đen Trắng", "58 Quốc Tử Giám, Phường Văn Miếu, Quận Đống Đa, Hà Nội", "Quận Đống Đa", "Hà Nội", 50000, 24),
    ("PHOTOWALK", "Hoàng Hôn Hồ Tây & Chùa Trấn Quốc", "Thanh Niên, Phường Yên Phụ, Quận Tây Hồ, Hà Nội", "Quận Tây Hồ", "Hà Nội", 0, 28),
    ("PHOTOWALK", "Làng Cổ Đường Lâm Một Ngày Film 120", "Đường Lâm, Thị xã Sơn Tây, Hà Nội", "Thị xã Sơn Tây", "Hà Nội", 150000, 20),
    ("WORKSHOP", "Workshop Tráng Scan ECN-2 & Xử Lý Lớp Than Remjet", "1B Lê Phụng Hiểu, Phường Tràng Tiền, Quận Hoàn Kiếm, Hà Nội", "Quận Hoàn Kiếm", "Hà Nội", 280000, 16),
    ("WORKSHOP", "Gặp Gỡ Cộng Đồng & Soi Kính Rangefinder Leica/Canon", "67 Trần Hưng Đạo, Phường Trần Hưng Đạo, Quận Hoàn Kiếm, Hà Nội", "Quận Hoàn Kiếm", "Hà Nội", 100000, 20),
    ("WORKSHOP", "Nhập Môn Chụp Phim Cho Người Mới: Chọn Máy & Cuộn Phim Đầu", "102A3 Ngõ 72 Nguyễn Chí Thanh, Phường Láng Thượng, Quận Đống Đa, Hà Nội", "Quận Đống Đa", "Hà Nội", 120000, 22),
    ("WORKSHOP", "Tự Bảo Dưỡng Lau Nấm Mốc Cơ Bản Cho Ống Kính MF", "418 Bạch Mai, Phường Trương Định, Quận Hai Bà Trưng, Hà Nội", "Quận Hai Bà Trưng", "Hà Nội", 220000, 14),
    ("PHOTOWALK", "Hội An Chiều Đèn Lồng & Chùa Cầu Trên Kodak Portra", "Chùa Cầu, Nguyễn Thị Minh Khai, TP. Hội An, Quảng Nam", "TP. Hội An", "Quảng Nam", 0, 25),
    ("PHOTOWALK", "Bình Minh Biển Mỹ Khê & Bán Đảo Sơn Trà", "Hoàng Sa, Phường Thọ Quang, Quận Sơn Trà, Đà Nẵng", "Quận Sơn Trà", "Đà Nẵng", 0, 24),
    ("PHOTOWALK", "Nhịp Sống Sông Hàn & Cầu Rồng Đêm", "Bạch Đằng, Phường Hải Châu 1, Quận Hải Châu, Đà Nẵng", "Quận Hải Châu", "Đà Nẵng", 0, 26),
    ("WORKSHOP", "Giao Lưu Analog Miền Trung: Scan Noritsu vs Frontier", "31 Nguyễn Quang Bích, Phường Hòa Cường Bắc, Quận Hải Châu, Đà Nẵng", "Quận Hải Châu", "Đà Nẵng", 120000, 18),
    ("PHOTOWALK", "Kinh Thành Huế & Phố Cổ Bao Vinh Qua Lăng Kính Film", "Đại Nội Huế, Đường 23 Tháng 8, Phường Thuận Hòa, TP. Huế, Thừa Thiên Huế", "TP. Huế", "Thừa Thiên Huế", 50000, 22),
    ("PHOTOWALK", "Sương Sớm Đồi Vọng Cảnh & Sông Hương", "Huyền Trân Công Chúa, Phường Thủy Biều, TP. Huế, Thừa Thiên Huế", "TP. Huế", "Thừa Thiên Huế", 0, 20),
    ("WORKSHOP", "Workshop Dương Bản Slide E-6 & Bàn Đèn Ngắm Phim", "Số 3 Kiệt 62 Phan Chu Trinh, Phường Trường An, TP. Huế, Thừa Thiên Huế", "TP. Huế", "Thừa Thiên Huế", 260000, 14),
    ("PHOTOWALK", "Sương Mù Sớm Mai Tại Ga Đà Lạt Cổ", "01 Quang Trung, Phường 10, TP. Đà Lạt, Lâm Đồng", "TP. Đà Lạt", "Lâm Đồng", 50000, 25),
    ("PHOTOWALK", "Dạo Quanh Hồ Xuân Hương & Nhà Thờ Con Gà", "15 Trần Phú, Phường 3, TP. Đà Lạt, Lâm Đồng", "TP. Đà Lạt", "Lâm Đồng", 0, 30),
    ("WORKSHOP", "Workshop Tráng Phim Đen Trắng & Rửa Khô Tại Đà Lạt", "Số 2 Hà Huy Tập, Phường 3, TP. Đà Lạt, Lâm Đồng", "TP. Đà Lạt", "Lâm Đồng", 250000, 15),
    ("PHOTOWALK", "Bình Minh Chợ Nổi Cái Răng & Bến Ninh Kiều", "Hai Bà Trưng, Phường Tân An, Quận Ninh Kiều, Cần Thơ", "Quận Ninh Kiều", "Cần Thơ", 80000, 20),
    ("PHOTOWALK", "Kiến Trúc Phố Cảng & Nhà Hát Lớn Hải Phòng", "28 Trần Hưng Đạo, Phường Hoàng Văn Thụ, Quận Hồng Bàng, Hải Phòng", "Quận Hồng Bàng", "Hải Phòng", 0, 24),
    ("PHOTOWALK", "Nắng Biển Nha Trang & Tháp Bà Ponagar", "Đường 2 Tháng 4, Phường Vĩnh Phước, TP. Nha Trang, Khánh Hòa", "TP. Nha Trang", "Khánh Hòa", 0, 22),
    ("PHOTOWALK", "Hoàng Hôn Hải Đăng Vũng Tàu Trên Phim Slide", "Hải Đăng, Phường 2, TP. Vũng Tàu, Bà Rịa - Vũng Tàu", "TP. Vũng Tàu", "Bà Rịa - Vũng Tàu", 0, 24),
    ("PHOTOWALK", "Sa Pa Mùa Mây & Bản Cát Cát Bằng Máy Cơ", "Cầu Mây, Thị xã Sa Pa, Lào Cai", "Thị xã Sa Pa", "Lào Cai", 100000, 18),
    ("PHOTOWALK", "Khám Phá Vịnh Hạ Long & Làng Chài Trên Ektar 100", "Trần Quốc Nghiễn, Phường Hồng Gai, TP. Hạ Long, Quảng Ninh", "TP. Hạ Long", "Quảng Ninh", 0, 20),
    ("PHOTOWALK", "Buôn Ma Thuột Phố Cà Phê & Bảo Tàng Thế Giới Cà Phê", "Nguyễn Đình Chiểu, Phường Tân Lợi, TP. Buôn Ma Thuột, Đắk Lắk", "TP. Buôn Ma Thuột", "Đắk Lắk", 50000, 20),
    ("PHOTOWALK", "Phố Biển Quy Nhơn & Tháp Đôi Chăm Pa", "Trần Hưng Đạo, Phường Đống Đa, TP. Quy Nhơn, Bình Định", "TP. Quy Nhơn", "Bình Định", 0, 22),
    ("PHOTOWALK", "Mỹ Tho Phố Sông Tiền & Chùa Vĩnh Tràng", "Nguyễn Trung Trực, Phường 8, TP. Mỹ Tho, Tiền Giang", "TP. Mỹ Tho", "Tiền Giang", 0, 20),
    ("PHOTOWALK", "Chợ Đêm Phan Thiết & Mũi Né Hoàng Hôn", "Nguyễn Đình Chiểu, Phường Hàm Tiến, TP. Phan Thiết, Bình Thuận", "TP. Phan Thiết", "Bình Thuận", 0, 22),
]

ARTICLE_SPECS: list[tuple[str, str, str]] = [
    ("FILM_REVIEW", "Đánh giá chi tiết Kodak Portra 400: Vì sao vẫn là chuẩn mực chân dung", "Portra 400 có dải latitude rộng tới hơn 13 stop, giữ màu da trung thực ngay cả khi chụp dư sáng +1 đến +2 stop và cho độ chuyển mượt trên cả máy scan Noritsu lẫn Frontier."),
    ("FILM_REVIEW", "Kodak Gold 200 ở khổ 135 vs 120: Chất vàng ấm dưới nắng Việt Nam", "Gold 200 mang sắc vàng hổ phách dễ chịu vào khung giờ 15h-17h. Phiên bản khổ 120 giảm hẳn độ hạt và cho độ nổi khối ấn tượng trên Rolleiflex hoặc Mamiya."),
    ("FILM_REVIEW", "CineStill 800T và quầng Halation đỏ: Bí quyết chụp đêm không bị cháy", "Vì lớp than remjet đã được loại bỏ trước khi đóng vỏ, ánh sáng đèn neon và đèn xe đi xuyên qua đế phim phản xạ ngược tạo viền đỏ đặc trưng. Nên đo sáng vào vùng bóng tối hoặc bù +0.5 stop."),
    ("FILM_REVIEW", "Kodak Vision3 250D (ECN-2): Lựa chọn tiết kiệm cho phim điện ảnh ban ngày", "Vision3 250D có dải động tương đương Portra nhưng giá thành dễ tiếp cận hơn nhiều. Khi tráng đúng quy trình ECN-2 ở 41.1°C, ảnh giữ màu trung tính rất dễ hậu kỳ."),
    ("FILM_REVIEW", "Kodak Vision3 500T vs CineStill 800T: Có cần trả thêm tiền?", "Vision3 500T vẫn giữ lớp chống lóa remjet nên kiểm soát đèn đêm sạch sẽ không bị halo đỏ. Nếu thích sự trung thực điện ảnh sạch hạt, 500T tráng ECN-2 là lựa chọn hàng đầu."),
    ("FILM_REVIEW", "Ilford HP5 Plus 400: Khả năng đẩy sáng Push +1, +2 và +3 stop", "HP5 Plus là cuộn phim đen trắng linh hoạt nhất thế giới. Ở ISO 1600 khi tráng trong Microphen hoặc D-76 (1+1), hạt phim vẫn gọn và chi tiết vùng tối giữ tốt."),
    ("FILM_REVIEW", "Kodak Tri-X 400: Chất hạt báo chí cổ điển từ 1954 đến nay", "Tri-X 400 cho độ tương phản gắt ở midtone và vùng đen sâu thẳm. Khi tráng bằng Kodak D-76 (20°C, 6 phút 45 giây – 7 phút 30 giây), hạt phim hiện rõ đầy cá tính."),
    ("FILM_REVIEW", "Fujicolor C200 và Fujifilm 200: Khác biệt thực tế giữa hai thế hệ", "Fujicolor C200 đời cũ sản xuất tại Nhật nổi bật với sắc xanh lục dịu và tím nhẹ ở vùng tối, trong khi Fuji 200 đời mới mang xu hướng vàng ấm gần với Kodak Gold."),
    ("FILM_REVIEW", "Fujifilm Superia X-TRA 400: Sức hút lớp màu thứ 4 dưới đèn huỳnh quang", "Nhờ lớp nhạy xanh cyan bổ sung, Superia 400 cân bằng rất tốt ánh sáng hỗn hợp trong quán cà phê hoặc chợ đêm Việt Nam."),
    ("FILM_REVIEW", "Kodak Ektar 100: Bão hòa màu tối đa cho phong cảnh và kiến trúc", "Ektar 100 là phim âm bản màu có hạt mịn nhất hiện nay, cực hợp chụp biển, núi và kiến trúc nắng gắt, nhưng cần tránh chụp chân dung cận mặt dễ ngả đỏ."),
    ("FILM_REVIEW", "Kodak Ektachrome E100 (E-6): Cảm giác ngắm phim dương bản trên bàn đèn", "Phim slide E-6 có dải động hẹp khoảng 5–6 stop, đòi hỏi đo sáng cực kỳ chính xác vào vùng sáng, bù lại màu trắng tinh khiết và độ sâu màu không phim âm bản nào sánh kịp."),
    ("FILM_REVIEW", "Fujifilm Velvia 50 vs Provia 100F: Chọn slide nào cho chuyến đi Đà Lạt", "Velvia 50 đẩy bão hòa màu rực rỡ cực mạnh hợp bình minh sương mù, còn Provia 100F giữ màu sắc trung thực tự nhiên và dễ phơi sáng hơn."),
    ("FILM_REVIEW", "Ilford XP2 Super 400: Phim đen trắng tráng thuốc màu C-41 siêu tiện", "XP2 Super dùng thuốc nhuộm thay cho hạt bạc cuối cùng nên gần như không thấy hạt ở scan, đồng thời có thể gửi bất kỳ lab màu C-41 nào gần nhà."),
    ("FILM_REVIEW", "Harman Phoenix 200: Trải nghiệm nhũ tương màu hoàn toàn mới từ Anh", "Phoenix 200 cho độ tương phản cao, màu đỏ cam rực và hiệu ứng halation nhẹ, rất hợp chụp nắng đẹp ở tốc độ đúng ISO 200 hoặc 160."),
    ("FILM_REVIEW", "Kentmere Pan 400 và Fomapan 100: Cặp đôi đen trắng tiết kiệm cho sinh viên", "Cả hai dòng phim đều có giá chỉ bằng một nửa Tri-X/Delta, rất phù hợp để luyện tập đo sáng bằng mắt và tự tráng tại nhà."),

    ("DARKROOM_TECHNIQUE", "Quy trình chuẩn C-41 ở 37.8°C (100°F): Kiểm soát nhiệt độ và thời gian 3 phút 15 giây", "Hóa chất màu C-41 nhạy cảm trực tiếp với nhiệt độ dung dịch Developer (±0.3°C). Nhiệt độ quá cao gây lệch cân bằng màu đỏ/lục và tăng base fog."),
    ("DARKROOM_TECHNIQUE", "Quy trình tráng phim điện ảnh ECN-2 ở 41.1°C và cách tẩy lớp than Remjet", "Lớp than remjet bảo vệ phim khỏi trầy xước và tĩnh điện trong máy quay. Trong quy trình ECN-2 chuẩn, dung dịch kiềm pre-bath giúp làm mềm và rửa sạch hoàn toàn lớp than trước khi vào bể hiện."),
    ("DARKROOM_TECHNIQUE", "Hướng dẫn tự tráng đen trắng với Kodak D-76 (Stock vs 1+1) tại nhà", "Pha D-76 ở 20°C: với Ilford HP5 Plus 400, thời gian tiêu chuẩn ở Stock là 7 phút 30 giây và pha loãng 1+1 là 11 phút cho độ nét biên tốt hơn."),
    ("DARKROOM_TECHNIQUE", "So sánh thuốc hiện Rodinal (R09) pha 1+25, 1+50 và Stand Development 1+100", "Rodinal là thuốc hiện cổ điển nhất còn sản xuất. Pha 1+50 hoặc Stand 1+100 (60 phút) giúp tiết kiệm hóa chất tối đa và giữ chi tiết vùng sáng cực tốt."),
    ("DARKROOM_TECHNIQUE", "Tráng phim dương bản E-6 tại nhà: Kiểm soát First Developer 6 phút", "E-6 đòi hỏi hai bước hiện: hiện đen trắng lần đầu trong 6 phút ở 37.8°C để quyết định độ sáng toàn khung hình, sau đó mới hiện màu tạo dương bản."),
    ("DARKROOM_TECHNIQUE", "So sánh máy scan Noritsu HS-1800 và Fujifilm Frontier SP-3000", "Noritsu HS-1800 cho file sắc nét, dải động rộng, xuất TIFF 16-bit sạch và xử lý đen trắng chuẩn; trong khi Frontier SP-3000 nổi bật với sắc xanh mint nhẹ và độ tương phản hoài cổ."),
    ("DARKROOM_TECHNIQUE", "Kỹ thuật số hóa phim âm bản bằng máy ảnh DSLR/Mirrorless và ống kính Macro", "Để đạt kết quả ngang ngửa lab, cần nguồn đèn bàn CRI >= 95, giữ phim phẳng tuyệt đối bằng holder kính, khẩu tối ưu f/5.6–f/8 và đảo màu bằng Negative Lab Pro."),
    ("DARKROOM_TECHNIQUE", "Rọi ảnh thủ công Silver Gelatin trên giấy Ilford Multigrade V", "Sử dụng bộ lọc đa cấp từ Grade 00 đến Grade 5 giúp kiểm soát độ tương phản cục bộ (dodge & burn) trực tiếp dưới ánh đèn đỏ an toàn buồng tối."),
    ("DARKROOM_TECHNIQUE", "Cách tránh vệt nước (Water Spot) và bụi xước khi phơi khô cuộn phim", "Sau khi rửa sạch với nước khử ion, ngâm phim 30 giây trong dung dịch Photo-Flo pha loãng cực nhẹ (2ml/lít) và treo nơi kín gió."),
    ("DARKROOM_TECHNIQUE", "An toàn hóa chất phòng tối: Thông gió, xử lý thuốc định hình bạc (Fixer) và găng tay", "Không đổ thuốc Fixer đã qua sử dụng nhiều lần chứa bạc hòa tan bừa bãi; luôn đeo găng tay nitrile và mở quạt thông gió khi pha thuốc màu C-41/ECN-2."),
    ("DARKROOM_TECHNIQUE", "Push và Pull phim trong buồng tối: Khi nào nên tăng thời gian ngâm thuốc?", "Khi chụp thiếu sáng ở ISO cao hơn định mức (Push +1/+2), tăng thời gian ngâm trong Developer khoảng 25–40% mỗi stop để kéo mật độ vùng midtone lên."),
    ("DARKROOM_TECHNIQUE", "Đọc mật độ âm bản (Negative Density) để phân biệt lỗi chụp với lỗi tráng", "Kiểm tra dòng chữ ký hiệu cạnh biên phim (edge markings): nếu chữ viền mờ nhạt là lỗi tráng yếu; nếu chữ viền đậm nét mà khung ảnh trống là lỗi chụp thiếu sáng hoặc kẹt màn trập."),
    ("DARKROOM_TECHNIQUE", "Lưu trữ âm bản lâu dài: Bọc bảo quản Archival (PrintFile) và độ ẩm 35–45% RH", "Tránh dùng bọc nhựa PVC giá rẻ dễ tiết axit làm phai màu thuốc nhuộm. Dùng sleeve polypropylene/polyester và hộp chống ẩm ổn định."),

    ("CAMERA_REPAIR", "Nhận biết dấu hiệu hở sáng (Light Leak) và tự thay mút chắn sáng nắp lưng SLR", "Vệt sáng cam/đỏ chạy ngang khung hình thường đến từ mút xốp nắp lưng bị bở mục sau 30-40 năm. Dùng cồn isopropyl cạo sạch mút cũ và dán xốp 1.5mm–2mm mới."),
    ("CAMERA_REPAIR", "Kiểm tra sai tốc độ màn trập chậm (1s – 1/15s) trên máy cơ trước khi mua", "Bánh răng hồi chậm (slow-speed escapement) thường bị khô dầu dẫn đến kẹt màn trập ở tốc 1s và 1/2s. Lắng nghe tiếng rít đều của bộ đếm cơ khí khi thử máy."),
    ("CAMERA_REPAIR", "Vệ sinh chân tiếp xúc pin và đo sáng CDS bị oxy hóa trên Nikon FM2 / Canon AE-1", "Pin cúc áo cũ chảy axit gây xanh chân đồng làm kim đo sáng nhảy loạn hoặc chết nguồn. Dùng giấm trắng/cồn IPA làm sạch cẩn thận trước khi lắp pin SR44 mới."),
    ("CAMERA_REPAIR", "Căn chỉnh điểm vàng (Rangefinder Alignment) ngang và dọc trên Leica M & Canonet", "Khi lấy nét vô cực mà hai bóng hình trong điểm vàng chưa chập làm một theo chiều ngang hoặc lệch chiều dọc, cần căn lại vít chỉnh gương lật trong hốc chỉnh."),
    ("CAMERA_REPAIR", "Phân biệt nấm mốc (Fungus), mù thấu kính (Haze) và tách keo (Balsam Separation)", "Mốc có dạng sợi rễ tre ăn dần lớp coat; haze tạo màn sương mờ làm giảm tương phản; còn balsam separation hiện viền cầu vồng ở rìa kính không thể lau sạch bằng dung dịch thường."),
    ("CAMERA_REPAIR", "Xử lý bệnh rít vòng nét (Stiff Focus Helicoid) trên ống kính MF Takumar và Helios", "Mỡ bôi trơn cũ sau 40 năm bị đông cứng hoặc chảy dầu vào lá khẩu. Cần tháo vòng helicoid vệ sinh dầu cũ và tra mỡ chuyên dụng Helimax-XP."),
    ("CAMERA_REPAIR", "Lá khẩu dính dầu (Oily Aperture Blades) và cách khắc phục triệt để", "Dầu từ vòng nét thấm vào lá khẩu khiến ống kính khép khẩu chậm, gây cháy sáng khi chụp tốc cao. Giải pháp duy nhất là tháo rời từng lá khẩu để tẩy dầu bằng xăng thơm hoặc IPA."),
    ("CAMERA_REPAIR", "Lỗi rít màn trập 'Canon Squeak' trên Canon AE-1 / A-1 và cách tra dầu chuẩn", "Tiếng kêu rít khi bấm cò trên dòng Canon A-series xuất phát từ bộ truyền động gương bị khô dầu. Cần tra đúng 1 giọt dầu máy nhẹ vào bánh răng đồng ở phía dưới cụm cò."),
    ("CAMERA_REPAIR", "Kiểm tra rách rèm vải (Shutter Curtain Pinholes) trên Leica M và Fed/Zorki", "Tháo ống kính và rọi đèn pin trực tiếp vào rèm màn trập vải trong phòng tối để phát hiện lỗ thủng nhỏ li ti do bị mặt trời đốt cháy qua ống kính."),
    ("CAMERA_REPAIR", "Bảo quản máy ảnh cơ trong khí hậu nóng ẩm Việt Nam: Tủ chống ẩm 40–45% RH", "Độ ẩm trên 65% tại Sài Gòn và Hà Nội khiến nấm mốc phát triển nhanh chỉ trong vài tuần. Duy trì tủ chống ẩm 40–45% RH (không hạ quá 30% làm khô dầu cơ khí)."),
    ("CAMERA_REPAIR", "Khi nào cần đem máy đi CLA (Clean, Lubricate, Adjust) toàn phần?", "Nếu máy vừa mua lại từ kho lâu năm chưa dùng, tốc độ chậm sai lệch hoặc cơ lên phim nặng tay, một gói CLA tại thợ uy tín giúp máy hoạt động ổn định thêm 10–15 năm."),
    ("CAMERA_REPAIR", "Chế nguồn thay thế pin thủy ngân PX625 1.35V bằng pin kẽm-khí 675 hoặc diode", "Các máy cổ như Olympus OM-1, Pentax Spotmatic, Canonet QL17 thiết kế cho pin 1.35V; lắp pin kiềm 1.5V sẽ làm đo sáng sai lệch 1–2 stop."),

    ("BEGINNER_GUIDE", "Hướng dẫn chọn máy ảnh film đầu tiên: SLR cơ hoàn toàn vs Bán tự động vs Point & Shoot", "Nếu muốn học nắm vững khẩu độ–tốc độ, hãy chọn Pentax K1000, Nikon FM2n hoặc Canon AE-1. Nếu ưu tiên gọn nhẹ du lịch bấm là có ảnh, Olympus XA hoặc Point & Shoot là lựa chọn hợp lý."),
    ("BEGINNER_GUIDE", "Quy tắc Sunny 16: Đo sáng chính xác không cần máy ảnh có pin", "Ở khẩu f/16 dưới trời nắng gắt, tốc độ màn trập bằng 1/ISO (ví dụ ISO 400 -> 1/500s). Giảm dần xuống f/11 khi nắng nhẹ, f/8 khi râm mát và f/5.6 khi trời nhiều mây."),
    ("BEGINNER_GUIDE", "Cách đọc vỏ hộp film (DX Code), hạn sử dụng (Expiry Date) và chọn ISO phù hợp", "ISO 100–200 hợp trời nắng ban ngày, ISO 400 đa dụng cho cả trong nhà và ngoài trời, ISO 800–3200 dành riêng cho ban đêm hoặc sân khấu."),
    ("BEGINNER_GUIDE", "Cách lắp cuộn phim 35mm đúng kỹ thuật để tránh tuột phim (chụp 36 tấm không có ảnh)", "Sau khi gài đầu phim vào trục cuốn và đóng nắp lưng, khi lên cần gạt phim phải quan sát núm tua phim bên trái xoay ngược chiều kim đồng hồ."),
    ("BEGINNER_GUIDE", "Tại sao cuộn phim bị trắng (Blank Roll) sau khi tráng và cách phòng tránh?", "Nguyên nhân phổ biến nhất là tuột đầu phim khỏi trục cuốn, quên tháo nắp ống kính trên máy rangefinder, hoặc màn trập bị kẹt không mở."),
    ("BEGINNER_GUIDE", "Phân biệt các khổ phim thông dụng: 35mm (135), Half-frame, 120 Medium Format và 4x5", "Cuộn 135 cho 36 kiểu (24x36mm), Half-frame cho 72 kiểu dọc tiết kiệm gấp đôi, còn khổ 120 cho khung 6x4.5, 6x6 hoặc 6x7cm với độ chi tiết vượt trội."),
    ("BEGINNER_GUIDE", "Kinh nghiệm gửi phim đi tráng tại Lab: Ghi chú Push/Pull, chọn máy scan và giữ lại âm bản", "Luôn ghi rõ ngoài vỏ cuộn nếu bạn đã chụp lệch ISO để lab điều chỉnh thời gian tráng, và đừng quên lấy lại phim gốc (negative) để lưu trữ lâu dài."),
    ("BEGINNER_GUIDE", "Bí quyết bảo quản phim khi đi du lịch qua máy soi X-ray / CT tại sân bay", "Máy soi hành lý ký gửi và máy CT đời mới tại cổng an ninh có thể làm sọc mù (fog) phim ISO từ 400 trở lên. Luôn để phim trong túi trong suốt xách tay và xin kiểm tra thủ công (hand-check)."),
    ("BEGINNER_GUIDE", "Tìm hiểu định dạng file JPEG vs TIFF 16-bit khi nhận ảnh scan từ Lab", "JPEG nhẹ và tiện đăng mạng xã hội ngay; file TIFF 16-bit giữ nguyên thông tin màu để bạn kéo sáng tối hoặc chỉnh cân bằng trắng sâu hơn trong Lightroom."),
    ("BEGINNER_GUIDE", "Tại sao chụp phim nên 'đo sáng vào vùng tối' (Meter for the Shadows)?", "Khác với cảm biến số dễ cháy vùng sáng, phim âm bản chịu quá sáng cực tốt nhưng mất chi tiết rất nhanh ở vùng tối thiếu sáng. Khi phân vân, hãy bù thêm +0.5 đến +1 stop."),
    ("BEGINNER_GUIDE", "Chụp phim hết hạn (Outdate): Quy tắc giảm 1 stop mỗi 10 năm tuổi", "Nhũ tương phim giảm độ nhạy theo thời gian và tăng độ nhiễu nền. Một cuộn Kodak Gold ISO 200 hết hạn 10 năm nên set máy ở ISO 100 để ảnh đủ sáng và giữ màu tốt."),
    ("BEGINNER_GUIDE", "Chụp chồng phim (Double Exposure) trên máy cơ: Lưu ý canh khung và giảm sáng", "Khi chụp 2 lớp lên cùng 1 khung hình, giảm phơi sáng mỗi lần chụp khoảng -1 stop (hoặc đặt chủ thể tối màu trước, họa tiết sáng sau) để tránh cháy trắng tổng thể."),
]

DISCUSSION_TEMPLATES: list[tuple[str, str, str, str]] = [
    # (post_type, title, body, accepted_answer)
    ("QUESTION_QA", "Nikon FM2n đo sáng chập chờn khi trời ẩm, xử lý thế nào ạ?", "Mình mới lấy lại một chiếc Nikon FM2n ngoại hình đẹp, nhưng hôm nay trời mưa ẩm thấy đèn LED trong kính ngắm lúc sáng lúc tắt. Có phải bị pin yếu hay tiếp xúc pin bị oxy hóa không?", "Bạn mở nắp ngăn pin phía đáy máy, dùng tăm bông thấm cồn IPA lau sạch mặt tiếp xúc đồng và lắp thử cặp pin SR44 mới. Nếu vẫn chập chờn có thể vòng điện trở FRE dưới vòng ISO bị bẩn, nên mang ra thợ vệ sinh nhẹ."),
    ("QUESTION_QA", "Chụp Kodak Vision3 500T ban ngày không gắn filter 85B có bị ám xanh nặng không?", "Mình lỡ lắp cuộn 500T vào máy đi Đà Lạt ban ngày mà không có kính lọc cam 85B. Nhờ anh em tư vấn có cần set lại ISO hay báo lab chỉnh màu khi scan không?", "Không cần lo lắng đâu bạn! 500T cân bằng tungsten 3200K nên chụp nắng sẽ hơi ngả xanh dương nhẹ, nhưng lúc scan trên Noritsu/Frontier kỹ thuật viên hoặc bạn kéo Temperature sang vàng ấm là cân bằng lại hoàn toàn. Cứ chụp đúng ISO 500 hoặc 400 là đẹp."),
    ("QUESTION_QA", "Gửi phim chụp ở Sài Gòn đi tráng ở Lab Huế hoặc Đà Lạt mất bao lâu?", "Cuối tuần mình đi công tác, muốn hỏi anh em thường mất bao lâu từ lúc gửi chuyển phát nhanh đến khi nhận được link tải ảnh scan?", "Thông thường gửi chuyển phát nhanh mất 1-2 ngày tới lab, lab xử lý và trả file sau 24 giờ kể từ lúc nhận phim. Tổng khoảng 3-4 ngày bạn đã có ảnh trong Kho ảnh số."),
    ("QUESTION_QA", "Nên chọn máy scan Noritsu HS-1800 hay Fujifilm Frontier SP-3000 cho cuộn Portra 400?", "Mình chụp một cuộn Portra 400 chân dung ngoại cảnh, thấy nhiều lab cho chọn giữa 2 dòng máy scan này mà phân vân quá.", "Nếu bạn thích màu da tự nhiên, trung thực, chi tiết vùng sáng tối giữ tốt để tự chỉnh thêm thì chọn Noritsu HS-1800. Nếu thích tông xanh lá dịu, hơi rực tương phản vintage kiểu Nhật ăn ngay không cần chỉnh nhiều thì chọn Frontier SP-3000."),
    ("QUESTION_QA", "Cuộn đầu tiên chụp Pentax K1000 bị kẹt cần lên phim ở tấm 34, có nên cố kéo tiếp không?", "Mình chụp đến kiểu 34 thấy cần lên phim cứng lại không gạt thêm được nữa. Mình sợ kéo mạnh sẽ đứt phim.", "Tuyệt đối KHÔNG kéo mạnh nhé! Cuộn 36 kiểu đôi lúc chỉ chụp được 34-35 kiểu tùy đoạn bạn kéo lúc lắp phim. Hãy nhấn nút nhả trục (nút nhỏ dưới đáy máy) và tua phim ngược lại vào vỏ ngay."),
    ("QUESTION_QA", "Tư vấn giúp mình ống kính 35mm giá dưới 4 triệu cho Canon AE-1 Program?", "Mình đang dùng lens kit 50mm f/1.8 thấy hơi hẹp khi đi cà phê và chụp đường phố, muốn tìm thêm góc rộng 35mm ngàm FD.", "Trong tầm dưới 4 triệu bạn tìm Canon FD 35mm f/2.8 hoặc FD 35mm f/3.5 S.C. rất nhỏ gọn, sắc nét và giá chỉ khoảng 1.8 - 3.2 triệu. Nếu tăng ngân sách lên tầm 6-8 triệu có thể săn bản FD 35mm f/2."),
    ("QUESTION_QA", "Phim đen trắng Ilford HP5 Plus tự tráng bằng D-76 pha 1+1 cần lắc tank bao lâu?", "Lần đầu mình tự tráng tại nhà với tank Paterson 2 reel và thuốc Kodak D-76 1+1 ở 20°C.", "Theo bảng Massive Dev Chart, HP5 Plus ở ISO 400 với D-76 (1+1) ở 20°C là 11 phút. Lắc nhẹ đảo tank liên tục 30 giây đầu, sau đó mỗi phút đảo 4 vòng trong 10 giây."),
    ("QUESTION_QA", "Làm sao phân biệt lens bị mù haze với nấm mốc rễ tre khi đi xem máy cũ?", "Cuối tuần mình đi xem một chiếc Olympus OM-1 kèm Zuiko 50mm f/1.4 trên chợ AnalogHub.", "Bạn dùng đèn flash điện thoại soi chếch qua đít lens: nấm mốc sẽ thấy rõ các sợi tơ tỏa nhánh như mạng nhện hoặc đốm bông trắng; còn haze là lớp sương mờ đều như hơi nước đọng bên trong."),
    ("QUESTION_QA", "Chụp phim Slide Ektachrome E100 bằng máy cơ đo sáng kim có khó lắm không?", "Nghe nói slide cực kỳ kén sáng, lệch nửa stop là cháy hoặc tối thui.", "Đúng là E100 có dải động hẹp hơn phim âm bản, nhưng nếu bạn đo sáng bằng điểm/trung bình vào vùng trung tính (tránh đo vào bầu trời hay áo đen) và chụp ở ánh sáng thuận/dịu thì hoàn toàn đẹp mỹ mãn."),
    ("QUESTION_QA", "Máy ảnh Leica M6 của mình khi chụp ở tốc 1/1000s bị một dải đen ở mép ảnh?", "Gần đây mấy tấm chụp ngoài nắng gắt tốc 1/1000s bị đen mất 1/4 cạnh bên khung hình, còn chụp tốc 1/250s trở xuống lại bình thường.", "Đây là hiện tượng Shutter Capping (màn trập đóng mở không đồng tốc ở tốc độ cao) do lò xo hoặc dầu mỡ rèm màn trập bị khô không đều. Bạn chỉ cần mang máy đi căn chỉnh bảo dưỡng (CLA) là hết."),
    ("DISCUSSION", "Góc chia sẻ kinh nghiệm chụp phim trời mưa và sương mù tại Đà Lạt", "Lên Đà Lạt mùa mưa sương ẩm cao dễ làm đọng hơi nước trên thấu kính và chậm màn trập. Anh em nhớ mang theo túi chống ẩm mini và khăn lau kính microfiber, ưu tiên phim ISO 400 hoặc 800 như Portra 800 / Superia 400 để giữ tốc độ an toàn khi cầm tay.", "Kinh nghiệm rất chuẩn, mình bổ sung thêm là buổi sáng sớm nếu để máy trong phòng ấm mang ra ngoài trời lạnh nên cho vào túi zip trước 10 phút để tránh sốc nhiệt gây đọng sương bên trong kính."),
    ("DISCUSSION", "Thảo luận: Xu hướng chơi máy ảnh Half-frame tiết kiệm phim trong năm nay", "Với giá phim ngày càng tăng, các máy Half-frame như Olympus Pen EE-3, Pen FT hay Canon Demi cho phép chụp 72 tấm trên 1 cuộn 36 kiểu đang hot trở lại. Anh em thích ghép cặp 2 ảnh (diptych) khi scan không?", "Rất thích! Scan kiểu cặp 2 khung hình cạnh nhau kể chuyện rất hay mà chi phí mỗi tấm giảm một nửa."),
    ("DISCUSSION", "So sánh cảm giác xoay nét giữa ống kính Takumar M42 và Carl Zeiss C/Y", "Đã từng cầm qua hàng chục dòng ống kính MF, nhưng vòng nét bằng kim loại mượt như bơ của Super-Takumar và độ nảy khẩu half-stop của Carl Zeiss T* vẫn là trải nghiệm cơ khí không máy số nào thay thế được.", "Đồng ý 100%, nhất là bản Super-Takumar 50mm f/1.4 8 lá kính hoặc Zeiss Planar 50mm f/1.4 C/Y."),
    ("DISCUSSION", "Tổng hợp các điểm chụp street photography ánh sáng xiên đẹp nhất ở Sài Gòn", "Từ 7h00–8h30 sáng ở khu Chợ Cũ Tôn Thất Đạm, Chung cư Tôn Thất Đạm, và 16h00–17h15 ở cầu Mống / Bến Bạch Đằng luôn có ánh nắng xiên vàng tuyệt đẹp cho Kodak Gold 200.", "Thêm khu hẻm Hào Sĩ Phường (Quận 5) vào tầm 9h sáng nữa bạn nhé, ánh nắng rọi qua khe mái tôn cực kỳ điện ảnh."),
    ("DISCUSSION", "Trải nghiệm lần đầu tự tráng cuộn phim màu C-41 tại nhà với bộ CineStill Cs41", "Ban đầu khá run vì sợ sai nhiệt độ 38°C, nhưng dùng máy giữ nhiệt nước sous-vide nấu ăn để ủ 2 chai hóa chất thì kết quả ra màu đẹp bất ngờ, tiết kiệm được kha khá nếu chụp nhiều.", "Sous-vide đúng là chân ái cho C-41 và ECN-2 tại nhà, giữ nhiệt ổn định ±0.1°C luôn."),
    ("PHOTO_SHOWCASE", "Bộ ảnh sáng sớm Phố Cổ Hà Nội trên cuộn Ilford HP5 Plus 400", "Lần đầu vác Leica M3 cùng Summicron 50mm dạo quanh Hàng Bạc – Ô Quan Chưởng lúc 6h sáng, tráng D-76 1+1 và scan Noritsu giữ nguyên độ hạt cổ điển.", "Tương phản giữa nắng sớm và bóng đổ mái ngói quá đẹp!"),
    ("PHOTO_SHOWCASE", "Chiều vàng Đà Lạt qua lăng kính Rolleiflex 3.5F và Kodak Portra 160", "Khổ vuông 6x6 luôn mang lại cảm giác tĩnh lặng kỳ lạ khi đứng trước hồ Xuân Hương và đồi thông.", "Độ chuyển sắc vùng tối của kính Zeiss Planar trên khổ 120 đúng là không chê vào đâu được."),
    ("PHOTO_SHOWCASE", "Đêm neon Sài Gòn với CineStill 800T & Contax T2", "Dạo quanh Bùi Viện và Nguyễn Huệ sau cơn mưa, quầng sáng đỏ của CineStill 800T phản chiếu xuống mặt đường ướt tạo cảm giác như phim Wong Kar-wai.", "Đo sáng chuẩn quá, bảng hiệu neon không bị cháy gắt mà vùng tối vẫn lên chi tiết."),
    ("PHOTO_SHOWCASE", "Hội An mùa đèn lồng trên cuộn Fujifilm Velvia 50", "Phải dùng chân máy mini để phơi 1/4s cho cuộn slide ISO 50, bù lại sắc vàng đỏ đèn lồng in xuống sông Hoài rực rỡ đến ngỡ ngàng.", "Velvia 50 chụp hoàng hôn sông Hoài đúng là đỉnh cao của phim dương bản!"),
    ("PHOTO_SHOWCASE", "Chợ nổi Cái Răng bình minh trên Kodak Ektar 100", "Chụp từ 5h30 sáng trên ghe máy bằng Nikon FM2n + Nikkor 35mm f/1.4, màu sắc trái cây và sóng nước sông Hậu lên tươi rực đặc trưng Ektar.", "Màu sắc rất sống động, đúng chất miền Tây sông nước."),
    ("QUESTION_QA", "Máy film không có chế độ Bulb có phơi sáng đêm trên 1 giây được không?", "Mình dùng Olympus Trip 35 và Pen EE-3 chỉ có tốc độ 1/40s và 1/200s, muốn hỏi có cách nào chụp đêm ngoài trời không?", "Với tốc cố định 1/40s bạn buộc phải dùng film ISO 800 hoặc 1600 như Portra 800 / CineStill 800T / Delta 3200 và chụp ở nơi có ánh sáng đèn đường mạnh, hoặc gắn flash."),
    ("QUESTION_QA", "Nên chọn dây bấm mềm ren chuẩn nào cho Nikon FM2n và Leica M6?", "Mình muốn mua dây bấm mềm chụp phơi đêm và giữ tốc B mà không bị rung máy.", "Nikon FM2n và Leica M6 đều dùng ren côn chuẩn cơ khí (tapered cable release thread), bạn có thể dùng Nikon AR-3 hoặc bất kỳ dây bấm cơ có khóa vặn nào."),
    ("QUESTION_QA", "Bảo quản cuộn phim đã chụp chưa kịp đi tráng trong tủ lạnh có bị đọng sương không?", "Mình hay chụp xong vài cuộn rồi gom đi tráng một lần, có nên cho vào ngăn mát tủ lạnh không?", "Có thể để ngăn mát 4–10°C trong hộp nhựa kín (canister), khi lấy ra nhớ để ở nhiệt độ phòng 1–2 giờ cho cân bằng nhiệt trước khi mở hộp để tránh đọng hơi ẩm."),
    ("QUESTION_QA", "Tại sao ảnh chụp từ Canonet QL17 GIII bị tối một góc trên cuộn đầu tiên?", "Không phải bị tối góc ống kính đâu, mép ảnh bên phải bị hụt sáng đều ở vài tấm tốc cao.", "Hãy kiểm tra lại gioăng mút chắn sáng nắp lưng và tốc độ lá màn trập Copal. Nếu chỉ bị ở tốc 1/500s có thể lá màn trập hơi dính dầu nhẹ."),
    ("QUESTION_QA", "Có nên dùng máy scan phẳng Epson V600 để scan phim 35mm không?", "Mình định đầu tư máy scan ở nhà thay vì gửi lab, phân vân giữa Epson V600 và Plustek 8200i.", "Epson V600 tiện nếu bạn chụp cả 120 và 35mm nhưng độ nét thực tế ở 35mm chỉ đạt khoảng 1500-1800 dpi. Nếu chỉ chụp 35mm, Plustek 8200i hoặc scan DSLR macro sắc nét hơn rất nhiều."),
    ("QUESTION_QA", "Phim Kodak ColorPlus 200 và Kodak Gold 200 khác nhau điểm nào dễ nhận biết nhất?", "Hai cuộn đều ISO 200 và giá chênh nhau không nhiều, nên chọn cuộn nào cho chuyến đi biển?", "Gold 200 có độ mịn tốt hơn nhẹ, sắc vàng đồng ấm mượt và chịu quá sáng tốt hơn; ColorPlus 200 cho hạt rõ hơn, tương phản hơi gắt và mang sắc vàng vintage đậm hơn."),
    ("QUESTION_QA", "Cách sử dụng bộ lọc màu vàng Y2 và đỏ 25A khi chụp phim đen trắng phong cảnh?", "Mình mới mua bộ filter Hoya 52mm cho ống Nikkor, chưa rõ phải bù trừ phơi sáng bao nhiêu stop.", "Filter vàng Y2 cắt tia xanh làm nổi mây nhẹ (bù +1 stop); filter cam O56 tăng tương phản rõ (bù +1.5 đến +2 stop); filter đỏ 25A biến bầu trời thành đen kịch tính (bù +3 stop)."),
    ("QUESTION_QA", "Khi nào nên tráng Push +1 stop cho cuộn Kodak Portra 400?", "Mình đi chụp buổi tối trong quán cà phê ánh sáng vàng yếu, để ISO 800 trên máy.", "Khi đã set máy ở ISO 800 suốt cả cuộn Portra 400, bạn hãy ghi chú 'Push +1 (shoot @800)' ngoài vỏ hộp để lab tăng thời gian trong bể Developer lên ~30 giây giúp cứu chi tiết vùng tối."),
    ("QUESTION_QA", "Màn trập vải trên Leica M3 bị nhăn nhẹ có ảnh hưởng tới chất lượng ảnh không?", "Mình xem một máy M3 cũ thấy rèm vải có vài nếp gợn nhỏ khi nhìn từ ngoài.", "Nếu chỉ gợn nhẹ nhưng rọi đèn pin trong phòng tối không thấy lỗ sáng lọt qua và tốc 1/1000s không bị đen mép ảnh thì vẫn chụp tốt, nhưng nên lên lịch bảo dưỡng CLA trong tương lai."),
    ("QUESTION_QA", "Ống kính Helios 44-2 58mm f/2 dùng ngàm gì và gắn được lên máy film nào?", "Mình thấy nhiều bạn chụp bokeh xoáy bằng Helios rất đẹp nhưng không biết lắp vào máy Nikon hay Pentax được không.", "Helios 44-2 bản phổ thông dùng ngàm xoáy M42, lắp trực tiếp lên Pentax Spotmatic, Zenit, Praktica. Nếu dùng trên Canon FD có ngàm chuyển không kính, còn trên Nikon F sẽ bị cận thị mất nét vô cực."),
    ("QUESTION_QA", "Đo sáng trên máy cơ hết pin thì dùng app đo sáng trên điện thoại có chuẩn không?", "Máy Yashica của mình chết đo sáng, dùng app LightMate hoặc Lux trên điện thoại có tin cậy được không?", "Hoàn toàn dùng tốt! Hầu hết app đo sáng hiện đại trên smartphone đo phản xạ khá chính xác cho phim âm bản (dải rộng), chỉ cần chọn góc đo tương đương tiêu cự ống kính bạn đang gắn."),
    ("QUESTION_QA", "Làm sao nhận biết phim điện ảnh Kodak Vision3 đã bị hết hạn lâu chưa bảo quản?", "Mình thấy có shop bán cuộn 250D giá rất rẻ nhưng không ghi ngày chiết.", "Phim cine Vision3 không bảo quản lạnh sau 1-2 năm thường tăng base fog và bị rít hoặc bong lớp remjet yếu hơn. Nên ưu tiên mua tại các lab uy tín có tủ bảo quản lạnh ghi rõ ngày chiết."),
    ("QUESTION_QA", "Lần đầu tự pha thuốc hiện Kodak D-76 dạng bột 3.8 lít: bảo quản sao cho lâu hỏng?", "Mình chụp khoảng 2 cuộn/tháng, pha hết 1 gói 3.8L sợ dùng không kịp bị oxy hóa.", "Hãy chia nhỏ nước thuốc stock ra nhiều chai thủy tinh sẫm màu hoặc chai nhựa bóp hết không khí (500ml/chai) đậy kín nắp để nơi mát; thuốc giữ được 4–6 tháng ngon lành."),
    ("QUESTION_QA", "Ảnh scan trả về bị viền xanh dọc mép khung hình có phải do máy scan không?", "Mình vừa nhận link ảnh từ một tiệm nhỏ, thấy vài tấm bị sọc xanh mảnh chạy dọc suốt cả cuộn.", "Sọc mảnh chạy thẳng dọc suốt chiều dài cuộn phim thường do bụi bám trên khe đọc cảm biến (CCD calibration dust) của máy scan hoặc vệt xước nhẹ trên đế phim khi tráng."),
    ("QUESTION_QA", "Chụp chân dung ngược sáng bằng máy SLR cơ nên đo sáng ở đâu?", "Nếu hướng máy thẳng về phía mặt trời thì kim đo sáng báo dư sáng mạnh làm mặt mẫu bị tối đen.", "Hãy bước lại gần mặt mẫu (hoặc đo vào lòng bàn tay cùng hướng ánh sáng với mặt mẫu), khóa giá trị khẩu-tốc đó lại rồi lùi ra lấy bố cục và bấm máy."),
    ("QUESTION_QA", "Giữa Contax T2 và Nikon 35Ti, máy nào bền mạch điện hơn ở thời điểm hiện tại?", "Cả hai đều là máy compact cao cấp từ thập niên 90 và giá ngang tầm 20 triệu.", "Cả hai đều có linh kiện điện tử tuổi đời ~30 năm. Nikon 35Ti có hệ thống cơ đồng hồ kim và lens 35mm rất sắc nét, còn Contax T2 nổi trội ở màu Zeiss T* 38mm và độ sáng viewfinder."),
    ("QUESTION_QA", "Tại sao không nên để cuộn phim qua máy quét hành lý CT tại sân bay?", "Sắp tới mình bay từ Tân Sơn Nhất ra Hà Nội mang theo 8 cuộn Portra và CineStill 800T.", "Máy quét CT 3D thế hệ mới phát liều tia X mạnh hơn nhiều lần máy soi cũ, có thể làm sọc sóng hoặc đục nền ngay cả với phim ISO 100-400. Hãy để phim vào túi zip trong suốt và xin hand-check."),
    ("QUESTION_QA", "Nên cắt âm bản thành từng dải 4 tấm hay 6 tấm để bỏ vào bọc bảo quản PrintFile?", "Mình chuẩn bị đặt dịch vụ chỉ tráng cắt sleeve tại lab.", "Với phim 35mm, chuẩn bọc Archival PrintFile phổ biến nhất chứa 7 dải x 5 hoặc 6 khung hình (dải 6 frame rất phẳng và dễ scan bằng holder). Với phim 120 khổ 6x6 thường cắt dải 3 hoặc 4 tấm."),
    ("QUESTION_QA", "Phơi sáng dài ban đêm trên máy film (Reciprocity Failure) tính bù giờ thế nào?", "Mình dùng Ilford HP5 Plus phơi cầu Sài Gòn ban đêm, máy đo báo 8 giây ở f/11.", "Hầu hết phim bị giảm độ nhạy khi phơi trên 1 giây (hiệu ứng Schwarzschild). Với HP5 Plus, 8 giây theo máy đo cần bù lên khoảng 18–20 giây; riêng Fujifilm Acros 100 II hầu như không cần bù dưới 2 phút!"),
    ("DISCUSSION", "Kinh nghiệm săn máy ảnh film cũ không bị hớ trên chợ C2C", "Khi mua máy film online qua hệ thống ký quỹ Escrow, hãy yêu cầu người bán quay video test đủ tốc độ chậm 1s–1/8s, chụp cận cảnh buồng phim xem mút chắn sáng và rọi đèn pin qua thấu kính trước khi chốt giao dịch.", "Rất hữu ích! Thêm một bước nữa là kiểm tra số serial và đối chiếu ảnh thực tế dưới ánh sáng ban ngày."),
    ("DISCUSSION", "So sánh chi phí tự tráng đen trắng tại nhà vs gửi Lab chuyên nghiệp", "Một bộ tank Paterson + nhiệt kế + 1 gói D-76 + Fixer chi phí ban đầu khoảng 1.8 triệu, tính ra mỗi cuộn tự tráng chỉ tốn ~15.000₫ hóa chất nếu bạn chụp đều 3–4 cuộn/tháng.", "Nếu tự tráng rồi kết hợp scan tại lab hoặc DSLR macro thì vừa chủ động độ tương phản vừa tiết kiệm dài lâu."),
    ("DISCUSSION", "Chia sẻ preset và cách cân màu nhẹ file TIFF 16-bit sau khi nhận từ Lab", "Với file TIFF quét phẳng từ Noritsu HS-1800, chỉ cần kéo nhẹ Curves hình chữ S, cân lại Tint vùng tối và giữ nguyên độ hạt tự nhiên là ảnh đã rất có chiều sâu.", "Đừng kéo Clarity hay Sharpening quá tay trên ảnh film vì dễ làm hạt bạc bị vỡ giả tạo."),
    ("DISCUSSION", "Tủ chống ẩm điện tử vs Hộp kín kèm hạt hút ẩm Silica Gel cho người mới", "Nếu bạn chỉ có 1 body và 2 lens, hộp nhựa SuperLock kèm ẩm kế và túi silica gel có thể tái sinh dùng tạm rất ổn; nhưng từ 3 máy trở lên nên đầu tư tủ chống ẩm điện tử 30–40L giữ ổn định 42% RH.", "Chính xác, hạt silica gel nếu quên sấy lại khi đổi màu sẽ không còn tác dụng hút ẩm."),
    ("DISCUSSION", "Trải nghiệm cầm Medium Format 6x7 (Mamiya RB67 / Pentax 67) đi du lịch", "Dù nặng gần 2.5kg nhưng cảm giác ngắm qua Waist-Level Finder khổ lớn và nhận về 10 khung hình 6x7 sắc nét đến từng sợi tóc thực sự gây nghiện.", "Nên chuẩn bị dây đeo bản rộng có đệm vai để đi bộ cả ngày không bị mỏi cổ."),
    ("DISCUSSION", "Những địa điểm chụp ảnh phim miễn phí ánh sáng đẹp tại Hà Nội cuối tuần", "Ngoài khu Phố Cổ và Cầu Long Biên, khu tập thể cũ Kim Liên, Nghĩa Tân hay ga Long Biên vào sáng Chủ Nhật có nhịp sống chậm rãi rất hợp với Kodak Gold và Tri-X.", "Đừng quên ngõ nhỏ quanh phố Tạ Hiện – Lương Ngọc Quyến tầm 7 giờ sáng trước giờ hàng quán mở."),
    ("DISCUSSION", "Bàn luận về phim tái chế/chiết vỏ (Vision3, Double-X) cho cộng đồng sinh viên", "Phim điện ảnh chiết vỏ có ưu điểm giá rẻ bằng 1/2 phim thương mại nhưng cần lưu ý chọn vỏ có mã DX hoặc tự nhớ set đúng ISO trên thân máy.", "Đúng vậy, nhiều vỏ chiết dùng lại vỏ cũ ghi ISO 200 trong khi ruột là 500T nên máy P&S tự đọc DX dễ đo sai."),
    ("DISCUSSION", "Cách lập nhật ký chụp phim (Film Log) để rút kinh nghiệm nhanh hơn", "Ghi nhanh tiêu cự, khẩu độ, tốc độ và điều kiện sáng của các tấm quan trọng giúp bạn sau khi nhận file scan biết ngay tấm nào thiếu sáng hay rung tay để cải thiện cuộn sau.", "Có thể ghi chú ngắn gọn vào điện thoại theo số thứ tự khung hình 01–36."),
    ("DISCUSSION", "Vai trò của Contact Sheet trong việc chọn lọc ảnh triển lãm", "Xem toàn bộ 36 khung hình trên một tờ Contact Sheet giúp nhận ra mạch kể chuyện và nhịp điệu bộ ảnh mà việc lướt từng file rời trên điện thoại dễ bỏ sót.", "Đặt kèm Contact Sheet ngay trên Kho ảnh số AnalogHub tiện lắm, in ra treo tường cũng rất đẹp."),
    ("DISCUSSION", "Lựa chọn lens 50mm hay 35mm làm ống kính duy nhất cho chuyến đi 5 ngày?", "50mm gọn nhẹ, ít méo hình và tách chủ thể chân dung tốt; 35mm linh hoạt hơn trong quán cà phê chật và ghi lại bối cảnh đường phố rộng rãi.", "Nếu chỉ mang 1 lens đi du lịch thành phố, 35mm f/2 hoặc f/2.8 thường cho tỷ lệ ảnh dùng được cao hơn."),
    ("PHOTO_SHOWCASE", "Chiều muộn bên cầu Long Biên trên cuộn Kodak Vision3 250D", "Tia nắng cuối ngày xuyên qua nhịp cầu thép trăm tuổi với tông điện ảnh ấm dịu từ máy scan Noritsu HS-1800.", "Ánh sáng xuyên khe sắt đẹp xuất sắc, dải highlight giữ rất êm."),
    ("PHOTO_SHOWCASE", "Sắc xanh yên bình của Huế mùa mưa trên Fujicolor C200", "Dạo quanh Đại Nội và chùa Thiên Mụ với Olympus OM-1 và Zuiko 50mm f/1.4, màu xanh rêu và mái ngói lên rất dịu mắt.", "Tông màu hoài niệm đặc trưng của Fuji C200 hợp cảnh Huế vô cùng."),
    ("PHOTO_SHOWCASE", "Nắng sớm trên bãi biển Mỹ Khê Đà Nẵng cùng Kodak Gold 200", "Những chiếc thuyền thúng ra khơi lúc 5h45 sáng, màu vàng nắng và xanh biển hòa quyện tự nhiên.", "Bố cục tối giản mà rất có sức sống!"),
    ("PHOTO_SHOWCASE", "Ký ức ga Đà Lạt qua ống kính Hasselblad 500C/M & Ilford FP4 Plus", "Tòa nhà ga cổ kính dưới ánh nắng nhẹ buổi trưa trên phim đen trắng ISO 125 hạt siêu mịn.", "Chi tiết gạch ngói và độ chuyển vùng xám của khổ 120 quá đã mắt."),
    ("PHOTO_SHOWCASE", "Nhịp sống bến Bình Đông & Chợ Lớn trên Kodak UltraMax 400", "Ghi lại sắc đỏ đèn lồng và những ghe hoa sớm mai tại Quận 8 bằng Canon AE-1 Program.", "Màu đỏ vàng của UltraMax lên rất rực và nịnh mắt."),
    ("PHOTO_SHOWCASE", "Hồ Tây chiều lộng gió qua kính Zeiss Planar 50mm f/1.4", "Độ nổi khối và chuyển sắc dịu ở vùng trời hoàng hôn khiến khung cảnh trở nên tĩnh lặng lạ thường.", "Bokeh của Zeiss C/Y luôn có chiều sâu rất riêng."),
    ("PHOTO_SHOWCASE", "Chân dung đường phố Sài Gòn bằng Helios 44-2 trên Pentax Spotmatic", "Hiệu ứng bokeh xoáy nhẹ phía sau tán cây công viên 30/4 mang lại nét cổ điển thú vị.", "Đo sáng và lấy nét tay ở f/2 rất chuẩn xác!"),
    ("PHOTO_SHOWCASE", "Sa Pa mùa nước đổ trên cuộn slide Kodak Ektachrome E100", "Những thửa ruộng bậc thang phản chiếu mây trời Tây Bắc trong veo không một chút bệt màu.", "Ngắm ảnh slide E-6 trên bàn đèn chắc chắn còn rực rỡ hơn gấp bội."),
    ("PHOTO_SHOWCASE", "Hải Phòng phố cũ và Nhà hát Lớn trên Fujifilm Pro 400H (120)", "Góc kiến trúc Pháp cổ dịu dàng dưới bầu trời nhiều mây với tông pastel xanh ngọc trứ danh.", "Sắc pastel của Pro 400H không lẫn vào đâu được."),
    ("PHOTO_SHOWCASE", "Đêm mưa phố đi bộ Nguyễn Huệ qua Contax G2 & Kodak Vision3 500T", "Ánh đèn bảng hiệu phản chiếu trên mặt đường ướt được giữ nguyên chi tiết mà không bị cháy halo quá gắt.", "500T tráng ECN-2 kiểm soát vùng sáng mạnh sạch hơn hẳn."),
    ("QUESTION_QA", "Phim đen trắng bị ngả tím nhẹ sau khi tráng xong là do lỗi gì?", "Mình tự tráng Ilford HP5 xong thấy đế phim hơi ánh tím hồng chứ không trong xám hoàn toàn.", "Đó là lớp thuốc nhuộm chống lóa (anti-halation dye) chưa tan hết hoàn toàn. Bạn chỉ cần ngâm Fixer thêm 1–2 phút và rửa nước (wash) kỹ hơn theo phương pháp Ilford Wash."),
    ("QUESTION_QA", "Dùng nước máy trực tiếp pha thuốc C-41 hay phải mua nước cất/nước tinh khiết?", "Nước máy ở khu vực nhà mình hơi cứng và có mùi clo nhẹ.", "Với thuốc tráng hiện đại, nước lọc RO/tinh khiết đóng bình sạch là đủ dùng và tránh cặn canxi bám lên bề mặt film lúc phơi khô (water spots)."),
    ("QUESTION_QA", "Vì sao cuộn phim lắp vào máy Point & Shoot không tự động tua phim khi chụp hết?", "Mình dùng Olympus Mju II chụp tới tấm 36 rồi bấm thêm nhưng máy không tua ngược lại.", "Kiểm tra ngay xem pin CR123A còn đủ áp không (pin yếu máy vẫn chụp được nhưng không đủ tải mô-tơ tua), hoặc dùng đầu tăm nhấn nhẹ nút tua cưỡng bức (rewind button) dưới đáy máy."),
    ("QUESTION_QA", "Gắn kính lọc ND để chụp khẩu f/1.4 giữa trời nắng trên máy cơ tốc tối đa 1/1000s?", "Máy Pentax K1000 tốc cao nhất 1/1000s mà mình muốn xóa phông f/1.4 với film ISO 400 vào buổi trưa.", "Bắt buộc phải dùng filter ND8 (giảm 3 stop) hoặc đổi sang phim ISO 50–100; theo Sunny 16 thì ở f/1.4 với ISO 400 giữa trưa cần tốc tới 1/32000s mới đúng sáng!"),
    ("QUESTION_QA", "Giá bảo dưỡng CLA một máy SLR cơ phổ thông ở Việt Nam hiện nay khoảng bao nhiêu?", "Mình có chiếc Nikon FM cần thay mút chắn sáng, cân lại tốc chậm và vệ sinh viewfinder.", "Tùy thợ và tình trạng máy, gói bảo dưỡng toàn phần (thay mút, cân tốc màn trập, vệ sinh lăng kính, tra dầu) thường dao động khoảng 450.000 – 850.000 VNĐ."),
    ("QUESTION_QA", "Scan file RAW DNG từ máy DSLR có cần chụp qua kính giữ phim Anti-Newton không?", "Mình tự chế bàn đèn chụp âm bản tại nhà bằng ống kính macro 55mm.", "Nếu film bị cong vênh (đặc biệt film 120), holder có kính Anti-Newton (ANR glass) giúp ép phẳng hoàn toàn mà không tạo vòng nhiễu sắc Newton Rings."),
    ("DISCUSSION", "Tổng kết 1 năm chuyển từ chụp số sang máy ảnh film: Chụp ít đi nhưng nhớ lâu hơn", "Thay vì bấm 500 tấm một buổi rồi bỏ xó trong ổ cứng, 36 tấm một cuộn giúp mình quan sát ánh sáng kỹ hơn và trân trọng từng khoảnh khắc.", "Cảm giác hồi hộp chờ lab trả file scan và mở xem từng khung hình thực sự rất đáng giá."),
    ("DISCUSSION", "Chia sẻ mẹo giữ ấm máy ảnh cơ và pin khi đi săn mây vùng núi lạnh", "Nhiệt độ dưới 10°C làm pin cúc áo sụt áp nhanh và mỡ cơ khí đặc lại ở tốc chậm 1s. Luôn bỏ máy trong áo khoác giữa các lần chụp và mang pin dự phòng trong túi quần.", "Kinh nghiệm quá chuẩn cho anh em đi Sa Pa, Mù Cang Chải mùa đông!"),
    ("DISCUSSION", "Tầm quan trọng của việc đọc sách hướng dẫn gốc (Manual) trước khi dùng máy mới", "Nhiều lỗi kẹt cò hay hỏng cần hẹn giờ trên máy cổ xảy ra chỉ vì người dùng xoay sai thứ tự lên phim hoặc bấm nhầm chốt khóa.", "Hầu hết manual máy cổ đều có sẵn bản PDF chi tiết giúp nắm rõ từng nút gạt."),
    ("PHOTO_SHOWCASE", "Một buổi sáng bình yên ở Hội An với Kodak Portra 160 (120)", "Tường vàng rêu phong dưới ánh nắng sớm 7 giờ sáng qua ống kính Rolleiflex 3.5F Planar.", "Màu vàng tường Hội An trên Portra 160 khổ 120 lên mềm mại và sang trọng tuyệt đối."),
]

LAB_REVIEW_COMMENTS = [
    "Lab tráng rất sạch, không một hạt bụi hay vết xước. File scan Noritsu trả về màu da tự nhiên, giữ chi tiết vùng tối rất tốt.",
    "Thời gian trả ảnh nhanh hơn cam kết, gửi buổi sáng thì chiều tối đã có link tải trên Kho ảnh số. Rất hài lòng!",
    "Xử lý lớp remjet phim ECN-2 cực sạch, không bị loang vệt than. Nhân viên tư vấn push/pull rất có tâm.",
    "Màu scan Frontier SP-3000 rất hợp gu hoài cổ, giữ được sắc xanh dịu nhẹ đặc trưng mà không bị bệt màu.",
    "Đóng gói âm bản trả về cực kỳ cẩn thận trong sleeve chống trầy, giao nhận hai chiều qua đối tác ship rất tiện.",
    "Giá cả minh bạch rõ ràng, cuộn film bị tuột màn trập được lab báo lại ngay và hoàn 100% tiền công scan rất uy tín.",
    "Lần đầu gửi tráng phim Slide E-6 mà ảnh lên bàn đèn trong veo, màu chuẩn không bị ám lệch chút nào.",
    "Chất lượng scan TIFF 16-bit độ phân giải cao tuyệt vời, về kéo sáng tối thoải mái mà không bị vỡ hạt.",
]

SELLER_REVIEW_COMMENTS = [
    "Máy đẹp như mô tả, tốc độ chậm 1s-1/4s chạy êm chính xác, test xong 1 cuộn film ảnh ra đều tăm tắp.",
    "Người bán đóng gói cực kỳ kỹ với nhiều lớp xốp chống sốc, kính ống kính trong veo không bụi mốc.",
    "Giao dịch qua ký quỹ Escrow rất yên tâm, hàng giao tới nơi kiểm tra đúng tình trạng mới xác nhận thanh toán.",
    "Anh chủ nhiệt tình hướng dẫn cách lắp film và đo sáng cho người mới, tặng kèm thêm pin và dây đeo zin.",
    "Đã nhận máy đúng hẹn, đo sáng chuẩn khớp với máy đo sáng cầm tay Sekonic, rất đáng tin cậy.",
]

AI_QA_PAIRS = [
    ("Nhiệt độ chuẩn để tráng phim màu C-41 là bao nhiêu?", "Nhiệt độ tiêu chuẩn của quy trình C-41 là 37.8°C (100°F), thường được giữ ổn định quanh mức 38°C ± 0.3°C với thời gian bể hiện màu (Color Developer) là 3 phút 15 giây."),
    ("Phim điện ảnh Kodak Vision3 khác gì với CineStill 800T?", "Kodak Vision3 (250D/500T) vẫn còn lớp chống lóa carbon đen (remjet) ở mặt sau nên phải tráng quy trình ECN-2 ở 41.1°C; còn CineStill đã tẩy sẵn lớp remjet để tráng bằng C-41 thông thường và tạo quầng halation đỏ quanh nguồn sáng mạnh."),
    ("Nên set ISO và thời gian tráng D-76 cho Ilford HP5 Plus 400 thế nào?", "Ở ISO 400 tiêu chuẩn tại 20°C, thời gian tráng Ilford HP5 Plus trong Kodak D-76 là 7 phút 30 giây (Stock) hoặc 11 phút (pha loãng 1+1)."),
    ("Tại sao cuộn phim vừa chụp xong đem tráng lại bị trắng trơn (blank roll)?", "Các nguyên nhân phổ biến nhất gồm: đầu phim bị tuột khỏi trục cuốn nên phim không chạy (núm tua phim không xoay khi lên cò), quên tháo nắp ống kính trên máy rangefinder, hoặc màn trập bị kẹt đóng."),
    ("Nên chọn Noritsu HS-1800 hay Fujifilm Frontier SP-3000 khi đặt tráng?", "Noritsu HS-1800 nổi bật với độ nét cao, dải động rộng và cân bằng màu trung tính dễ hậu kỳ; còn Frontier SP-3000 cho độ tương phản dịu mắt và sắc xanh hoài cổ đặc trưng."),
    ("Bảo quản phim chưa chụp và phim đã chụp khi qua máy soi sân bay thế nào?", "Phim có ISO từ 400 trở lên (hoặc phim điện ảnh) rất dễ bị sọc mờ khi qua máy soi hành lý ký gửi hoặc máy quét CT đời mới. Hãy mang phim theo hành lý xách tay trong túi trong suốt và đề nghị nhân viên an ninh kiểm tra thủ công (hand-check)."),
    ("Lá khẩu ống kính cũ bị dính dầu có ảnh hưởng gì không?", "Dầu bám trên lá khẩu làm lá khẩu đóng chậm hơn tốc độ màn trập, khiến ảnh bị cháy sáng (dư sáng) khi chụp ở khẩu độ khép như f/8 hoặc f/11. Cần tháo vệ sinh sạch dầu trước khi chụp nghiêm túc."),
    ("Quy tắc Sunny 16 dùng thế nào khi máy ảnh bị hỏng đo sáng?", "Đặt tốc độ màn trập gần nhất với 1/ISO (vd ISO 400 chọn 1/500s), rồi chỉnh khẩu độ theo điều kiện trời: f/16 khi nắng gắt có bóng đổ sắc, f/11 khi nắng nhẹ, f/8 khi râm mây, và f/5.6 khi trời u ám."),
]


def collect_community_photos(target: int = 56) -> list[dict[str, Any]]:
    candidates: list[dict[str, Any]] = []
    seen_u: set[str] = set()
    for src, q, limit in COMMUNITY_PHOTO_QUERIES:
        items = (
            common.wikimedia_search_images(q, limit=limit, iiurlwidth=1280)
            if src == "wikimedia"
            else common.openverse_search_images(q, page_size=20, page=1)
        )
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
        tmp = common.ASSETS_DIR / "community" / f"_tmp_{idx:04d}.jpg"
        return common.download_and_optimize_jpeg(item, tmp, max_dim=1024, square_crop=False, max_kb=88)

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
                fname = f"comm-{num:03d}.jpg"
                final_path = common.ASSETS_DIR / "community" / fname
                tmp_file.replace(final_path)
                res["localRelPath"] = final_path.relative_to(common.SEED_DIR).as_posix()
                res["id"] = f"comm-{num:03d}"
                res["objectKey"] = f"public/community/seed/{fname}"
                saved.append(res)

    for leftover in (common.ASSETS_DIR / "community").glob("_tmp_*.jpg"):
        leftover.unlink(missing_ok=True)
    return saved


def main() -> None:
    common.ensure_dirs()
    gso = common.VietnamGsoLookup.load()
    geo_cache = common.read_json(WORKSHOP_GEO_CACHE_PATH, {})

    existing_manifest = common.load_manifest()
    existing_comm = [
        a for a in existing_manifest.get("assets", [])
        if a.get("category") == "community" and (common.SEED_DIR / a.get("localRelPath", "")).exists()
    ]
    if len(existing_comm) >= 30:
        comm_photos = existing_comm
        print(f"[part7] Reusing {len(comm_photos)} existing community photos on disk.")
    else:
        comm_photos = collect_community_photos(56)
        print(f"[part7] Collected {len(comm_photos)} unique community photos")

    articles: list[dict[str, Any]] = []
    for idx, (cat, title, summary) in enumerate(ARTICLE_SPECS, start=1):
        photo = comm_photos[(idx - 1) % len(comm_photos)]
        slug = common.slugify_vi(title)[:220]
        md = (
            f"# {title}\n\n"
            f"{summary}\n\n"
            f"![{title}]({{{{STORAGE_PUBLIC_BASE_URL}}}}/{photo['objectKey']})\n\n"
            f"## Lưu ý thực tế tại Việt Nam\n\n"
            f"- Kiểm tra kỹ hạn sử dụng, điều kiện bảo quản nhiệt độ/độ ẩm (khuyến nghị 10–15°C cho cuộn phim và 40–45% RH cho thiết bị cơ khí).\n"
            f"- Luôn ghi chú rõ nếu có đẩy/hạ sáng (Push/Pull) hoặc yêu cầu độ phân giải TIFF 16-bit khi đặt đơn tráng scan tại các Lab đối tác trên AnalogHub.\n"
        )
        articles.append(
            {
                "id": f"art-{idx:03d}",
                "category": cat,
                "slug": slug,
                "title": title[:255],
                "contentMarkdown": md,
                "photoObjectKey": photo["objectKey"],
            }
        )

    workshops: list[dict[str, Any]] = []
    for idx, (wtype, title, addr, dist, city, price, max_p) in enumerate(WORKSHOP_VENUES, start=1):
        gso_codes = gso.resolve(city, dist, "")
        street_part = addr.split(",")[0].strip()
        geo = (
            common.nominatim_geocode(f"{street_part}, {dist}, {city}, Vietnam", geo_cache)
            or common.nominatim_geocode(f"{dist}, {city}, Vietnam", geo_cache)
            or common.nominatim_geocode(f"{city}, Vietnam", geo_cache)
        )
        lat = geo["lat"] if geo else 10.7769
        lon = geo["lon"] if geo else 106.7009
        photo = comm_photos[(idx + 15) % len(comm_photos)]
        workshops.append(
            {
                "id": f"ws-{idx:03d}",
                "workshopType": wtype,
                "title": title[:255],
                "description": f"{title}. Hoạt động thực hành trực tiếp dành cho cộng đồng nhiếp ảnh phim tại {city}. Địa điểm tập trung: {addr}.",
                "locationAddress": addr[:512],
                "provinceCode": gso_codes["provinceCode"],
                "districtCode": gso_codes["districtCode"],
                "latitude": lat,
                "longitude": lon,
                "ticketPriceVnd": price,
                "maxParticipants": max_p,
                "photoObjectKey": photo["objectKey"],
            }
        )
    common.write_json(WORKSHOP_GEO_CACHE_PATH, geo_cache)

    discussions: list[dict[str, Any]] = []
    for idx, (ptype, title, body, answer) in enumerate(DISCUSSION_TEMPLATES, start=1):
        discussions.append(
            {
                "id": f"disc-{idx:03d}",
                "postType": ptype,
                "title": title[:255],
                "bodyMarkdown": body,
                "acceptedAnswer": answer,
            }
        )

    common.upsert_manifest_assets("community", comm_photos)
    common.write_json(
        OUT_PATH,
        {
            "communityPhotos": [
                {"id": c["id"], "objectKey": c["objectKey"], "localRelPath": c["localRelPath"]}
                for c in comm_photos
            ],
            "articles": articles,
            "discussions": discussions,
            "workshops": workshops,
            "labReviewComments": LAB_REVIEW_COMMENTS,
            "sellerReviewComments": SELLER_REVIEW_COMMENTS,
            "aiQaPairs": [{"q": q, "a": a} for q, a in AI_QA_PAIRS],
        },
    )
    print(
        f"[part7] DONE: {len(articles)} articles, {len(discussions)} discussion templates, "
        f"{len(workshops)} real VN workshops/photowalks -> {OUT_PATH}"
    )


if __name__ == "__main__":
    main()
