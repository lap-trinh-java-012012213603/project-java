BEGIN;


INSERT INTO iam_users (id, email, phone_number, password_hash, full_name, avatar_key, account_status, auth_provider, style_preferences, deleted_at, version)
VALUES ('a0000001-0000-4000-8000-000000000001', 'khachhang@analoghub.vn', '+84901000101', '$2a$10$O0OEGo79kq4ERptBC1StfuyzD7rDGLiqDl7CMWGuNfKrBGDBBzG.S', 'Nguyễn Gia Huy', 'public/avatars/a0000001-0000-4000-8000-000000000001/avatar.jpg', 'ACTIVE', 'LOCAL', '{"favoriteFormats":["FMT_135","FMT_120"],"favoriteProcesses":["C41","ECN2"],"preferredColorTones":["WARM_PASTEL","CINEMATIC_TUNGSTEN"],"favoriteCameras":["Nikon FM2n","Contax T2"],"shootingLevel":"ENTHUSIAST"}'::jsonb, NULL, 0)
ON CONFLICT (id) DO UPDATE SET
  email = EXCLUDED.email,
  phone_number = EXCLUDED.phone_number,
  password_hash = EXCLUDED.password_hash,
  full_name = EXCLUDED.full_name,
  avatar_key = EXCLUDED.avatar_key,
  account_status = 'ACTIVE',
  deleted_at = NULL,
  style_preferences = EXCLUDED.style_preferences;

INSERT INTO iam_user_roles (id, user_id, role_id, granted_at, version)
SELECT gen_random_uuid(), 'a0000001-0000-4000-8000-000000000001', id, now(), 0 FROM iam_roles WHERE code = 'CUSTOMER'
ON CONFLICT (user_id, role_id) DO NOTHING;

INSERT INTO iam_users (id, email, phone_number, password_hash, full_name, avatar_key, account_status, auth_provider, style_preferences, deleted_at, version)
VALUES ('a0000001-0000-4000-8000-000000000002', 'nguoiban@analoghub.vn', '+84901000102', '$2a$10$O0OEGo79kq4ERptBC1StfuyzD7rDGLiqDl7CMWGuNfKrBGDBBzG.S', 'Trần Minh Quân', 'public/avatars/a0000001-0000-4000-8000-000000000002/avatar.jpg', 'ACTIVE', 'LOCAL', '{"favoriteFormats":["FMT_135","FMT_120"],"favoriteProcesses":["C41","BW"],"preferredColorTones":["FINE_GRAIN_BW"],"favoriteCameras":["Leica M6","Rolleiflex 3.5F"],"shootingLevel":"COLLECTOR"}'::jsonb, NULL, 0)
ON CONFLICT (id) DO UPDATE SET
  email = EXCLUDED.email,
  phone_number = EXCLUDED.phone_number,
  password_hash = EXCLUDED.password_hash,
  full_name = EXCLUDED.full_name,
  avatar_key = EXCLUDED.avatar_key,
  account_status = 'ACTIVE',
  deleted_at = NULL,
  style_preferences = EXCLUDED.style_preferences;

INSERT INTO iam_user_roles (id, user_id, role_id, granted_at, version)
SELECT gen_random_uuid(), 'a0000001-0000-4000-8000-000000000002', id, now(), 0 FROM iam_roles WHERE code = 'CUSTOMER'
ON CONFLICT (user_id, role_id) DO NOTHING;

INSERT INTO iam_users (id, email, phone_number, password_hash, full_name, avatar_key, account_status, auth_provider, style_preferences, deleted_at, version)
VALUES ('a0000001-0000-4000-8000-000000000003', 'labowner@analoghub.vn', '+84901000103', '$2a$10$O0OEGo79kq4ERptBC1StfuyzD7rDGLiqDl7CMWGuNfKrBGDBBzG.S', 'Lê Hoàng Nam', 'public/avatars/a0000001-0000-4000-8000-000000000003/avatar.jpg', 'ACTIVE', 'LOCAL', '{"favoriteFormats":["FMT_135","FMT_120"],"favoriteProcesses":["C41","ECN2","BW","E6"],"preferredColorTones":["WARM_PASTEL"],"favoriteCameras":["Hasselblad 500C/M"],"shootingLevel":"LAB_TECHNICIAN"}'::jsonb, NULL, 0)
ON CONFLICT (id) DO UPDATE SET
  email = EXCLUDED.email,
  phone_number = EXCLUDED.phone_number,
  password_hash = EXCLUDED.password_hash,
  full_name = EXCLUDED.full_name,
  avatar_key = EXCLUDED.avatar_key,
  account_status = 'ACTIVE',
  deleted_at = NULL,
  style_preferences = EXCLUDED.style_preferences;

INSERT INTO iam_user_roles (id, user_id, role_id, granted_at, version)
SELECT gen_random_uuid(), 'a0000001-0000-4000-8000-000000000003', id, now(), 0 FROM iam_roles WHERE code = 'CUSTOMER'
ON CONFLICT (user_id, role_id) DO NOTHING;

INSERT INTO iam_user_roles (id, user_id, role_id, granted_at, version)
SELECT gen_random_uuid(), 'a0000001-0000-4000-8000-000000000003', id, now(), 0 FROM iam_roles WHERE code = 'LAB_OWNER'
ON CONFLICT (user_id, role_id) DO NOTHING;

INSERT INTO iam_users (id, email, phone_number, password_hash, full_name, avatar_key, account_status, auth_provider, style_preferences, deleted_at, version)
VALUES ('a0000001-0000-4000-8000-000000000004', 'chuyengia@analoghub.vn', '+84901000104', '$2a$10$O0OEGo79kq4ERptBC1StfuyzD7rDGLiqDl7CMWGuNfKrBGDBBzG.S', 'Phạm Thanh Tùng', 'public/avatars/a0000001-0000-4000-8000-000000000004/avatar.jpg', 'ACTIVE', 'LOCAL', '{"favoriteFormats":["FMT_135","FMT_120","FMT_SHEET"],"favoriteProcesses":["BW","ECN2","C41"],"preferredColorTones":["HIGH_CONTRAST_BW"],"favoriteCameras":["Nikon F3","Mamiya RB67"],"shootingLevel":"EXPERT"}'::jsonb, NULL, 0)
ON CONFLICT (id) DO UPDATE SET
  email = EXCLUDED.email,
  phone_number = EXCLUDED.phone_number,
  password_hash = EXCLUDED.password_hash,
  full_name = EXCLUDED.full_name,
  avatar_key = EXCLUDED.avatar_key,
  account_status = 'ACTIVE',
  deleted_at = NULL,
  style_preferences = EXCLUDED.style_preferences;

INSERT INTO iam_user_roles (id, user_id, role_id, granted_at, version)
SELECT gen_random_uuid(), 'a0000001-0000-4000-8000-000000000004', id, now(), 0 FROM iam_roles WHERE code = 'CUSTOMER'
ON CONFLICT (user_id, role_id) DO NOTHING;

INSERT INTO iam_user_roles (id, user_id, role_id, granted_at, version)
SELECT gen_random_uuid(), 'a0000001-0000-4000-8000-000000000004', id, now(), 0 FROM iam_roles WHERE code = 'EXPERT'
ON CONFLICT (user_id, role_id) DO NOTHING;

INSERT INTO iam_users (id, email, phone_number, password_hash, full_name, avatar_key, account_status, auth_provider, style_preferences, deleted_at, version)
VALUES ('a0000001-0000-4000-8000-000000000005', 'admin@analoghub.vn', '+84901000105', '$2a$10$O0OEGo79kq4ERptBC1StfuyzD7rDGLiqDl7CMWGuNfKrBGDBBzG.S', 'Quản trị viên AnalogHub', 'public/avatars/a0000001-0000-4000-8000-000000000005/avatar.jpg', 'ACTIVE', 'LOCAL', '{}'::jsonb, NULL, 0)
ON CONFLICT (id) DO UPDATE SET
  email = EXCLUDED.email,
  phone_number = EXCLUDED.phone_number,
  password_hash = EXCLUDED.password_hash,
  full_name = EXCLUDED.full_name,
  avatar_key = EXCLUDED.avatar_key,
  account_status = 'ACTIVE',
  deleted_at = NULL,
  style_preferences = EXCLUDED.style_preferences;

INSERT INTO iam_user_roles (id, user_id, role_id, granted_at, version)
SELECT gen_random_uuid(), 'a0000001-0000-4000-8000-000000000005', id, now(), 0 FROM iam_roles WHERE code = 'CUSTOMER'
ON CONFLICT (user_id, role_id) DO NOTHING;

INSERT INTO iam_user_roles (id, user_id, role_id, granted_at, version)
SELECT gen_random_uuid(), 'a0000001-0000-4000-8000-000000000005', id, now(), 0 FROM iam_roles WHERE code = 'ADMIN'
ON CONFLICT (user_id, role_id) DO NOTHING;

INSERT INTO iam_user_addresses (id, user_id, recipient_name, recipient_phone, full_address, ward_code, district_code, province_code, latitude, longitude, is_default, version)
VALUES
('a0000002-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000001', 'Nguyễn Gia Huy', '+84901000101', '72 Nguyễn Đình Chiểu, Phường Đa Kao, Quận 1, TP. Hồ Chí Minh', '001', '760', '79', 10.7865, 106.6989, true, 0),
('a0000002-0000-4000-8000-000000000002', 'a0000001-0000-4000-8000-000000000001', 'Nguyễn Gia Huy (Hà Nội)', '+84901000101', '14 Đội Cấn, Phường Đội Cấn, Quận Ba Đình, Hà Nội', '002', '001', '01', 21.0358, 105.8266, false, 0),
('a0000002-0000-4000-8000-000000000003', 'a0000001-0000-4000-8000-000000000002', 'Trần Minh Quân', '+84901000102', '210 Võ Văn Tần, Phường 5, Quận 3, TP. Hồ Chí Minh', '003', '770', '79', 10.7735, 106.6889, true, 0)
ON CONFLICT (id) DO UPDATE SET
  full_address = EXCLUDED.full_address,
  district_code = EXCLUDED.district_code,
  province_code = EXCLUDED.province_code,
  is_default = EXCLUDED.is_default;

INSERT INTO cfg_service_categories (id, code, name, category_group, description, display_order, is_active, version)
VALUES
('11110001-0000-4000-8000-000000000001', 'DEV_SCAN_C41', 'Tráng & Scan màu C-41', 'DEVELOPING', 'Quy trình tráng phim âm bản màu phổ thông kèm scan ảnh số', 1, true, 0),
('11110001-0000-4000-8000-000000000002', 'DEV_SCAN_ECN2', 'Tráng & Scan phim điện ảnh ECN-2', 'DEVELOPING', 'Rửa lớp than Remjet thủ công và tráng quy trình ECN-2 chuẩn điện ảnh', 2, true, 0),
('11110001-0000-4000-8000-000000000003', 'DEV_SCAN_BW', 'Tráng & Scan Đen trắng thủ công', 'DEVELOPING', 'Tráng cuộn đơn bằng thuốc D-76 / Rodinal tùy biến theo ISO', 3, true, 0),
('11110001-0000-4000-8000-000000000004', 'DEV_SCAN_E6', 'Tráng & Scan dương bản E-6', 'DEVELOPING', 'Tráng phim slide dương bản E-6 chuẩn nhiệt độ', 4, true, 0),
('11110001-0000-4000-8000-000000000005', 'DEV_ONLY', 'Chỉ tráng giữ phim gốc', 'DEVELOPING', 'Chỉ tráng hóa chất và cắt sleeve bảo quản phim gốc', 5, true, 0)
ON CONFLICT (code) DO NOTHING;

UPDATE lab_film_stock_catalog SET color_balance = 'Ấm áp, dịu da (Daylight)', grain_level = 'Mịn vừa', characteristic_tags = '["ấm áp","nắng đẹp","đời thường"]'::jsonb WHERE code = 'KODAK_GOLD_200';
UPDATE lab_film_stock_catalog SET color_balance = 'Trung tính ấm, chuyển sắc chân dung mượt', grain_level = 'Siêu mịn', characteristic_tags = '["chân dung","ánh sáng tự nhiên","đa dụng"]'::jsonb WHERE code = 'KODAK_PORTRA_400';
UPDATE lab_film_stock_catalog SET color_balance = 'Tươi tắn, hơi rực xanh vàng', grain_level = 'Trung bình', characteristic_tags = '["du lịch","đường phố","tiết kiệm"]'::jsonb WHERE code = 'KODAK_ULTRAMAX_400';
UPDATE lab_film_stock_catalog SET color_balance = 'Hoài cổ ngả xanh dịu (Fuji tone)', grain_level = 'Mịn vừa', characteristic_tags = '["nhẹ nhàng","phong cảnh","hoài cổ"]'::jsonb WHERE code = 'FUJI_C200';
UPDATE lab_film_stock_catalog SET color_balance = 'Xanh lá và đỏ nổi khối tương phản tốt', grain_level = 'Trung bình', characteristic_tags = '["đường phố","trời râm","ban chiều"]'::jsonb WHERE code = 'FUJI_SUPERIA_400';
UPDATE lab_film_stock_catalog SET color_balance = 'Đen trắng giàu chi tiết vùng tối', grain_level = 'Hạt cổ điển đẹp', characteristic_tags = '["đen trắng","đẩy sáng tốt","đời thường"]'::jsonb WHERE code = 'ILFORD_HP5_PLUS';
UPDATE lab_film_stock_catalog SET color_balance = 'Tông điện ảnh trung tính chuẩn Daylight', grain_level = 'Siêu mịn (ECN-2)', characteristic_tags = '["điện ảnh","ngược sáng","ECN-2"]'::jsonb WHERE code = 'KODAK_VISION3_250D';
UPDATE lab_film_stock_catalog SET color_balance = 'Lạnh điện ảnh, quầng halation đỏ ở đèn neon', grain_level = 'Mịn', characteristic_tags = '["ban đêm","đèn neon","điện ảnh"]'::jsonb WHERE code = 'CINESTILL_800T';

INSERT INTO lab_film_stock_catalog (id, code, brand, name, iso, film_format, process_type, color_balance, grain_level, characteristic_tags, version)
VALUES
('b2000001-0000-4000-8000-000000000001', 'KODAK_PORTRA_160_120', 'Kodak', 'Kodak Portra 160 (Khổ 120)', 160, 'FMT_120', 'C41', 'Tông da dịu mịn chuẩn studio & ngoại cảnh nắng đẹp', 'Cực mịn', '["khổ 120","chân dung","nắng đẹp"]'::jsonb, 0),
('b2000001-0000-4000-8000-000000000002', 'ILFORD_DELTA_3200', 'Ilford', 'Ilford Delta 3200 (Đen trắng đêm)', 3200, 'FMT_135', 'BW', 'Đen trắng độ nhạy cực cao cho sân khấu & phố đêm', 'Hạt gai nghệ thuật', '["đen trắng","thiếu sáng","ban đêm"]'::jsonb, 0),
('b2000001-0000-4000-8000-000000000003', 'FUJI_PROVIA_100F', 'Fujifilm', 'Fujifilm Provia 100F (Slide E-6)', 100, 'FMT_135', 'E6', 'Phim dương bản màu sắc trung thực, dải chuyển tinh tế', 'Siêu mịn', '["dương bản E-6","phong cảnh","màu trung thực"]'::jsonb, 0),
('b2000001-0000-4000-8000-000000000004', 'KODAK_EKTAR_100', 'Kodak', 'Kodak Ektar 100', 100, 'FMT_135', 'C41', 'Màu sắc rực rỡ, độ bão hòa cao cho phong cảnh', 'Mịn nhất thế giới 35mm', '["phong cảnh","màu rực rỡ","nắng gắt"]'::jsonb, 0)
ON CONFLICT (code) DO NOTHING;

INSERT INTO lab_film_labs (id, owner_user_id, slug, name, bio, phone, full_address, district_code, province_code, latitude, longitude, operating_hours, status, avg_rating, review_count, version)
VALUES ('b0000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000003', 'nang-film-lab-quan-1', 'Nắng Film Lab — Quận 1', 'Phòng lab tráng scan C-41, ECN-2 và Đen trắng thủ công giữa trung tâm Quận 1. Sử dụng máy quét Noritsu HS-1800 & Frontier SP-3000 cho tông da dịu mắt, giữ trọn hạt phim tự nhiên và cam kết hoàn 100% phí scan nếu cuộn phim trắng.', '0903888101', '42/8 Trần Cao Vân, Phường Đa Kao, Quận 1, TP. Hồ Chí Minh', '760', '79', 10.7834, 106.6975, '{"Thứ 2 – Thứ 6":"08:30 – 20:00","Thứ 7 – Chủ nhật":"09:00 – 19:00"}'::jsonb, 'ACTIVE', 4.92, 128, 0)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  bio = EXCLUDED.bio,
  full_address = EXCLUDED.full_address,
  district_code = EXCLUDED.district_code,
  province_code = EXCLUDED.province_code,
  latitude = EXCLUDED.latitude,
  longitude = EXCLUDED.longitude,
  operating_hours = EXCLUDED.operating_hours,
  status = 'ACTIVE',
  avg_rating = EXCLUDED.avg_rating,
  review_count = EXCLUDED.review_count;

INSERT INTO lab_members (id, lab_id, user_id, member_role, is_active, version)
VALUES (gen_random_uuid(), 'b0000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000003', 'OWNER', true, 0)
ON CONFLICT (lab_id, user_id) DO NOTHING;

INSERT INTO lab_film_labs (id, owner_user_id, slug, name, bio, phone, full_address, district_code, province_code, latitude, longitude, operating_hours, status, avg_rating, review_count, version)
VALUES ('b0000001-0000-4000-8000-000000000002', 'a0000001-0000-4000-8000-000000000003', 'buong-toi-saigon-quan-3', 'Buồng Tối Sài Gòn — Quận 3', 'Không gian darkroom chuyên sâu cho phim điện ảnh ECN-2 (tẩy lớp than remjet sạch tuyệt đối), tráng đen trắng thủ công bằng thuốc Kodak D-76 / Rodinal và hỗ trợ Push/Pull theo yêu cầu từng cuộn.', '0903888102', '184/12 Lê Văn Sỹ, Phường 10, Quận 3, TP. Hồ Chí Minh', '770', '79', 10.7891, 106.6782, '{"Thứ 2 – Thứ 6":"08:30 – 20:00","Thứ 7 – Chủ nhật":"09:00 – 19:00"}'::jsonb, 'ACTIVE', 4.86, 94, 0)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  bio = EXCLUDED.bio,
  full_address = EXCLUDED.full_address,
  district_code = EXCLUDED.district_code,
  province_code = EXCLUDED.province_code,
  latitude = EXCLUDED.latitude,
  longitude = EXCLUDED.longitude,
  operating_hours = EXCLUDED.operating_hours,
  status = 'ACTIVE',
  avg_rating = EXCLUDED.avg_rating,
  review_count = EXCLUDED.review_count;

INSERT INTO lab_members (id, lab_id, user_id, member_role, is_active, version)
VALUES (gen_random_uuid(), 'b0000001-0000-4000-8000-000000000002', 'a0000001-0000-4000-8000-000000000003', 'OWNER', true, 0)
ON CONFLICT (lab_id, user_id) DO NOTHING;

INSERT INTO lab_film_labs (id, owner_user_id, slug, name, bio, phone, full_address, district_code, province_code, latitude, longitude, operating_hours, status, avg_rating, review_count, version)
VALUES ('b0000001-0000-4000-8000-000000000003', 'a0000001-0000-4000-8000-000000000003', 'zone5-analog-ba-dinh', 'Zone 5 Analog Lab — Ba Đình', 'Phòng lab lâu năm tại Hà Nội chuyên ảnh chân dung Portra trên Noritsu HS-1800 và quét file TIFF 16-bit độ phân giải cao cho triển lãm và in ấn mỹ thuật.', '0903888103', '27 Phan Đình Phùng, Phường Quán Thánh, Quận Ba Đình, Hà Nội', '001', '01', 21.0405, 105.8406, '{"Thứ 2 – Thứ 6":"08:30 – 20:00","Thứ 7 – Chủ nhật":"09:00 – 19:00"}'::jsonb, 'ACTIVE', 4.95, 156, 0)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  bio = EXCLUDED.bio,
  full_address = EXCLUDED.full_address,
  district_code = EXCLUDED.district_code,
  province_code = EXCLUDED.province_code,
  latitude = EXCLUDED.latitude,
  longitude = EXCLUDED.longitude,
  operating_hours = EXCLUDED.operating_hours,
  status = 'ACTIVE',
  avg_rating = EXCLUDED.avg_rating,
  review_count = EXCLUDED.review_count;

INSERT INTO lab_members (id, lab_id, user_id, member_role, is_active, version)
VALUES (gen_random_uuid(), 'b0000001-0000-4000-8000-000000000003', 'a0000001-0000-4000-8000-000000000003', 'OWNER', true, 0)
ON CONFLICT (lab_id, user_id) DO NOTHING;

INSERT INTO lab_film_labs (id, owner_user_id, slug, name, bio, phone, full_address, district_code, province_code, latitude, longitude, operating_hours, status, avg_rating, review_count, version)
VALUES ('b0000001-0000-4000-8000-000000000004', 'a0000001-0000-4000-8000-000000000003', 'ho-guom-film-house', 'Hồ Gươm Film House — Hoàn Kiếm', 'Tiệm tráng scan thân thiện ngay trung tâm Phố Cổ, nổi bật với máy quét Fujifilm Frontier SP-3000 cho sắc xanh hoài cổ và dịch vụ trả phim gốc tận nhà trong ngày.', '0903888104', '18 Hàng Bông, Phường Hàng Gai, Quận Hoàn Kiếm, Hà Nội', '002', '01', 21.0315, 105.8492, '{"Thứ 2 – Thứ 6":"08:30 – 20:00","Thứ 7 – Chủ nhật":"09:00 – 19:00"}'::jsonb, 'ACTIVE', 4.81, 73, 0)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  bio = EXCLUDED.bio,
  full_address = EXCLUDED.full_address,
  district_code = EXCLUDED.district_code,
  province_code = EXCLUDED.province_code,
  latitude = EXCLUDED.latitude,
  longitude = EXCLUDED.longitude,
  operating_hours = EXCLUDED.operating_hours,
  status = 'ACTIVE',
  avg_rating = EXCLUDED.avg_rating,
  review_count = EXCLUDED.review_count;

INSERT INTO lab_members (id, lab_id, user_id, member_role, is_active, version)
VALUES (gen_random_uuid(), 'b0000001-0000-4000-8000-000000000004', 'a0000001-0000-4000-8000-000000000003', 'OWNER', true, 0)
ON CONFLICT (lab_id, user_id) DO NOTHING;

INSERT INTO lab_film_labs (id, owner_user_id, slug, name, bio, phone, full_address, district_code, province_code, latitude, longitude, operating_hours, status, avg_rating, review_count, version)
VALUES ('b0000001-0000-4000-8000-000000000005', 'a0000001-0000-4000-8000-000000000003', 'song-han-film-lab', 'Sông Hàn Film Lab — Hải Châu', 'Điểm hẹn gửi phim hàng đầu miền Trung bên bờ sông Hàn. Nhận tráng phim màu C-41, đen trắng và trả ảnh qua Kho ảnh số AnalogHub trong vòng 24 giờ.', '0903888105', '64 Phan Châu Trinh, Phường Hải Châu I, Quận Hải Châu, Đà Nẵng', '492', '48', 16.0681, 108.2211, '{"Thứ 2 – Thứ 6":"08:30 – 20:00","Thứ 7 – Chủ nhật":"09:00 – 19:00"}'::jsonb, 'ACTIVE', 4.78, 52, 0)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  bio = EXCLUDED.bio,
  full_address = EXCLUDED.full_address,
  district_code = EXCLUDED.district_code,
  province_code = EXCLUDED.province_code,
  latitude = EXCLUDED.latitude,
  longitude = EXCLUDED.longitude,
  operating_hours = EXCLUDED.operating_hours,
  status = 'ACTIVE',
  avg_rating = EXCLUDED.avg_rating,
  review_count = EXCLUDED.review_count;

INSERT INTO lab_members (id, lab_id, user_id, member_role, is_active, version)
VALUES (gen_random_uuid(), 'b0000001-0000-4000-8000-000000000005', 'a0000001-0000-4000-8000-000000000003', 'OWNER', true, 0)
ON CONFLICT (lab_id, user_id) DO NOTHING;

INSERT INTO lab_service_packages (id, lab_id, category_code, name, film_format, process_type, scan_resolution, unit_price_vnd, estimated_hours, is_active, version)
VALUES ('b1000001-0000-4000-8000-000000000001', 'b0000001-0000-4000-8000-000000000001', 'DEV_SCAN_C41', 'Tráng & Scan màu 35mm Tiêu chuẩn (Noritsu 2000px)', 'FMT_135', 'C41', 'STD_2000', 60000, 12, true, 0)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  unit_price_vnd = EXCLUDED.unit_price_vnd,
  estimated_hours = EXCLUDED.estimated_hours,
  is_active = true;

INSERT INTO lab_service_packages (id, lab_id, category_code, name, film_format, process_type, scan_resolution, unit_price_vnd, estimated_hours, is_active, version)
VALUES ('b1000001-0000-4000-8000-000000000002', 'b0000001-0000-4000-8000-000000000001', 'DEV_SCAN_C41', 'Tráng & Scan màu 35mm Độ nét cao (Noritsu 4000px)', 'FMT_135', 'C41', 'HIGH_4000', 90000, 16, true, 0)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  unit_price_vnd = EXCLUDED.unit_price_vnd,
  estimated_hours = EXCLUDED.estimated_hours,
  is_active = true;

INSERT INTO lab_service_packages (id, lab_id, category_code, name, film_format, process_type, scan_resolution, unit_price_vnd, estimated_hours, is_active, version)
VALUES ('b1000001-0000-4000-8000-000000000003', 'b0000001-0000-4000-8000-000000000001', 'DEV_SCAN_ECN2', 'Tráng phim điện ảnh ECN-2 & Tẩy lớp than Remjet', 'FMT_135', 'ECN2', 'HIGH_4000', 110000, 24, true, 0)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  unit_price_vnd = EXCLUDED.unit_price_vnd,
  estimated_hours = EXCLUDED.estimated_hours,
  is_active = true;

INSERT INTO lab_service_packages (id, lab_id, category_code, name, film_format, process_type, scan_resolution, unit_price_vnd, estimated_hours, is_active, version)
VALUES ('b1000001-0000-4000-8000-000000000004', 'b0000001-0000-4000-8000-000000000001', 'DEV_SCAN_C41', 'Tráng & Scan khổ trung 120 Pro (TIFF 16-bit)', 'FMT_120', 'C41', 'ULTRA_TIFF_6000', 150000, 24, true, 0)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  unit_price_vnd = EXCLUDED.unit_price_vnd,
  estimated_hours = EXCLUDED.estimated_hours,
  is_active = true;

INSERT INTO lab_service_packages (id, lab_id, category_code, name, film_format, process_type, scan_resolution, unit_price_vnd, estimated_hours, is_active, version)
VALUES ('b1000002-0000-4000-8000-000000000001', 'b0000001-0000-4000-8000-000000000002', 'DEV_SCAN_ECN2', 'Tráng & Scan ECN-2 điện ảnh chuẩn Vision3 (4000px)', 'FMT_135', 'ECN2', 'HIGH_4000', 105000, 24, true, 0)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  unit_price_vnd = EXCLUDED.unit_price_vnd,
  estimated_hours = EXCLUDED.estimated_hours,
  is_active = true;

INSERT INTO lab_service_packages (id, lab_id, category_code, name, film_format, process_type, scan_resolution, unit_price_vnd, estimated_hours, is_active, version)
VALUES ('b1000002-0000-4000-8000-000000000002', 'b0000001-0000-4000-8000-000000000002', 'DEV_SCAN_BW', 'Tráng Đen trắng thủ công D-76 & Scan độ nét cao', 'FMT_135', 'BW', 'HIGH_4000', 95000, 24, true, 0)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  unit_price_vnd = EXCLUDED.unit_price_vnd,
  estimated_hours = EXCLUDED.estimated_hours,
  is_active = true;

INSERT INTO lab_service_packages (id, lab_id, category_code, name, film_format, process_type, scan_resolution, unit_price_vnd, estimated_hours, is_active, version)
VALUES ('b1000002-0000-4000-8000-000000000003', 'b0000001-0000-4000-8000-000000000002', 'DEV_SCAN_C41', 'Tráng & Scan C-41 35mm Tiêu chuẩn', 'FMT_135', 'C41', 'STD_2000', 65000, 18, true, 0)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  unit_price_vnd = EXCLUDED.unit_price_vnd,
  estimated_hours = EXCLUDED.estimated_hours,
  is_active = true;

INSERT INTO lab_service_packages (id, lab_id, category_code, name, film_format, process_type, scan_resolution, unit_price_vnd, estimated_hours, is_active, version)
VALUES ('b1000003-0000-4000-8000-000000000001', 'b0000001-0000-4000-8000-000000000003', 'DEV_SCAN_C41', 'Tráng & Scan 35mm màu Portra (Noritsu HS-1800)', 'FMT_135', 'C41', 'HIGH_4000', 85000, 18, true, 0)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  unit_price_vnd = EXCLUDED.unit_price_vnd,
  estimated_hours = EXCLUDED.estimated_hours,
  is_active = true;

INSERT INTO lab_service_packages (id, lab_id, category_code, name, film_format, process_type, scan_resolution, unit_price_vnd, estimated_hours, is_active, version)
VALUES ('b1000003-0000-4000-8000-000000000002', 'b0000001-0000-4000-8000-000000000003', 'DEV_SCAN_BW', 'Tráng Đen trắng khổ 120 & Scan TIFF 16-bit', 'FMT_120', 'BW', 'ULTRA_TIFF_6000', 165000, 30, true, 0)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  unit_price_vnd = EXCLUDED.unit_price_vnd,
  estimated_hours = EXCLUDED.estimated_hours,
  is_active = true;

INSERT INTO lab_service_packages (id, lab_id, category_code, name, film_format, process_type, scan_resolution, unit_price_vnd, estimated_hours, is_active, version)
VALUES ('b1000003-0000-4000-8000-000000000003', 'b0000001-0000-4000-8000-000000000003', 'DEV_SCAN_E6', 'Tráng phim dương bản E-6 Slide chuẩn màu', 'FMT_135', 'E6', 'HIGH_4000', 185000, 48, true, 0)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  unit_price_vnd = EXCLUDED.unit_price_vnd,
  estimated_hours = EXCLUDED.estimated_hours,
  is_active = true;

INSERT INTO lab_service_packages (id, lab_id, category_code, name, film_format, process_type, scan_resolution, unit_price_vnd, estimated_hours, is_active, version)
VALUES ('b1000004-0000-4000-8000-000000000001', 'b0000001-0000-4000-8000-000000000004', 'DEV_SCAN_C41', 'Tráng & Scan 35mm Frontier SP-3000 Tiêu chuẩn', 'FMT_135', 'C41', 'STD_2000', 55000, 16, true, 0)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  unit_price_vnd = EXCLUDED.unit_price_vnd,
  estimated_hours = EXCLUDED.estimated_hours,
  is_active = true;

INSERT INTO lab_service_packages (id, lab_id, category_code, name, film_format, process_type, scan_resolution, unit_price_vnd, estimated_hours, is_active, version)
VALUES ('b1000004-0000-4000-8000-000000000002', 'b0000001-0000-4000-8000-000000000004', 'DEV_SCAN_ECN2', 'Tráng & Scan 35mm ECN-2 lấy nhanh', 'FMT_135', 'ECN2', 'HIGH_4000', 120000, 24, true, 0)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  unit_price_vnd = EXCLUDED.unit_price_vnd,
  estimated_hours = EXCLUDED.estimated_hours,
  is_active = true;

INSERT INTO lab_service_packages (id, lab_id, category_code, name, film_format, process_type, scan_resolution, unit_price_vnd, estimated_hours, is_active, version)
VALUES ('b1000005-0000-4000-8000-000000000001', 'b0000001-0000-4000-8000-000000000005', 'DEV_SCAN_C41', 'Tráng & Scan màu 35mm Frontier SP-3000', 'FMT_135', 'C41', 'STD_2000', 60000, 20, true, 0)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  unit_price_vnd = EXCLUDED.unit_price_vnd,
  estimated_hours = EXCLUDED.estimated_hours,
  is_active = true;

INSERT INTO lab_service_packages (id, lab_id, category_code, name, film_format, process_type, scan_resolution, unit_price_vnd, estimated_hours, is_active, version)
VALUES ('b1000005-0000-4000-8000-000000000002', 'b0000001-0000-4000-8000-000000000005', 'DEV_SCAN_BW', 'Tráng Đen trắng 135/120 & Scan độ nét cao', 'FMT_120', 'BW', 'HIGH_4000', 140000, 28, true, 0)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  unit_price_vnd = EXCLUDED.unit_price_vnd,
  estimated_hours = EXCLUDED.estimated_hours,
  is_active = true;

INSERT INTO lab_capacity_rules (id, lab_id, process_type, max_daily_rolls, current_queued_rolls, base_turnaround_hours, penalty_hours_per_batch, is_accepting_orders, version)
VALUES (gen_random_uuid(), 'b0000001-0000-4000-8000-000000000001', 'C41', 40, 6, 18, 4, true, 0)
ON CONFLICT (lab_id, process_type) DO UPDATE SET
  is_accepting_orders = true,
  base_turnaround_hours = EXCLUDED.base_turnaround_hours;

INSERT INTO lab_capacity_rules (id, lab_id, process_type, max_daily_rolls, current_queued_rolls, base_turnaround_hours, penalty_hours_per_batch, is_accepting_orders, version)
VALUES (gen_random_uuid(), 'b0000001-0000-4000-8000-000000000001', 'ECN2', 40, 6, 18, 4, true, 0)
ON CONFLICT (lab_id, process_type) DO UPDATE SET
  is_accepting_orders = true,
  base_turnaround_hours = EXCLUDED.base_turnaround_hours;

INSERT INTO lab_capacity_rules (id, lab_id, process_type, max_daily_rolls, current_queued_rolls, base_turnaround_hours, penalty_hours_per_batch, is_accepting_orders, version)
VALUES (gen_random_uuid(), 'b0000001-0000-4000-8000-000000000001', 'BW', 40, 6, 18, 4, true, 0)
ON CONFLICT (lab_id, process_type) DO UPDATE SET
  is_accepting_orders = true,
  base_turnaround_hours = EXCLUDED.base_turnaround_hours;

INSERT INTO lab_capacity_rules (id, lab_id, process_type, max_daily_rolls, current_queued_rolls, base_turnaround_hours, penalty_hours_per_batch, is_accepting_orders, version)
VALUES (gen_random_uuid(), 'b0000001-0000-4000-8000-000000000002', 'C41', 40, 6, 24, 4, true, 0)
ON CONFLICT (lab_id, process_type) DO UPDATE SET
  is_accepting_orders = true,
  base_turnaround_hours = EXCLUDED.base_turnaround_hours;

INSERT INTO lab_capacity_rules (id, lab_id, process_type, max_daily_rolls, current_queued_rolls, base_turnaround_hours, penalty_hours_per_batch, is_accepting_orders, version)
VALUES (gen_random_uuid(), 'b0000001-0000-4000-8000-000000000002', 'ECN2', 40, 6, 24, 4, true, 0)
ON CONFLICT (lab_id, process_type) DO UPDATE SET
  is_accepting_orders = true,
  base_turnaround_hours = EXCLUDED.base_turnaround_hours;

INSERT INTO lab_capacity_rules (id, lab_id, process_type, max_daily_rolls, current_queued_rolls, base_turnaround_hours, penalty_hours_per_batch, is_accepting_orders, version)
VALUES (gen_random_uuid(), 'b0000001-0000-4000-8000-000000000002', 'BW', 40, 6, 24, 4, true, 0)
ON CONFLICT (lab_id, process_type) DO UPDATE SET
  is_accepting_orders = true,
  base_turnaround_hours = EXCLUDED.base_turnaround_hours;

INSERT INTO lab_capacity_rules (id, lab_id, process_type, max_daily_rolls, current_queued_rolls, base_turnaround_hours, penalty_hours_per_batch, is_accepting_orders, version)
VALUES (gen_random_uuid(), 'b0000001-0000-4000-8000-000000000003', 'C41', 40, 6, 20, 4, true, 0)
ON CONFLICT (lab_id, process_type) DO UPDATE SET
  is_accepting_orders = true,
  base_turnaround_hours = EXCLUDED.base_turnaround_hours;

INSERT INTO lab_capacity_rules (id, lab_id, process_type, max_daily_rolls, current_queued_rolls, base_turnaround_hours, penalty_hours_per_batch, is_accepting_orders, version)
VALUES (gen_random_uuid(), 'b0000001-0000-4000-8000-000000000003', 'BW', 40, 6, 20, 4, true, 0)
ON CONFLICT (lab_id, process_type) DO UPDATE SET
  is_accepting_orders = true,
  base_turnaround_hours = EXCLUDED.base_turnaround_hours;

INSERT INTO lab_capacity_rules (id, lab_id, process_type, max_daily_rolls, current_queued_rolls, base_turnaround_hours, penalty_hours_per_batch, is_accepting_orders, version)
VALUES (gen_random_uuid(), 'b0000001-0000-4000-8000-000000000003', 'E6', 40, 6, 20, 4, true, 0)
ON CONFLICT (lab_id, process_type) DO UPDATE SET
  is_accepting_orders = true,
  base_turnaround_hours = EXCLUDED.base_turnaround_hours;

INSERT INTO lab_capacity_rules (id, lab_id, process_type, max_daily_rolls, current_queued_rolls, base_turnaround_hours, penalty_hours_per_batch, is_accepting_orders, version)
VALUES (gen_random_uuid(), 'b0000001-0000-4000-8000-000000000004', 'C41', 40, 6, 16, 4, true, 0)
ON CONFLICT (lab_id, process_type) DO UPDATE SET
  is_accepting_orders = true,
  base_turnaround_hours = EXCLUDED.base_turnaround_hours;

INSERT INTO lab_capacity_rules (id, lab_id, process_type, max_daily_rolls, current_queued_rolls, base_turnaround_hours, penalty_hours_per_batch, is_accepting_orders, version)
VALUES (gen_random_uuid(), 'b0000001-0000-4000-8000-000000000004', 'ECN2', 40, 6, 16, 4, true, 0)
ON CONFLICT (lab_id, process_type) DO UPDATE SET
  is_accepting_orders = true,
  base_turnaround_hours = EXCLUDED.base_turnaround_hours;

INSERT INTO lab_capacity_rules (id, lab_id, process_type, max_daily_rolls, current_queued_rolls, base_turnaround_hours, penalty_hours_per_batch, is_accepting_orders, version)
VALUES (gen_random_uuid(), 'b0000001-0000-4000-8000-000000000005', 'C41', 40, 6, 24, 4, true, 0)
ON CONFLICT (lab_id, process_type) DO UPDATE SET
  is_accepting_orders = true,
  base_turnaround_hours = EXCLUDED.base_turnaround_hours;

INSERT INTO lab_capacity_rules (id, lab_id, process_type, max_daily_rolls, current_queued_rolls, base_turnaround_hours, penalty_hours_per_batch, is_accepting_orders, version)
VALUES (gen_random_uuid(), 'b0000001-0000-4000-8000-000000000005', 'BW', 40, 6, 24, 4, true, 0)
ON CONFLICT (lab_id, process_type) DO UPDATE SET
  is_accepting_orders = true,
  base_turnaround_hours = EXCLUDED.base_turnaround_hours;

INSERT INTO bkg_lab_orders (id, order_code, customer_id, lab_id, status, fulfillment_in, fulfillment_out, negative_handling_policy, total_rolls, subtotal_vnd, delivery_fee_vnd, discount_vnd, total_amount_vnd, estimated_completion_at, created_at, version)
VALUES
('c0000001-0000-4000-8000-000000000001', 'LAB-20261124-001', 'a0000001-0000-4000-8000-000000000001', 'b0000001-0000-4000-8000-000000000001', 'COMPLETED', 'SELF_DROP_OFF', 'SELF_PICKUP_NEGATIVE', 'HOLD_30_DAYS', 2, 200000, 0, 0, 200000, now() - interval '3 days', now() - interval '5 days', 0),
('c0000001-0000-4000-8000-000000000002', 'LAB-20261127-012', 'a0000001-0000-4000-8000-000000000001', 'b0000001-0000-4000-8000-000000000002', 'IN_LAB_PROCESSING', 'PICKUP_DELIVERY', 'DIGITAL_ONLY', 'HOLD_30_DAYS', 1, 105000, 30000, 0, 135000, now() + interval '12 hours', now() - interval '14 hours', 0),
('c0000001-0000-4000-8000-000000000003', 'LAB-20261128-029', 'a0000001-0000-4000-8000-000000000001', 'b0000001-0000-4000-8000-000000000001', 'PAID_WAITING_FILM', 'SELF_DROP_OFF', 'DIGITAL_ONLY', 'HOLD_30_DAYS', 1, 90000, 0, 0, 90000, now() + interval '24 hours', now() - interval '2 hours', 0)
ON CONFLICT (id) DO UPDATE SET
  status = EXCLUDED.status,
  total_amount_vnd = EXCLUDED.total_amount_vnd;

INSERT INTO bkg_lab_order_items (id, order_id, service_package_id, film_stock_id, package_name_snapshot, film_format, process_type, scan_resolution, roll_quantity, unit_price_snapshot_vnd, push_pull_stops, special_instructions)
VALUES
('c1000001-0000-4000-8000-000000000001', 'c0000001-0000-4000-8000-000000000001', 'b1000001-0000-4000-8000-000000000002', (SELECT id FROM lab_film_stock_catalog WHERE code = 'KODAK_PORTRA_400'), 'Tráng & Scan màu 35mm Độ nét cao (Noritsu 4000px)', 'FMT_135', 'C41', 'HIGH_4000', 1, 90000, 0, 'Ưu tiên tông da dịu ấm, giữ chi tiết vùng mây'),
('c1000001-0000-4000-8000-000000000002', 'c0000001-0000-4000-8000-000000000001', 'b1000001-0000-4000-8000-000000000003', (SELECT id FROM lab_film_stock_catalog WHERE code = 'CINESTILL_800T'), 'Tráng phim điện ảnh ECN-2 & Tẩy lớp than Remjet', 'FMT_135', 'ECN2', 'HIGH_4000', 1, 110000, 0, 'Cuộn chụp phố đêm Quận 1'),
('c1000001-0000-4000-8000-000000000003', 'c0000001-0000-4000-8000-000000000002', 'b1000002-0000-4000-8000-000000000001', (SELECT id FROM lab_film_stock_catalog WHERE code = 'KODAK_VISION3_250D'), 'Tráng & Scan ECN-2 điện ảnh chuẩn Vision3 (4000px)', 'FMT_135', 'ECN2', 'HIGH_4000', 1, 105000, 1, 'Nhờ Push +1 stop vì mình đo sáng ở ISO 500'),
('c1000001-0000-4000-8000-000000000004', 'c0000001-0000-4000-8000-000000000003', 'b1000001-0000-4000-8000-000000000002', (SELECT id FROM lab_film_stock_catalog WHERE code = 'ILFORD_HP5_PLUS'), 'Tráng & Scan màu 35mm Độ nét cao (Noritsu 4000px)', 'FMT_135', 'C41', 'HIGH_4000', 1, 90000, 0, 'Chiều nay mình ghé trực tiếp quầy gửi cuộn phim')
ON CONFLICT (id) DO NOTHING;

INSERT INTO wfl_film_rolls (id, order_id, order_item_id, lab_id, customer_id, roll_code, qr_checkin_token_hash, film_format, process_type, scan_resolution, push_pull_stops, status, is_blank_roll, checked_in_at, sla_deadline_at, completed_at)
VALUES
('c2000001-0000-4000-8000-000000000001', 'c0000001-0000-4000-8000-000000000001', 'c1000001-0000-4000-8000-000000000001', 'b0000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000001', 'AH-ROLL-2026-001', 'qr_hash_roll_001_seed', 'FMT_135', 'C41', 'HIGH_4000', 0, 'COMPLETED', false, now() - interval '4 days', now() - interval '3 days', now() - interval '3 days'),
('c2000001-0000-4000-8000-000000000002', 'c0000001-0000-4000-8000-000000000001', 'c1000001-0000-4000-8000-000000000002', 'b0000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000001', 'AH-ROLL-2026-002', 'qr_hash_roll_002_seed', 'FMT_135', 'ECN2', 'HIGH_4000', 0, 'COMPLETED', false, now() - interval '4 days', now() - interval '3 days', now() - interval '3 days'),
('c2000001-0000-4000-8000-000000000003', 'c0000001-0000-4000-8000-000000000002', 'c1000001-0000-4000-8000-000000000003', 'b0000001-0000-4000-8000-000000000002', 'a0000001-0000-4000-8000-000000000001', 'AH-ROLL-2026-003', 'qr_hash_roll_003_seed', 'FMT_135', 'ECN2', 'HIGH_4000', 1, 'DEVELOPING', false, now() - interval '6 hours', now() + interval '12 hours', NULL),
('c2000001-0000-4000-8000-000000000004', 'c0000001-0000-4000-8000-000000000003', 'c1000001-0000-4000-8000-000000000004', 'b0000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000001', 'AH-ROLL-2026-004', 'qr_hash_roll_004_seed', 'FMT_135', 'C41', 'HIGH_4000', 0, 'AWAITING_CHECKIN', false, NULL, now() + interval '24 hours', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO lab_reviews (id, lab_id, customer_id, order_id, rating, comment, moderation_status)
VALUES
('b3000001-0000-4000-8000-000000000001', 'b0000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000001', 'c0000001-0000-4000-8000-000000000001', 5, 'Màu da cuộn Portra 400 scan trên Noritsu HS-1800 rất dịu và sạch bụi, trả ảnh đúng hẹn!', 'PUBLISHED')
ON CONFLICT (order_id) DO NOTHING;

INSERT INTO arc_albums (id, owner_user_id, title, description, visibility, version)
VALUES
('d0000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000001', 'Đà Lạt Mùa Sương 2026', 'Chuyến đi cuối thu chụp bằng Nikon FM2n và Kodak Portra 400.', 'PRIVATE', 0),
('d0000001-0000-4000-8000-000000000002', 'a0000001-0000-4000-8000-000000000001', 'Đêm Sài Gòn Neon', 'Thử nghiệm CineStill 800T dưới ánh đèn đường phố đêm Quận 1.', 'PUBLIC_COMMUNITY', 0)
ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, description = EXCLUDED.description;

INSERT INTO arc_rolls (id, owner_user_id, album_id, source_film_roll_id, source_order_id, source_lab_id, film_stock_id, roll_title, camera_model, lens_model, shot_iso, shot_date, process_type, scan_scanner_model, contact_sheet_s3_key, frame_count, total_size_bytes, raw_expires_at, version)
VALUES
('d1000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000001', 'd0000001-0000-4000-8000-000000000001', 'c2000001-0000-4000-8000-000000000001', 'c0000001-0000-4000-8000-000000000001', 'b0000001-0000-4000-8000-000000000001', (SELECT id FROM lab_film_stock_catalog WHERE code = 'KODAK_PORTRA_400'), 'Đà Lạt sương sớm — Kodak Portra 400', 'Nikon FM2n Chrome', 'Nikkor 50mm f/1.4 AI-S', 400, CURRENT_DATE - 7, 'C41', 'NORITSU_HS1800', 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000001/contact_sheet.jpg', 6, 726827, now() + interval '24 days', 0),
('d1000001-0000-4000-8000-000000000002', 'a0000001-0000-4000-8000-000000000001', 'd0000001-0000-4000-8000-000000000002', 'c2000001-0000-4000-8000-000000000002', 'c0000001-0000-4000-8000-000000000001', 'b0000001-0000-4000-8000-000000000001', (SELECT id FROM lab_film_stock_catalog WHERE code = 'CINESTILL_800T'), 'Phố đêm Quận 1 — CineStill 800T', 'Contax T2 Titanium', 'Carl Zeiss Sonnar 38mm f/2.8', 800, CURRENT_DATE - 5, 'ECN2', 'FRONTIER_SP3000', 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000002/contact_sheet.jpg', 4, 493024, now() + interval '24 days', 0)
ON CONFLICT (id) DO UPDATE SET
  contact_sheet_s3_key = EXCLUDED.contact_sheet_s3_key,
  frame_count = EXCLUDED.frame_count,
  total_size_bytes = EXCLUDED.total_size_bytes,
  raw_expires_at = EXCLUDED.raw_expires_at;

INSERT INTO arc_frames (id, archive_roll_id, owner_user_id, frame_number, s3_key_original, s3_key_web, s3_key_thumb, width_px, height_px, size_bytes, sha256_checksum, qc_status, qc_overall_score, exif_metadata, is_favorite, version)
VALUES ('d2000001-0000-4000-8000-000000000001', 'd1000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000001', 1, 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000001/frames/01_original.jpg', 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000001/frames/01_preview.jpg', 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000001/frames/01_thumb.jpg', 1200, 800, 122542, '05f1fcd061a750cd44a7687d7970fea33abb9621e7e4d71f117dc458e26e653a', 'GOOD', 88, '{"aperture":"f/2.8","shutterSpeed":"1/250s","notes":"Nắng sớm xuyên qua rừng thông hồ Tuyền Lâm"}'::jsonb, true, 0)
ON CONFLICT (id) DO UPDATE SET
  s3_key_original = EXCLUDED.s3_key_original,
  s3_key_web = EXCLUDED.s3_key_web,
  s3_key_thumb = EXCLUDED.s3_key_thumb,
  size_bytes = EXCLUDED.size_bytes,
  sha256_checksum = EXCLUDED.sha256_checksum;

INSERT INTO arc_frames (id, archive_roll_id, owner_user_id, frame_number, s3_key_original, s3_key_web, s3_key_thumb, width_px, height_px, size_bytes, sha256_checksum, qc_status, qc_overall_score, exif_metadata, is_favorite, version)
VALUES ('d2000001-0000-4000-8000-000000000002', 'd1000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000001', 2, 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000001/frames/02_original.jpg', 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000001/frames/02_preview.jpg', 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000001/frames/02_thumb.jpg', 1200, 800, 121040, 'b0e72c24f308447d9765f8590a13fc400218b5748be1f815e55309050d739b76', 'GOOD', 86, '{"aperture":"f/4","shutterSpeed":"1/250s","notes":"Mặt hồ phủ sương trắng lúc 6 giờ sáng"}'::jsonb, false, 0)
ON CONFLICT (id) DO UPDATE SET
  s3_key_original = EXCLUDED.s3_key_original,
  s3_key_web = EXCLUDED.s3_key_web,
  s3_key_thumb = EXCLUDED.s3_key_thumb,
  size_bytes = EXCLUDED.size_bytes,
  sha256_checksum = EXCLUDED.sha256_checksum;

INSERT INTO arc_frames (id, archive_roll_id, owner_user_id, frame_number, s3_key_original, s3_key_web, s3_key_thumb, width_px, height_px, size_bytes, sha256_checksum, qc_status, qc_overall_score, exif_metadata, is_favorite, version)
VALUES ('d2000001-0000-4000-8000-000000000003', 'd1000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000001', 3, 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000001/frames/03_original.jpg', 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000001/frames/03_preview.jpg', 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000001/frames/03_thumb.jpg', 1200, 800, 120589, '9caa72bad669f743bc98a72c53bf843eb9bf5ee22247d5da613cbe6cb23a78c9', 'LIGHT_LEAK', 84, '{"aperture":"f/2.8","shutterSpeed":"1/250s","notes":"Quán cà phê gỗ góc phố vắng, có vệt sáng ấm nhẹ"}'::jsonb, true, 0)
ON CONFLICT (id) DO UPDATE SET
  s3_key_original = EXCLUDED.s3_key_original,
  s3_key_web = EXCLUDED.s3_key_web,
  s3_key_thumb = EXCLUDED.s3_key_thumb,
  size_bytes = EXCLUDED.size_bytes,
  sha256_checksum = EXCLUDED.sha256_checksum;

INSERT INTO arc_frames (id, archive_roll_id, owner_user_id, frame_number, s3_key_original, s3_key_web, s3_key_thumb, width_px, height_px, size_bytes, sha256_checksum, qc_status, qc_overall_score, exif_metadata, is_favorite, version)
VALUES ('d2000001-0000-4000-8000-000000000004', 'd1000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000001', 4, 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000001/frames/04_original.jpg', 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000001/frames/04_preview.jpg', 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000001/frames/04_thumb.jpg', 1200, 800, 121129, '26cd453d8ab29529486507952513f65e1770c94b52377e75e25e71c0e90e3eea', 'GOOD', 82, '{"aperture":"f/4","shutterSpeed":"1/250s","notes":"Chiếc Vespa cổ dựng trước cửa tiệm bánh"}'::jsonb, false, 0)
ON CONFLICT (id) DO UPDATE SET
  s3_key_original = EXCLUDED.s3_key_original,
  s3_key_web = EXCLUDED.s3_key_web,
  s3_key_thumb = EXCLUDED.s3_key_thumb,
  size_bytes = EXCLUDED.size_bytes,
  sha256_checksum = EXCLUDED.sha256_checksum;

INSERT INTO arc_frames (id, archive_roll_id, owner_user_id, frame_number, s3_key_original, s3_key_web, s3_key_thumb, width_px, height_px, size_bytes, sha256_checksum, qc_status, qc_overall_score, exif_metadata, is_favorite, version)
VALUES ('d2000001-0000-4000-8000-000000000005', 'd1000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000001', 5, 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000001/frames/05_original.jpg', 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000001/frames/05_preview.jpg', 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000001/frames/05_thumb.jpg', 1200, 800, 120049, 'dc7c619fd7fc3ac10c850a60f2854b9d01d780f62d60904a26e36c4290e94f43', 'UNDEREXPOSED', 80, '{"aperture":"f/2.8","shutterSpeed":"1/250s","notes":"Cơn mưa phùn qua khung cửa sổ kính"}'::jsonb, false, 0)
ON CONFLICT (id) DO UPDATE SET
  s3_key_original = EXCLUDED.s3_key_original,
  s3_key_web = EXCLUDED.s3_key_web,
  s3_key_thumb = EXCLUDED.s3_key_thumb,
  size_bytes = EXCLUDED.size_bytes,
  sha256_checksum = EXCLUDED.sha256_checksum;

INSERT INTO arc_frames (id, archive_roll_id, owner_user_id, frame_number, s3_key_original, s3_key_web, s3_key_thumb, width_px, height_px, size_bytes, sha256_checksum, qc_status, qc_overall_score, exif_metadata, is_favorite, version)
VALUES ('d2000001-0000-4000-8000-000000000006', 'd1000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000001', 6, 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000001/frames/06_original.jpg', 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000001/frames/06_preview.jpg', 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000001/frames/06_thumb.jpg', 1200, 800, 121478, '8406e21718574ee87393692abce2ead325d9d3c871a487feb0b32179f39a2bc7', 'GOOD', 78, '{"aperture":"f/4","shutterSpeed":"1/250s","notes":"Hoàng hôn đồi thông nhìn từ phía tây"}'::jsonb, true, 0)
ON CONFLICT (id) DO UPDATE SET
  s3_key_original = EXCLUDED.s3_key_original,
  s3_key_web = EXCLUDED.s3_key_web,
  s3_key_thumb = EXCLUDED.s3_key_thumb,
  size_bytes = EXCLUDED.size_bytes,
  sha256_checksum = EXCLUDED.sha256_checksum;

INSERT INTO arc_frames (id, archive_roll_id, owner_user_id, frame_number, s3_key_original, s3_key_web, s3_key_thumb, width_px, height_px, size_bytes, sha256_checksum, qc_status, qc_overall_score, exif_metadata, is_favorite, version)
VALUES ('d2000002-0000-4000-8000-000000000001', 'd1000001-0000-4000-8000-000000000002', 'a0000001-0000-4000-8000-000000000001', 1, 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000002/frames/01_original.jpg', 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000002/frames/01_preview.jpg', 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000002/frames/01_thumb.jpg', 1200, 800, 125256, 'b97eb64c7c84b088869d1a9bb28bbcf26cc49d2c9db53d0e5721ae2e91befd25', 'GOOD', 86, '{"aperture":"f/2.8","shutterSpeed":"1/60s","notes":"Bảng hiệu neon phản chiếu trên mặt đường sau mưa"}'::jsonb, true, 0)
ON CONFLICT (id) DO UPDATE SET
  s3_key_original = EXCLUDED.s3_key_original,
  s3_key_web = EXCLUDED.s3_key_web,
  s3_key_thumb = EXCLUDED.s3_key_thumb,
  size_bytes = EXCLUDED.size_bytes,
  sha256_checksum = EXCLUDED.sha256_checksum;

INSERT INTO arc_frames (id, archive_roll_id, owner_user_id, frame_number, s3_key_original, s3_key_web, s3_key_thumb, width_px, height_px, size_bytes, sha256_checksum, qc_status, qc_overall_score, exif_metadata, is_favorite, version)
VALUES ('d2000002-0000-4000-8000-000000000002', 'd1000001-0000-4000-8000-000000000002', 'a0000001-0000-4000-8000-000000000001', 2, 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000002/frames/02_original.jpg', 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000002/frames/02_preview.jpg', 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000002/frames/02_thumb.jpg', 1200, 800, 124267, '689c38d27cee98179c8927cfc04ad8e14ed984029bc334e14efa0b27150c1cd4', 'GOOD', 83, '{"aperture":"f/2.8","shutterSpeed":"1/60s","notes":"Quán phở đêm góc ngã tư sáng ấm"}'::jsonb, false, 0)
ON CONFLICT (id) DO UPDATE SET
  s3_key_original = EXCLUDED.s3_key_original,
  s3_key_web = EXCLUDED.s3_key_web,
  s3_key_thumb = EXCLUDED.s3_key_thumb,
  size_bytes = EXCLUDED.size_bytes,
  sha256_checksum = EXCLUDED.sha256_checksum;

INSERT INTO arc_frames (id, archive_roll_id, owner_user_id, frame_number, s3_key_original, s3_key_web, s3_key_thumb, width_px, height_px, size_bytes, sha256_checksum, qc_status, qc_overall_score, exif_metadata, is_favorite, version)
VALUES ('d2000002-0000-4000-8000-000000000003', 'd1000001-0000-4000-8000-000000000002', 'a0000001-0000-4000-8000-000000000001', 3, 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000002/frames/03_original.jpg', 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000002/frames/03_preview.jpg', 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000002/frames/03_thumb.jpg', 1200, 800, 119238, 'a98f62aeb3b0e283397dbe27a6e976f9e1446e587d640fcd78daead75f3c926f', 'UNDEREXPOSED', 80, '{"aperture":"f/2.8","shutterSpeed":"1/60s","notes":"Cầu vượt ánh đèn vàng cao áp"}'::jsonb, false, 0)
ON CONFLICT (id) DO UPDATE SET
  s3_key_original = EXCLUDED.s3_key_original,
  s3_key_web = EXCLUDED.s3_key_web,
  s3_key_thumb = EXCLUDED.s3_key_thumb,
  size_bytes = EXCLUDED.size_bytes,
  sha256_checksum = EXCLUDED.sha256_checksum;

INSERT INTO arc_frames (id, archive_roll_id, owner_user_id, frame_number, s3_key_original, s3_key_web, s3_key_thumb, width_px, height_px, size_bytes, sha256_checksum, qc_status, qc_overall_score, exif_metadata, is_favorite, version)
VALUES ('d2000002-0000-4000-8000-000000000004', 'd1000001-0000-4000-8000-000000000002', 'a0000001-0000-4000-8000-000000000001', 4, 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000002/frames/04_original.jpg', 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000002/frames/04_preview.jpg', 'private/tenants/b0000001-0000-4000-8000-000000000001/orders/c0000001-0000-4000-8000-000000000001/rolls/c2000001-0000-4000-8000-000000000002/frames/04_thumb.jpg', 1200, 800, 124263, 'b414add0ac4e735661146b9ac4f6f8d31f1778e19f31e8492674062bfa708a4d', 'GOOD', 77, '{"aperture":"f/2.8","shutterSpeed":"1/4s","notes":"Vệt đèn xe phơi sáng 1/4s cầm tay"}'::jsonb, false, 0)
ON CONFLICT (id) DO UPDATE SET
  s3_key_original = EXCLUDED.s3_key_original,
  s3_key_web = EXCLUDED.s3_key_web,
  s3_key_thumb = EXCLUDED.s3_key_thumb,
  size_bytes = EXCLUDED.size_bytes,
  sha256_checksum = EXCLUDED.sha256_checksum;

INSERT INTO mkt_listings (id, seller_user_id, slug, title, description, category, brand, model_name, condition_grade, technical_specs, price_vnd, allow_price_offer, allow_swap, preferred_swap_items, province_code, district_code, status, expires_at, deleted_at, version)
VALUES ('e0000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000002', 'nikon-fm2n-chrome-nikkor-50mm-f14-ais', 'Nikon FM2n Chrome kèm ống kính Nikkor 50mm f/1.4 AI-S', 'Thân máy cơ huyền thoại Nikon FM2n bản màn trập tổ ong titan tốc độ tối đa 1/4000s, hoạt động hoàn toàn không phụ thuộc pin. Đo sáng LED +- chuẩn xác, mút chắn sáng mới thay tại tiệm uy tín. Đi kèm ống kính Nikkor 50mm f/1.4 AI-S kính trong veo, không mốc rễ, tặng kèm dây đeo da và cap trước zin.', 'CAMERA_BODY', 'Nikon', 'FM2n + Nikkor 50mm f/1.4 AI-S', 'NEAR_MINT', '{"shutterSpeedAccuracy":"Chuẩn từ 1s – 1/4000s (màn trập Titan)","lightMeterStatus":"Hoạt động nhạy, đèn LED +/- rõ nét","opticsCondition":"Kính trước sau trong sạch, không mốc rễ","lightSealCondition":"Đã thay mút chắn sáng mới, bao không lộ sáng","mountType":"Ngàm Nikon F (AI-S)"}'::jsonb, 8900000, true, true, 'Ưu tiên giao lưu Contax G1 hoặc Leica CL bù trừ hợp lý', '79', '760', 'PUBLISHED', now() + interval '30 days', NULL, 0)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  category = EXCLUDED.category,
  condition_grade = EXCLUDED.condition_grade,
  price_vnd = EXCLUDED.price_vnd,
  status = 'PUBLISHED',
  expires_at = now() + interval '30 days',
  deleted_at = NULL;

DELETE FROM mkt_listing_images WHERE listing_id = 'e0000001-0000-4000-8000-000000000001';

INSERT INTO mkt_listing_images (id, listing_id, s3_key, sort_order)
VALUES (gen_random_uuid(), 'e0000001-0000-4000-8000-000000000001', 'public/marketplace/e0000001-0000-4000-8000-000000000001/photo-1.jpg', 0);

INSERT INTO mkt_listing_images (id, listing_id, s3_key, sort_order)
VALUES (gen_random_uuid(), 'e0000001-0000-4000-8000-000000000001', 'public/marketplace/e0000001-0000-4000-8000-000000000001/photo-2.jpg', 1);

INSERT INTO mkt_listings (id, seller_user_id, slug, title, description, category, brand, model_name, condition_grade, technical_specs, price_vnd, allow_price_offer, allow_swap, preferred_swap_items, province_code, district_code, status, expires_at, deleted_at, version)
VALUES ('e0000001-0000-4000-8000-000000000002', 'a0000001-0000-4000-8000-000000000002', 'leica-m6-ttl-072-black-chrome-suu-tam', 'Leica M6 TTL 0.72 Black Chrome ngoại hình sưu tầm', 'Leica M6 TTL bản khung ngắm 0.72 cực kỳ dễ chụp với tiêu cự 35mm và 50mm. Điểm vàng điểm nét sáng rõ tương phản cao, đo sáng TTL chính xác tuyệt đối. Rèm trập vải phẳng đẹp, không rạn nứt. Giao dịch bảo vệ 72h để người mua test thực tế 1 cuộn phim.', 'CAMERA_BODY', 'Leica', 'M6 TTL 0.72', 'MINT', '{"shutterSpeedAccuracy":"Chuẩn từng nấc từ 1s – 1/1000s, B mượt","lightMeterStatus":"Đo sáng TTL chuẩn, LED báo đủ sáng sắc nét","opticsCondition":"Viewfinder 0.72 trong vắt, điểm vàng rõ","lightSealCondition":"Hoạt động kín sáng hoàn hảo","mountType":"Ngàm Leica M"}'::jsonb, 58500000, true, false, NULL, '79', '770', 'PUBLISHED', now() + interval '30 days', NULL, 0)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  category = EXCLUDED.category,
  condition_grade = EXCLUDED.condition_grade,
  price_vnd = EXCLUDED.price_vnd,
  status = 'PUBLISHED',
  expires_at = now() + interval '30 days',
  deleted_at = NULL;

DELETE FROM mkt_listing_images WHERE listing_id = 'e0000001-0000-4000-8000-000000000002';

INSERT INTO mkt_listing_images (id, listing_id, s3_key, sort_order)
VALUES (gen_random_uuid(), 'e0000001-0000-4000-8000-000000000002', 'public/marketplace/e0000001-0000-4000-8000-000000000002/photo-1.jpg', 0);

INSERT INTO mkt_listing_images (id, listing_id, s3_key, sort_order)
VALUES (gen_random_uuid(), 'e0000001-0000-4000-8000-000000000002', 'public/marketplace/e0000001-0000-4000-8000-000000000002/photo-2.jpg', 1);

INSERT INTO mkt_listings (id, seller_user_id, slug, title, description, category, brand, model_name, condition_grade, technical_specs, price_vnd, allow_price_offer, allow_swap, preferred_swap_items, province_code, district_code, status, expires_at, deleted_at, version)
VALUES ('e0000001-0000-4000-8000-000000000003', 'a0000001-0000-4000-8000-000000000002', 'contax-t2-titanium-silver-carl-zeiss-sonnar', 'Contax T2 Titanium Silver — Carl Zeiss Sonnar 38mm f/2.8', 'Máy du lịch cao cấp vỏ Titanium trứ danh với ống kính Carl Zeiss T* 38mm f/2.8 cho chất ảnh nổi khối và màu sắc đặc trưng. AF lấy nét mượt không rung màn, đèn flash đánh sáng đều không cháy tụ. Đã test qua 3 cuộn Portra 400 gần nhất.', 'CAMERA_BODY', 'Contax', 'T2 Titanium', 'EXCELLENT', '{"shutterSpeedAccuracy":"Auto & P-mode chuẩn xác, màn trập êm","lightMeterStatus":"Đo sáng chuẩn trong cả điều kiện ngược sáng","opticsCondition":"Thấu kính Zeiss T* sạch đẹp, không trầy coat","lightSealCondition":"Mút chắn sáng nguyên bản còn rất tốt","mountType":"Ống kính liền 38mm f/2.8"}'::jsonb, 23500000, true, true, 'Nhận giao lưu Ricoh GR1v hoặc Nikon 35Ti', '01', '002', 'PUBLISHED', now() + interval '30 days', NULL, 0)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  category = EXCLUDED.category,
  condition_grade = EXCLUDED.condition_grade,
  price_vnd = EXCLUDED.price_vnd,
  status = 'PUBLISHED',
  expires_at = now() + interval '30 days',
  deleted_at = NULL;

DELETE FROM mkt_listing_images WHERE listing_id = 'e0000001-0000-4000-8000-000000000003';

INSERT INTO mkt_listing_images (id, listing_id, s3_key, sort_order)
VALUES (gen_random_uuid(), 'e0000001-0000-4000-8000-000000000003', 'public/marketplace/e0000001-0000-4000-8000-000000000003/photo-1.jpg', 0);

INSERT INTO mkt_listings (id, seller_user_id, slug, title, description, category, brand, model_name, condition_grade, technical_specs, price_vnd, allow_price_offer, allow_swap, preferred_swap_items, province_code, district_code, status, expires_at, deleted_at, version)
VALUES ('e0000001-0000-4000-8000-000000000004', 'a0000001-0000-4000-8000-000000000002', 'rolleiflex-35f-carl-zeiss-planar-120-tlr', 'Rolleiflex 3.5F Carl Zeiss Planar 75mm f/3.5 (Khổ trung 120)', 'Huyền thoại máy hai mắt TLR khổ vuông 6x6cm, trang bị kính Carl Zeiss Planar cho độ nét và chuyển sắc vùng tối tuyệt hảo. Mới được lau dầu căn chỉnh tốc độ chậm (CLA) cuối năm 2025, màn trập Synchro-Compur êm ái ở cả tốc 1s và 1/2s.', 'CAMERA_BODY', 'Rollei', 'Rolleiflex 3.5F Planar', 'EXCELLENT', '{"shutterSpeedAccuracy":"Mới CLA toàn bộ tốc từ 1s – 1/500s","lightMeterStatus":"Đo sáng Selenium còn phản hồi theo nắng","opticsCondition":"Viewing & Taking lens sạch sẽ, kính sáng trong","lightSealCondition":"Buồng phim khổ 120 kín sáng tuyệt đối","mountType":"Khổ phim 120 (6x6cm)"}'::jsonb, 34200000, true, true, 'Giao lưu Hasselblad 500C/M hoặc Mamiya 7', '79', '760', 'PUBLISHED', now() + interval '30 days', NULL, 0)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  category = EXCLUDED.category,
  condition_grade = EXCLUDED.condition_grade,
  price_vnd = EXCLUDED.price_vnd,
  status = 'PUBLISHED',
  expires_at = now() + interval '30 days',
  deleted_at = NULL;

DELETE FROM mkt_listing_images WHERE listing_id = 'e0000001-0000-4000-8000-000000000004';

INSERT INTO mkt_listing_images (id, listing_id, s3_key, sort_order)
VALUES (gen_random_uuid(), 'e0000001-0000-4000-8000-000000000004', 'public/marketplace/e0000001-0000-4000-8000-000000000004/photo-1.jpg', 0);

INSERT INTO mkt_listings (id, seller_user_id, slug, title, description, category, brand, model_name, condition_grade, technical_specs, price_vnd, allow_price_offer, allow_swap, preferred_swap_items, province_code, district_code, status, expires_at, deleted_at, version)
VALUES ('e0000001-0000-4000-8000-000000000005', 'a0000001-0000-4000-8000-000000000002', 'carl-zeiss-planar-50mm-f14-t-ngam-cy', 'Ống kính Carl Zeiss Planar T* 50mm f/1.4 ngàm C/Y', 'Ống kính tiêu chuẩn nổi tiếng của Contax/Yashica, nổi bật với lớp phủ T* chống lóa cực tốt và bokeh kem mịn. Vòng nét trơn tru, lá khẩu nảy tanh tách không dính dầu. Tặng kèm filter UV và ngàm chuyển cho bạn nào muốn thử.', 'LENS', 'Carl Zeiss', 'Planar T* 50mm f/1.4', 'NEAR_MINT', '{"shutterSpeedAccuracy":"Vòng khẩu nảy chuẩn từng half-stop f/1.4 – f/16","lightMeterStatus":"Hỗ trợ báo khẩu MMJ cho Contax RTS/Aria","opticsCondition":"Không mốc rễ, không mù, coat tím T* nguyên vẹn","lightSealCondition":"Đủ cap trước sau zin Contax","mountType":"Ngàm Contax/Yashica (C/Y)"}'::jsonb, 7400000, true, false, NULL, '01', '001', 'PUBLISHED', now() + interval '30 days', NULL, 0)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  category = EXCLUDED.category,
  condition_grade = EXCLUDED.condition_grade,
  price_vnd = EXCLUDED.price_vnd,
  status = 'PUBLISHED',
  expires_at = now() + interval '30 days',
  deleted_at = NULL;

DELETE FROM mkt_listing_images WHERE listing_id = 'e0000001-0000-4000-8000-000000000005';

INSERT INTO mkt_listing_images (id, listing_id, s3_key, sort_order)
VALUES (gen_random_uuid(), 'e0000001-0000-4000-8000-000000000005', 'public/marketplace/e0000001-0000-4000-8000-000000000005/photo-1.jpg', 0);

INSERT INTO mkt_listings (id, seller_user_id, slug, title, description, category, brand, model_name, condition_grade, technical_specs, price_vnd, allow_price_offer, allow_swap, preferred_swap_items, province_code, district_code, status, expires_at, deleted_at, version)
VALUES ('e0000001-0000-4000-8000-000000000006', 'a0000001-0000-4000-8000-000000000002', 'combo-5-cuon-kodak-portra-400-35mm-date-xa', 'Combo hộp 5 cuộn Kodak Portra 400 (35mm, 36 kiểu, Date 2027)', 'Hàng mới về bảo quản tủ mát chuyên dụng từ lúc nhập kho. Hộp nguyên seal 5 cuộn Kodak Portra 400 định dạng 135 (36 kiểu), hạn sử dụng tháng 09/2027. Tông da ấm mượt, latitude cực rộng, rất dễ chụp cả khi thừa sáng 1–2 stop.', 'FILM_ROLL', 'Kodak', 'Portra 400 (5-Pack 135)', 'MINT', '{"shutterSpeedAccuracy":"Date sản xuất mới: HSD 09/2027","lightMeterStatus":"Bảo quản lạnh 12°C liên tục","opticsCondition":"Nguyên hộp 5 cuộn chính hãng Kodak","lightSealCondition":"Quy trình tráng màu C-41 phổ thông","mountType":"Khổ phim 35mm (36 kiểu/cuộn)"}'::jsonb, 1850000, false, false, NULL, '79', '765', 'PUBLISHED', now() + interval '30 days', NULL, 0)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  category = EXCLUDED.category,
  condition_grade = EXCLUDED.condition_grade,
  price_vnd = EXCLUDED.price_vnd,
  status = 'PUBLISHED',
  expires_at = now() + interval '30 days',
  deleted_at = NULL;

DELETE FROM mkt_listing_images WHERE listing_id = 'e0000001-0000-4000-8000-000000000006';

INSERT INTO mkt_listing_images (id, listing_id, s3_key, sort_order)
VALUES (gen_random_uuid(), 'e0000001-0000-4000-8000-000000000006', 'public/marketplace/e0000001-0000-4000-8000-000000000006/photo-1.jpg', 0);

INSERT INTO mkt_listings (id, seller_user_id, slug, title, description, category, brand, model_name, condition_grade, technical_specs, price_vnd, allow_price_offer, allow_swap, preferred_swap_items, province_code, district_code, status, expires_at, deleted_at, version)
VALUES ('e0000001-0000-4000-8000-000000000007', 'a0000001-0000-4000-8000-000000000002', 'den-flash-contax-tla-200-bac-kem-bao-da', 'Đèn Flash rời Contax TLA 200 màu bạc kèm bao da zin', 'Đèn flash nhỏ gọn đồng bộ tuyệt vời cho dòng Contax G1/G2 và các máy ảnh có hot-shoe chuẩn. Hồi đèn nhanh, hỗ trợ đánh TTL và chỉnh zoom đầu đèn 28/35/45/90mm. Kèm bao da zin Contax còn đẹp.', 'FLASH_ACCESSORY', 'Contax', 'TLA 200 Silver', 'USER_GOOD', '{"shutterSpeedAccuracy":"Hồi đèn 4 giây với 2 viên CR2 mới","lightMeterStatus":"Hỗ trợ TTL và Manual chuẩn","opticsCondition":"Chóa đèn trắng sáng không ố vàng","lightSealCondition":"Ngàm hot-shoe chắc chắn","mountType":"Hot-shoe Contax G / Universal"}'::jsonb, 3900000, true, false, NULL, '48', '492', 'PUBLISHED', now() + interval '30 days', NULL, 0)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  category = EXCLUDED.category,
  condition_grade = EXCLUDED.condition_grade,
  price_vnd = EXCLUDED.price_vnd,
  status = 'PUBLISHED',
  expires_at = now() + interval '30 days',
  deleted_at = NULL;

DELETE FROM mkt_listing_images WHERE listing_id = 'e0000001-0000-4000-8000-000000000007';

INSERT INTO mkt_listing_images (id, listing_id, s3_key, sort_order)
VALUES (gen_random_uuid(), 'e0000001-0000-4000-8000-000000000007', 'public/marketplace/e0000001-0000-4000-8000-000000000007/photo-1.jpg', 0);

INSERT INTO mkt_listings (id, seller_user_id, slug, title, description, category, brand, model_name, condition_grade, technical_specs, price_vnd, allow_price_offer, allow_swap, preferred_swap_items, province_code, district_code, status, expires_at, deleted_at, version)
VALUES ('e0000001-0000-4000-8000-000000000008', 'a0000001-0000-4000-8000-000000000002', 'bo-binh-trang-phim-paterson-super-system-4-2-reel', 'Bộ bình tráng phim buồng tối Paterson Super System 4 (2 Reel)', 'Bộ tank tráng phim tại nhà chuẩn mực của Anh Quốc, chứa được 2 cuộn 35mm hoặc 1 cuộn 120 cùng lúc. Đi kèm đủ 2 reel xoắn tự động, que khuấy và nắp đậy kín sáng hoàn hảo. Phù hợp cho các bạn tự học tráng đen trắng D-76 / Rodinal.', 'DARKROOM_GEAR', 'Paterson', 'Super System 4 (PTP115)', 'EXCELLENT', '{"shutterSpeedAccuracy":"Dung tích 600ml cho tối đa 2 cuộn 135","lightMeterStatus":"Reel xoắn trơn mượt không kẹt phim","opticsCondition":"Nhựa dày sạch sẽ không bám cặn hóa chất","lightSealCondition":"Nắp cao su kín nước khi lắc đảo trộn","mountType":"Hỗ trợ khổ 35mm & 120"}'::jsonb, 780000, true, true, 'Đổi lấy 2 cuộn Ilford HP5 Plus hoặc Kodak Tri-X 400', '79', '760', 'PUBLISHED', now() + interval '30 days', NULL, 0)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  category = EXCLUDED.category,
  condition_grade = EXCLUDED.condition_grade,
  price_vnd = EXCLUDED.price_vnd,
  status = 'PUBLISHED',
  expires_at = now() + interval '30 days',
  deleted_at = NULL;

DELETE FROM mkt_listing_images WHERE listing_id = 'e0000001-0000-4000-8000-000000000008';

INSERT INTO mkt_listing_images (id, listing_id, s3_key, sort_order)
VALUES (gen_random_uuid(), 'e0000001-0000-4000-8000-000000000008', 'public/marketplace/e0000001-0000-4000-8000-000000000008/photo-1.jpg', 0);

INSERT INTO mkt_listings (id, seller_user_id, slug, title, description, category, brand, model_name, condition_grade, technical_specs, price_vnd, allow_price_offer, allow_swap, preferred_swap_items, province_code, district_code, status, expires_at, deleted_at, version)
VALUES ('e0000001-0000-4000-8000-000000000009', 'a0000001-0000-4000-8000-000000000001', 'pentax-k1000-smc-pentax-m-50mm-f17-cua-gia-huy', 'Pentax K1000 SE kèm ống kính SMC Pentax-M 50mm f/1.7', 'Máy SLR cơ hoàn toàn cho người mới chụp phim, ngoại hình sạch đẹp bọc da nâu SE hiếm gặp. Cơ tốc hoạt động ổn định, đo sáng kim chuẩn, ống kính 50mm f/1.7 sắc nét ngay tại khẩu lớn nhất. Giao dịch bảo vệ 72h tại TP.HCM.', 'CAMERA_BODY', 'Pentax', 'K1000 SE', 'EXCELLENT', '{"shutterSpeedAccuracy":"Hoạt động ổn định từ 1s – 1/1000s","lightMeterStatus":"Kim đo sáng phản hồi tốt","opticsCondition":"SMC 50mm f/1.7 trong sạch không mốc","lightSealCondition":"Mút chắn sáng mới, không lọt sáng","mountType":"Ngàm Pentax K"}'::jsonb, 4200000, true, true, 'Muốn đổi lên Olympus OM-1 hoặc Minolta X-700', '79', '760', 'PUBLISHED', now() + interval '30 days', NULL, 0)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  category = EXCLUDED.category,
  condition_grade = EXCLUDED.condition_grade,
  price_vnd = EXCLUDED.price_vnd,
  status = 'PUBLISHED',
  expires_at = now() + interval '30 days',
  deleted_at = NULL;

DELETE FROM mkt_listing_images WHERE listing_id = 'e0000001-0000-4000-8000-000000000009';

INSERT INTO mkt_listing_images (id, listing_id, s3_key, sort_order)
VALUES (gen_random_uuid(), 'e0000001-0000-4000-8000-000000000009', 'public/marketplace/e0000001-0000-4000-8000-000000000009/photo-1.jpg', 0);

INSERT INTO mkt_offers (id, listing_id, buyer_user_id, seller_user_id, offer_type, offered_price_vnd, swap_item_description, status, expires_at, created_at, version)
VALUES
('e1000001-0000-4000-8000-000000000001', 'e0000001-0000-4000-8000-000000000009', 'a0000001-0000-4000-8000-000000000002', 'a0000001-0000-4000-8000-000000000001', 'PRICE', 3900000, NULL, 'PENDING', now() + interval '48 hours', now() - interval '2 hours', 0),
('e1000001-0000-4000-8000-000000000002', 'e0000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000002', 'PRICE', 8400000, NULL, 'PENDING', now() + interval '48 hours', now() - interval '6 hours', 0)
ON CONFLICT (id) DO UPDATE SET status = 'PENDING', expires_at = now() + interval '48 hours';

INSERT INTO mkt_orders (id, order_code, buyer_user_id, seller_user_id, accepted_offer_id, order_type, item_total_vnd, shipping_fee_vnd, total_payable_vnd, status, inspection_deadline_at, created_at, version)
VALUES
('e2000001-0000-4000-8000-000000000001', 'MKT-20261127-108', 'a0000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000002', NULL, 'STANDARD_PURCHASE', 3900000, 35000, 3935000, 'DELIVERED_INSPECTING', now() + interval '56 hours', now() - interval '16 hours', 0),
('e2000001-0000-4000-8000-000000000002', 'MKT-20261115-042', 'a0000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000002', NULL, 'STANDARD_PURCHASE', 1850000, 35000, 1885000, 'COMPLETED', now() - interval '8 days', now() - interval '12 days', 0)
ON CONFLICT (id) DO UPDATE SET
  status = EXCLUDED.status,
  inspection_deadline_at = EXCLUDED.inspection_deadline_at;

DELETE FROM mkt_order_items WHERE market_order_id IN ('e2000001-0000-4000-8000-000000000001', 'e2000001-0000-4000-8000-000000000002');
INSERT INTO mkt_order_items (id, market_order_id, listing_id, title_snapshot, agreed_price_vnd)
VALUES
(gen_random_uuid(), 'e2000001-0000-4000-8000-000000000001', 'e0000001-0000-4000-8000-000000000007', 'Đèn Flash rời Contax TLA 200 màu bạc kèm bao da zin', 3900000),
(gen_random_uuid(), 'e2000001-0000-4000-8000-000000000002', 'e0000001-0000-4000-8000-000000000006', 'Combo hộp 5 cuộn Kodak Portra 400 (35mm, 36 kiểu, Date 2027)', 1850000);

INSERT INTO mkt_seller_reviews (id, market_order_id, reviewer_user_id, seller_user_id, rating, item_as_described, comment)
VALUES ('e3000001-0000-4000-8000-000000000001', 'e2000001-0000-4000-8000-000000000002', 'a0000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000002', 5, true, 'Hộp phim date xa đúng mô tả, đóng gói xốp cẩn thận giao nhanh trong buổi chiều.')
ON CONFLICT (market_order_id) DO NOTHING;

INSERT INTO pay_wallets (id, owner_user_id, wallet_type, available_balance_vnd, locked_balance_vnd, currency, version)
VALUES
('a5000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000001', 'USER_WALLET', 3500000.00, 0.00, 'VND', 0),
('a5000001-0000-4000-8000-000000000002', 'a0000001-0000-4000-8000-000000000002', 'USER_WALLET', 12450000.00, 0.00, 'VND', 0),
('a5000001-0000-4000-8000-000000000003', 'a0000001-0000-4000-8000-000000000003', 'LAB_WALLET', 8600000.00, 0.00, 'VND', 0),
('a5000001-0000-4000-8000-000000000004', 'a0000001-0000-4000-8000-000000000004', 'USER_WALLET', 1800000.00, 0.00, 'VND', 0),
('a5000001-0000-4000-8000-000000000005', 'a0000001-0000-4000-8000-000000000005', 'USER_WALLET', 0.00, 0.00, 'VND', 0)
ON CONFLICT (owner_user_id) DO UPDATE SET
  available_balance_vnd = EXCLUDED.available_balance_vnd,
  locked_balance_vnd = EXCLUDED.locked_balance_vnd;

INSERT INTO pay_transactions (id, txn_code, payer_user_id, payment_purpose, reference_id, gateway_provider, gateway_txn_no, amount_vnd, status, expires_at, paid_at, version)
VALUES
('a6000001-0000-4000-8000-000000000001', 'TXN-MKT-20261127-108', 'a0000001-0000-4000-8000-000000000001', 'MARKETPLACE_ORDER', 'e2000001-0000-4000-8000-000000000001', 'INTERNAL_WALLET', 'INT-108', 3935000.00, 'SUCCEEDED', now() - interval '15 hours', now() - interval '16 hours', 0),
('a6000001-0000-4000-8000-000000000002', 'TXN-MKT-20261115-042', 'a0000001-0000-4000-8000-000000000001', 'MARKETPLACE_ORDER', 'e2000001-0000-4000-8000-000000000002', 'VNPAY', 'VNP14599812', 1885000.00, 'SUCCEEDED', now() - interval '11 days', now() - interval '12 days', 0),
('a6000001-0000-4000-8000-000000000003', 'TXN-LAB-20261124-001', 'a0000001-0000-4000-8000-000000000001', 'LAB_ORDER', 'c0000001-0000-4000-8000-000000000001', 'INTERNAL_WALLET', 'INT-001', 200000.00, 'SUCCEEDED', now() - interval '4 days', now() - interval '5 days', 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO pay_escrow_holds (id, payment_txn_id, reference_type, reference_id, payer_user_id, payee_user_id, gross_amount_vnd, refunded_amount_vnd, commission_fee_vnd, net_payout_amount_vnd, status, auto_release_at, settled_at, version)
VALUES
('a7000001-0000-4000-8000-000000000001', 'a6000001-0000-4000-8000-000000000001', 'MARKETPLACE_ORDER', 'e2000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000002', 3935000.00, 0.00, 195000.00, 3740000.00, 'HELD', now() + interval '56 hours', NULL, 0),
('a7000001-0000-4000-8000-000000000002', 'a6000001-0000-4000-8000-000000000002', 'MARKETPLACE_ORDER', 'e2000001-0000-4000-8000-000000000002', 'a0000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000002', 1885000.00, 0.00, 92500.00, 1792500.00, 'RELEASED_TO_PAYEE', now() - interval '8 days', now() - interval '9 days', 0)
ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, auto_release_at = EXCLUDED.auto_release_at;

DELETE FROM pay_wallet_ledger_entries WHERE wallet_id = 'a5000001-0000-4000-8000-000000000001';
INSERT INTO pay_wallet_ledger_entries (id, journal_group_id, wallet_id, payment_txn_id, entry_direction, entry_type, amount_vnd, balance_after_vnd, reference_type, reference_id, created_at)
VALUES
(gen_random_uuid(), 'a8000001-0000-4000-8000-000000000001', 'a5000001-0000-4000-8000-000000000001', 'a6000001-0000-4000-8000-000000000003', 'CREDIT', 'BLANK_ROLL_REFUND', 45000.00, 7435000.00, 'LAB_ORDER', 'c0000001-0000-4000-8000-000000000001', now() - interval '4 days'),
(gen_random_uuid(), 'a8000001-0000-4000-8000-000000000002', 'a5000001-0000-4000-8000-000000000001', 'a6000001-0000-4000-8000-000000000001', 'DEBIT', 'ESCROW_IN', 3935000.00, 3500000.00, 'MARKETPLACE_ORDER', 'e2000001-0000-4000-8000-000000000001', now() - interval '16 hours'),
(gen_random_uuid(), 'a8000001-0000-4000-8000-000000000003', 'a5000001-0000-4000-8000-000000000001', NULL, 'CREDIT', 'ESCROW_RELEASE', 1500000.00, 3500000.00, 'MARKETPLACE_ORDER', 'e2000001-0000-4000-8000-000000000002', now() - interval '2 hours');

INSERT INTO msg_conversations (id, context_type, context_reference_id, last_message_at, version)
VALUES
('f0000001-0000-4000-8000-000000000001', 'MARKET_LISTING', 'e0000001-0000-4000-8000-000000000009', now() - interval '25 minutes', 0),
('f0000001-0000-4000-8000-000000000002', 'LAB_ORDER', 'c0000001-0000-4000-8000-000000000002', now() - interval '2 hours', 0)
ON CONFLICT (id) DO UPDATE SET last_message_at = EXCLUDED.last_message_at;

INSERT INTO msg_participants (id, conversation_id, user_id, last_read_at, unread_count)
VALUES
(gen_random_uuid(), 'f0000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000001', now() - interval '3 hours', 2),
(gen_random_uuid(), 'f0000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000002', now() - interval '20 minutes', 0),
(gen_random_uuid(), 'f0000001-0000-4000-8000-000000000002', 'a0000001-0000-4000-8000-000000000001', now() - interval '1 hour', 0),
(gen_random_uuid(), 'f0000001-0000-4000-8000-000000000002', 'a0000001-0000-4000-8000-000000000003', now() - interval '2 hours', 0)
ON CONFLICT (conversation_id, user_id) DO NOTHING;

DELETE FROM msg_messages WHERE conversation_id IN ('f0000001-0000-4000-8000-000000000001', 'f0000001-0000-4000-8000-000000000002');
INSERT INTO msg_messages (id, conversation_id, sender_user_id, message_type, content, metadata_payload, created_at)
VALUES
('f9000001-0000-4000-8000-000000000001', 'f0000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000002', 'TEXT', 'Chào Gia Huy, mình thấy chiếc Pentax K1000 SE của bạn còn mới quá. Bạn có nhận thương lượng nhẹ qua giao dịch 72h không ạ?', '{"contextTitleSnapshot":"Pentax K1000 SE kèm SMC Pentax-M 50mm f/1.7"}'::jsonb, now() - interval '2 hours'),
('f9000001-0000-4000-8000-000000000002', 'f0000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000002', 'OFFER_CARD', 'Mình gửi đề nghị mua thiện chí cho chiếc Pentax K1000 SE nhé.', '{"offerId":"e1000001-0000-4000-8000-000000000001","listingId":"e0000001-0000-4000-8000-000000000009","offerType":"PRICE","offeredPriceVnd":3900000,"offerStatus":"PENDING"}'::jsonb, now() - interval '25 minutes'),
('f9000001-0000-4000-8000-000000000003', 'f0000001-0000-4000-8000-000000000002', 'a0000001-0000-4000-8000-000000000001', 'TEXT', 'Chào tiệm, cuộn Kodak Vision3 250D hôm qua mình đánh dấu Push +1 stop, nhờ kỹ thuật viên lưu ý giúp mình nha.', '{"contextTitleSnapshot":"Đơn LAB-20261127-012 — Buồng Tối Sài Gòn"}'::jsonb, now() - interval '4 hours'),
('f9000001-0000-4000-8000-000000000004', 'f0000001-0000-4000-8000-000000000002', 'a0000001-0000-4000-8000-000000000003', 'TEXT', 'Dạ tiệm đã ghi chú Push +1 trên tem cuộn phim AH-ROLL-2026-003 rồi ạ, đang tiến hành tẩy remjet và tráng ECN-2 trong chiều nay!', '{}'::jsonb, now() - interval '2 hours');

INSERT INTO com_expert_articles (id, author_expert_id, slug, title, content_markdown, category, status, approved_for_rag, deleted_at, created_at, version)
VALUES
('f1000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000004', 'bi-quyet-do-sang-vung-toi-cho-kodak-portra-400', 'Bí quyết đo sáng vùng tối khi chụp Kodak Portra 400', E'## Tại sao Portra 400 thích dư sáng nhẹ?

Phim âm bản màu **Kodak Portra 400** có biên độ ghi nhận vùng sáng (highlight latitude) rất rộng, lên đến hơn 4–5 stop trên mức chuẩn, nhưng nếu thiếu sáng quá 2 stop vùng tối sẽ dễ bị bệt xanh và nổi hạt thô.

### 3 nguyên tắc vàng ngoài hiện trường

1. **Đo sáng vào vùng da hoặc bóng râm**: Nếu chụp chân dung ngược nắng, hãy đặt máy chế độ đo sáng điểm hoặc tiến sát đo trực tiếp vào phần bóng mặt.
2. **Cân nhắc set ISO ở 200 hoặc 320**: Đánh lừa máy ảnh dư sáng +2/3 stop sẽ cho tông da hồng hào và mịn màng khi scan trên máy Noritsu HS-1800.
3. **Không cần đẩy Push khi tráng C-41 bình thường**: Cứ báo phòng lab tráng chuẩn C-41 như bình thường để giữ đúng tương phản dịu mắt.', 'FILM_REVIEW', 'PUBLISHED', true, NULL, now() - interval '3 days', 0),
('f1000001-0000-4000-8000-000000000002', 'a0000001-0000-4000-8000-000000000004', 'push-va-pull-phim-trong-buong-toi-khi-nao-nen-dung', 'Kỹ thuật Push & Pull phim trong buồng tối: Khi nào nên áp dụng?', E'## Hiểu đúng về Push và Pull

**Push phim** là việc bạn chụp cuộn phim ở mức ISO cao hơn định mức (ví dụ chụp Ilford HP5 400 ở ISO 1600) rồi yêu cầu phòng lab **kéo dài thời gian ngâm thuốc tráng hiện**. Kết quả là ảnh cứu được tốc độ màn trập trong bóng tối nhưng hạt nổi rõ và độ tương phản gắt hơn.

### Lưu ý khi gửi Lab

- Luôn ghi rõ **Push +1** hoặc **+2 stop** ngay khi tạo đơn đặt lịch trên AnalogHub để kỹ thuật viên tách mẻ tráng thủ công.
- Không trộn lẫn hai mức ISO trong cùng một cuộn phim nếu bạn muốn kết quả đồng đều từ đầu tới cuối cuộn.', 'DARKROOM_TECHNIQUE', 'PUBLISHED', true, NULL, now() - interval '6 days', 0),
('f1000001-0000-4000-8000-000000000003', 'a0000001-0000-4000-8000-000000000004', 'checklist-5-buoc-kiem-tra-may-anh-phim-co-truoc-khi-mua', 'Checklist 5 bước kiểm tra máy ảnh phim cơ trước khi chốt giao dịch', E'## Tận dụng tốt 72 giờ kiểm tra máy

Khi mua máy ảnh phim qua Chợ C2C AnalogHub, tiền thanh toán được giữ bảo vệ trong **72 giờ** kể từ lúc nhận hàng. Hãy kiểm tra tuần tự 5 hạng mục sau:

1. **Nghe tiếng cơ tốc chậm (1s, 1/2s, 1/4s)**: Các tốc chậm thường dễ bị kẹt dầu mỡ nhất.
2. **Soi mút chắn sáng & bọt xốp gương lật**: Kiểm tra khe nắp lưng xem mút có bị mủn dính tay hay không.
3. **Thử kim đo sáng ở 2 vùng sáng - tối**: Đảm bảo cảm biến CdS/Silicon phản hồi nhạy.
4. **Rọi đèn pin qua ống kính**: Phân biệt bụi nhẹ thông thường với rễ tre hoặc mù kính.
5. **Chụp thử ngay 1 cuộn phim giá mềm (Kodak Gold / Fuji C200)** và gửi tráng lấy nhanh.', 'CAMERA_REPAIR', 'PUBLISHED', true, NULL, now() - interval '9 days', 0),
('f1000001-0000-4000-8000-000000000004', 'a0000001-0000-4000-8000-000000000004', 'huong-dan-chon-cuon-phim-dau-tien-cho-nguoi-moi', 'Cẩm nang chọn cuộn phim đầu tiên cho người mới làm quen máy cơ', E'## Nên bắt đầu từ dòng phim nào?

Nếu bạn mới cầm trên tay chiếc máy SLR đầu tiên như Pentax K1000 hay Nikon FM2n, hãy chọn các dòng phim cân bằng tốt giữa chi phí và độ ổn định màu sắc:

- **Ban ngày trời nắng**: Kodak Gold 200 hoặc Fujicolor C200 cho màu ấm áp dễ nhìn.
- **Chụp trong nhà, trời râm**: Kodak UltraMax 400 hoặc Portra 400 để không bị rung tay do thiếu tốc.
- **Tập làm quen bố cục ánh sáng**: Ilford HP5 Plus 400 (Đen trắng) giúp bạn tập trung vào hình khối và độ tương phản.', 'BEGINNER_GUIDE', 'PUBLISHED', true, NULL, now() - interval '12 days', 0)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  content_markdown = EXCLUDED.content_markdown,
  category = EXCLUDED.category,
  status = 'PUBLISHED',
  approved_for_rag = true;

INSERT INTO com_discussion_posts (id, author_user_id, post_type, title, body_markdown, attached_archive_frame_id, accepted_answer_comment_id, moderation_status, deleted_at, created_at, version)
VALUES
('f2000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000001', 'QUESTION_QA', 'Cuộn Portra 400 của mình bị vệt sáng cam dọc cạnh trái khung hình là do đâu?', 'Mình vừa nhận ảnh cuộn Đà Lạt từ Lab, tấm #03 bị một vệt sáng cam chạy dọc cạnh trái dù các tấm khác bình thường. Mọi người cho mình hỏi đây là do hở mút chắn sáng nắp lưng hay lỗi lúc vào phim ạ?', NULL, NULL, 'APPROVED', NULL, now() - interval '1 day', 0),
('f2000001-0000-4000-8000-000000000002', 'a0000001-0000-4000-8000-000000000002', 'QUESTION_QA', 'Có nên mua ống kính bị vài đốm rễ tre rìa kính để chụp phong cảnh không?', 'Mình đang ngắm một chiếc 35mm f/2 có vài sợi rễ tre nhỏ ở mép ngoài thấu kính trước. Không biết khi khép khẩu f/8 thì có ảnh hưởng rõ lên ảnh phim không?', NULL, 'f3000001-0000-4000-8000-000000000001', 'APPROVED', NULL, now() - interval '4 days', 0),
('f2000001-0000-4000-8000-000000000003', 'a0000001-0000-4000-8000-000000000001', 'PHOTO_SHOWCASE', 'Góc Đà Lạt sương sớm qua ống kính Nikkor 50mm f/1.4 & Portra 400', 'Sáng sớm 6h ở hồ Tuyền Lâm sương dày đặc, mình đo sáng vào tán cây và chụp ở tốc 1/250s f/2.8. Cảm ơn Nắng Film Lab đã giữ tông màu dịu mắt rất ưng ý!', 'd2000001-0000-4000-8000-000000000001', NULL, 'APPROVED', NULL, now() - interval '2 days', 0),
('f2000001-0000-4000-8000-000000000004', 'a0000001-0000-4000-8000-000000000004', 'DISCUSSION', 'Chia sẻ máy scan yêu thích của bạn: Noritsu HS-1800 hay Frontier SP-3000?', 'Cùng một cuộn Fujicolor C200 nhưng ra file ở hai dòng máy scan lại mang hai cá tính rất khác nhau. Cá nhân mình thích Noritsu cho chân dung còn Frontier cho ảnh đời thường nắng gắt.', NULL, NULL, 'APPROVED', NULL, now() - interval '5 days', 0)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  body_markdown = EXCLUDED.body_markdown,
  accepted_answer_comment_id = EXCLUDED.accepted_answer_comment_id,
  moderation_status = 'APPROVED';

INSERT INTO com_comments (id, target_type, target_id, parent_comment_id, author_user_id, content, created_at, version)
VALUES
('f3000001-0000-4000-8000-000000000001', 'DISCUSSION_POST', 'f2000001-0000-4000-8000-000000000002', NULL, 'a0000001-0000-4000-8000-000000000004', 'Nếu rễ tre chỉ nằm sát rìa ngoài và chưa ăn vào lớp tráng phủ trung tâm thì hầu như không hiện trên khung 35mm, tuy nhiên bạn vẫn nên mang đi lau vệ sinh sớm để tránh lan rộng vào trong mùa ẩm.', now() - interval '3 days', 0),
('f3000001-0000-4000-8000-000000000002', 'DISCUSSION_POST', 'f2000001-0000-4000-8000-000000000001', NULL, 'a0000001-0000-4000-8000-000000000004', 'Vệt sáng màu cam/đỏ thường đến từ phần nắp lưng sau màn trập (phía sau phim), nhiều khả năng mút xốp bản lề nắp lưng Nikon FM2n đã hơi xẹp nhẹ khi chụp ngoài nắng gắt.', now() - interval '18 hours', 0),
('f3000001-0000-4000-8000-000000000003', 'DISCUSSION_POST', 'f2000001-0000-4000-8000-000000000001', NULL, 'a0000001-0000-4000-8000-000000000003', 'Bên mình kiểm tra lại cuộn âm bản gốc thì vệt sáng nằm lan ra cả phần viền lỗ kéo phim, đúng là ánh sáng lọt từ khe bản lề lưng máy bạn nhé. Bạn thay mút khoảng 150k là hết hẳn.', now() - interval '10 hours', 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO com_workshops (id, organizer_user_id, workshop_type, title, description, location_address, start_time, end_time, max_participants, current_participants, ticket_price_vnd, status, created_at, version)
VALUES
('f4000001-0000-4000-8000-000000000001', 'a0000001-0000-4000-8000-000000000004', 'PHOTOWALK', 'Photowalk Chợ Lớn sáng Chủ Nhật — Săn nắng xiên & Kiến trúc cổ', 'Hẹn các bạn yêu nhiếp ảnh phim cùng tản bộ khu vực Chợ Bình Tây, chia sẻ mẹo đo sáng ngược nắng và giao lưu máy ảnh giữa buổi.', 'Cà phê Xóm Chợ, 88 Hải Thượng Lãn Ông, Quận 5, TP. Hồ Chí Minh', now() + interval '4 days', now() + interval '4 days 3 hours', 25, 14, 0, 'OPEN', now() - interval '3 days', 0),
('f4000001-0000-4000-8000-000000000002', 'a0000001-0000-4000-8000-000000000003', 'WORKSHOP', 'Workshop Tự tráng phim Đen Trắng thủ công từ A đến Z', 'Thực hành pha hóa chất D-76, cách nạp phim vào reel trong túi tối không làm xước phim và tự tay tráng xong 1 cuộn Ilford HP5 Plus mang về.', 'Buồng Tối Sài Gòn — 184/12 Lê Văn Sỹ, Quận 3, TP. Hồ Chí Minh', now() + interval '7 days', now() + interval '7 days 3 hours', 12, 7, 250000, 'OPEN', now() - interval '2 days', 0),
('f4000001-0000-4000-8000-000000000003', 'a0000001-0000-4000-8000-000000000004', 'PHOTOWALK', 'Hà Nội Phố Cổ Golden Hour Photowalk', 'Dạo quanh cầu Long Biên và phố Hàng Bông vào khung giờ vàng 16h30–18h30. Phù hợp cho cả người mới chơi phim lẫn các bạn muốn thử ống kính MF.', '18 Hàng Bông, Quận Hoàn Kiếm, Hà Nội', now() + interval '10 days', now() + interval '10 days 2 hours', 30, 11, 0, 'OPEN', now() - interval '1 day', 0)
ON CONFLICT (id) DO UPDATE SET
  start_time = EXCLUDED.start_time,
  end_time = EXCLUDED.end_time,
  status = 'OPEN';

DELETE FROM ntf_notifications WHERE recipient_user_id = 'a0000001-0000-4000-8000-000000000001';
INSERT INTO ntf_notifications (id, recipient_user_id, notification_type, title, body, action_payload, is_read, created_at)
VALUES
(gen_random_uuid(), 'a0000001-0000-4000-8000-000000000001', 'LAB_ROLL_DEVELOPING', 'Cuộn phim AH-ROLL-2026-003 đang được tráng', 'Buồng Tối Sài Gòn đã đưa cuộn Kodak Vision3 250D (Push +1) vào quy trình tráng ECN-2.', '{"orderId": "c0000001-0000-4000-8000-000000000002"}'::jsonb, false, now() - interval '3 hours'),
(gen_random_uuid(), 'a0000001-0000-4000-8000-000000000001', 'NEW_OFFER_RECEIVED', 'Có đề nghị trả giá mới cho Pentax K1000 SE', 'Trần Minh Quân đã gửi đề nghị giá 3.900.000 ₫ trong hộp thư thương lượng.', '{"conversationId": "f0000001-0000-4000-8000-000000000001", "offerId": "e1000001-0000-4000-8000-000000000001"}'::jsonb, false, now() - interval '25 minutes'),
(gen_random_uuid(), 'a0000001-0000-4000-8000-000000000001', 'ARCHIVE_ROLL_READY', 'Ảnh scan Đà Lạt đã sẵn sàng trong Kho số', '6 khung hình từ cuộn Kodak Portra 400 đã được Nắng Film Lab trả về Kho ảnh số.', '{"rollId": "d1000001-0000-4000-8000-000000000001"}'::jsonb, true, now() - interval '3 days');
COMMIT;