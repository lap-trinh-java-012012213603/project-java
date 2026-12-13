# AnalogHub Mobile App (`mobile/`)

Ứng dụng di động **Flutter** (Android & iOS) cho hệ sinh thái nhiếp ảnh phim **AnalogHub**, tích hợp đầy đủ **2 chế độ trong cùng một app**:

1. **Chế độ Photographer (5 tab):** Khám phá & so sánh Phòng Lab trên bản đồ, đặt lịch tráng/scan/in ảnh + thanh toán Ví/VNPay, theo dõi tiến độ buồng tối 6 bước realtime & QR gửi phim, Kho ảnh số (tỉ lệ gốc + Contact Sheet + Exif + lưu ảnh về thư viện), Chợ máy ảnh C2C & Bảo vệ Escrow 72h, Chat STOMP & đàm phán `OFFER_CARD`, Cộng đồng & Vé Workshop QR, Trợ lý Nhiếp ảnh AI (RAG / Tư vấn phim / Scan Critique).
2. **Chế độ Shipper / Delivery Partner (4 tab):** Chuyển chế độ ngay tại trang Hồ sơ (yêu cầu tài khoản có vai trò `DELIVERY_PARTNER`), xem đơn quanh đây, bản đồ tuyến Khách ↔ Lab, cảnh báo bảo quản phim nhạy sáng/nhiệt, quét QR túi phim, chụp ảnh bàn giao S3 và đồng bộ vị trí GPS.

---

## 👥 Nhóm thực hiện & Phân công Mobile (`MOB-01` – `MOB-12`)

| Thành viên | MSSV | Số commit | Danh sách Commit | Phân hệ phụ trách |
|---|---|:-:|:---:|---|
| **Phan Gia Huy** | `051206009318` | **4** | `MOB-01`, `MOB-02`, `MOB-05`, `MOB-12` | Core Foundation/Theme/Dio/STOMP/GoRouter, Auth/Hồ sơ/Sổ địa chỉ/Role Switcher, Đơn hàng + Tracking 6 bước QR & Ví AnalogHub, Push FCM + Tests + Build `.apk` & CI |
| **Nguyễn Quốc Huy** | `089205020847` | **4** | `MOB-03`, `MOB-04`, `MOB-06`, `MOB-09` | Trang chủ & Bản đồ Khám phá/So sánh Lab, Chi tiết Lab + Booking 3 bước + VNPay, Kho ảnh số Digital Archive & AI Scan QC, Trợ lý Nhiếp ảnh AI |
| **Tô Nguyễn Khải** | `080206006982` | **4** | `MOB-07`, `MOB-08`, `MOB-10`, `MOB-11` | Chợ máy ảnh C2C & Escrow 72h, Hộp thư/Chat STOMP & `OFFER_CARD`, Cộng đồng & Vé Workshop QR, Chế độ Delivery Partner (Shipper) |

> Xem bảng phân công chi tiết toàn dự án tại [`../docs/team-task-assignment.md`](../docs/team-task-assignment.md).

---

## 1. Cấu trúc thư mục chính

```text
mobile/
├── lib/
│   ├── main.dart
│   ├── app.dart
│   ├── core/
│   │   ├── config/          # AppEnv đọc --dart-define (API_BASE_URL, WS_BASE_URL, ...)
│   │   ├── network/         # Dio + Single-Flight Refresh Mutex + UUIDv7 Idempotency-Key + S3 PUT
│   │   ├── notifications/   # FcmService (conditional Firebase Messaging + Local Notifications)
│   │   ├── realtime/        # StompClientManager (/ws)
│   │   ├── router/          # GoRouter + RoleGuard + Photographer 5-tab & Shipper 4-tab Shells
│   │   ├── storage/         # FlutterSecureStorage (accessToken, refreshToken, userJson)
│   │   └── widgets/         # Shared UI primitives (Warm Editorial Minimalism)
│   └── features/            # auth_profile, filmlab, booking, orders_wallet, archive,
│                            # marketplace, messaging, ai_assistant, community, delivery, notifications
├── test/                    # Unit & Widget tests
└── integration_test/        # End-to-end app flow integration tests
```

---

## 2. Yêu cầu & Cài đặt Flutter SDK

| Thành phần | Phiên bản khuyến nghị | Ghi chú |
|---|---|---|
| **Flutter SDK** | `>= 3.24` *(dự án đang phát triển trên `3.50.x`, Dart `^3.14.2`)* | Tải tại [docs.flutter.dev/get-started/install](https://docs.flutter.dev/get-started/install) |
| **JDK** | `JDK 17` hoặc `JDK 21` | Cần cho Android Gradle (`AGP 9.3.1`, `compileOptions` Java 17) |
| **Android Studio / Android SDK** | Android API `37` (`compileSdk = 37`, `minSdk 24`) | Bắt buộc cài **Android SDK Command-line Tools (latest)** trong SDK Manager |
| **Xcode & CocoaPods** *(chỉ macOS)* | Xcode `16+` | Chỉ cần khi build/chạy iOS hoặc xuất `.ipa` |

Kiểm tra môi trường sau khi cài:

```bash
flutter doctor -v
```

Nếu mục **Android toolchain** báo thiếu `cmdline-tools` hoặc chưa chấp nhận license:
1. Mở **Android Studio → Settings → Languages & Frameworks → Android SDK → SDK Tools**.
2. Tích chọn **Android SDK Command-line Tools (latest)** và bấm **Apply**.
3. Chạy lệnh chấp nhận bản quyền Android SDK:

```bash
flutter doctor --android-licenses
```

Tải các gói Dart của dự án:

```bash
cd mobile
flutter pub get
```

---

## 3. Khởi động Backend & Seed dữ liệu trước khi chạy App

Từ thư mục gốc repo (`project-java/`):

```bash
# 1. Bật hạ tầng PostgreSQL, Redis, Elasticsearch, MinIO, Ollama
docker compose up -d

# 2. Chạy Backend Spring Boot (lắng nghe cổng 8080)
cd backend
.\mvnw.cmd spring-boot:run      # Windows
# ./mvnw spring-boot:run        # macOS / Linux

# 3. (Tùy chọn, chạy từ thư mục gốc) Nạp dữ liệu demo 94 Lab, 650 tin chợ, kho ảnh...
cd ..
node scripts/seed/seed_all.mjs
```

### Tài khoản demo có sẵn (Mật khẩu chung: `Analog@123`)

| Vai trò | Email | Dùng để kiểm thử |
|---|---|---|
| **Photographer** | `khachhang@analoghub.vn` | Đặt lịch Lab, theo dõi 6 bước, Kho ảnh, AI Assistant, Cộng đồng |
| **Người bán C2C** | `nguoiban@analoghub.vn` | Đăng bán máy ảnh, nhận/duyệt `OFFER_CARD`, xác nhận giao hàng |
| **Shipper (`DELIVERY_PARTNER`)** | `shipper@analoghub.vn` | Chuyển qua lại giữa chế độ **Photographer ↔ Shipper**, nhận đơn, quét QR, POD & GPS |

---

## 4. Cấu hình `API_BASE_URL` & Cách chạy App trên từng thiết bị

`AppEnv` (`lib/core/config/app_env.dart`) đọc các biến truyền qua `--dart-define` lúc chạy hoặc build:

| Biến `--dart-define` | Mặc định | Mô tả |
|---|---|---|
| `API_BASE_URL` | Android: `http://10.0.2.2:8080` / Nền tảng khác: `http://localhost:8080` | URL Backend Spring Boot |
| `WS_BASE_URL` | Tự suy ra từ `API_BASE_URL` (`ws(s)://.../ws`) | WebSocket STOMP endpoint |
| `GOOGLE_SERVER_CLIENT_ID` | *(trống)* | Web Client ID cho Google Sign-In |
| `APP_DEEP_LINK_SCHEME` | `analoghub` | Deep-link callback VNPay (`analoghub://payment-callback`) |

### Trường hợp A — Android Emulator

Android Emulator map `10.0.2.2` về `127.0.0.1` của máy host:

```bash
cd mobile
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:8080
```

### Trường hợp B — Điện thoại Android thật qua cáp USB *(Khuyến nghị khi demo)*

Cách ổn định nhất (không lo tường lửa Wi-Fi) là dùng `adb reverse` để chuyển tiếp cổng từ điện thoại về máy tính:

1. Bật **Developer Options → USB Debugging** trên điện thoại và cắm cáp USB.
2. Kiểm tra thiết bị nhận diện:
   ```bash
   flutter devices
   ```
3. Chuyển tiếp cổng Backend (`8080`) và MinIO (`9000`, để tải/hiển thị ảnh scan):
   ```bash
   adb reverse tcp:8080 tcp:8080
   adb reverse tcp:9000 tcp:9000
   ```
4. Chạy app:
   ```bash
   cd mobile
   flutter run --dart-define=API_BASE_URL=http://127.0.0.1:8080
   ```

### Trường hợp C — Thiết bị thật (Android / iOS) qua cùng mạng Wi-Fi LAN

1. Xem IP LAN của máy tính chạy Backend (Windows: `ipconfig` → IPv4 Address, ví dụ `192.168.1.42`).
2. Mở Firewall cổng `8080` (Backend) và `9000` (MinIO) trên máy host, đồng thời đảm bảo `STORAGE_PUBLIC_BASE_URL` trong `.env` gốc trỏ tới IP LAN thay vì `localhost` nếu muốn xem ảnh MinIO trên điện thoại.
3. Chạy app:
   ```bash
   cd mobile
   flutter run --dart-define=API_BASE_URL=http://192.168.1.42:8080
   ```

### Trường hợp D — iOS Simulator (macOS) hoặc Web Preview (tùy chọn)

Dự án `mobile/` mặc định chỉ sinh mã nguồn cho **Android** và **iOS** (chưa có thư mục `mobile/web/`):

```bash
cd mobile

# Trên macOS với iOS Simulator:
flutter run --dart-define=API_BASE_URL=http://localhost:8080

# Nếu muốn xem nhanh UI trên Chrome Web (cần tạo thư mục web/ trước):
flutter create --platforms=web .
flutter run -d chrome --dart-define=API_BASE_URL=http://localhost:8080
```

> Lưu ý: Các plugin native (Camera, QR Scanner, lưu ảnh Gallery, GPS thiết bị) chỉ hoạt động đầy đủ trên Android/iOS.

---

## 5. Push Notification (FCM — Conditional Mode)

`FcmService` (`lib/core/notifications/fcm_service.dart`) hoạt động theo chế độ **conditional**:

- **Môi trường dev/CI chưa có Firebase:** Khi chưa đặt `google-services.json` (Android), `GoogleService-Info.plist` (iOS) hoặc chưa truyền bộ `--dart-define=FIREBASE_*`, app tự phát hiện và bỏ qua bước khởi tạo FCM an toàn — **không crash, không chặn build dev/release**. Thông báo realtime trong app vẫn hoạt động qua STOMP `/user/queue/notifications`.
- **Khi bật Push FCM thật:**
  1. Đặt `google-services.json` vào `mobile/android/app/google-services.json` (hoặc truyền đủ 4 cờ `--dart-define=FIREBASE_API_KEY=... --dart-define=FIREBASE_APP_ID=... --dart-define=FIREBASE_MESSAGING_SENDER_ID=... --dart-define=FIREBASE_PROJECT_ID=...`), và `GoogleService-Info.plist` vào `mobile/ios/Runner/` cho iOS.
  2. Trên Backend, cấu hình biến môi trường `FIREBASE_CREDENTIALS_PATH=/path/to/service-account.json`.
  3. Khi người dùng đăng nhập, app tự xin quyền thông báo, gọi `POST /api/v1/notifications/device-tokens` để đăng ký token, hiển thị Local Notification khi app đang mở (`foreground`), và điều hướng thẳng tới màn hình tương ứng (*Chi tiết đơn Lab / Đơn Chợ / Phòng Chat / Kho ảnh / Đơn Shipper*) khi người dùng chạm vào thông báo; khi đăng xuất sẽ tự gọi `DELETE /api/v1/notifications/device-tokens`.

---

## 6. Chạy Kiểm thử Tự động & Phân tích Tĩnh

```bash
cd mobile

# 1. Kiểm tra lint / static analysis (yêu cầu: 0 lỗi)
flutter analyze

# 2. Chạy toàn bộ unit & widget tests (Auth/Refresh, Booking Stepper, Archive aspect ratio,
#    Marketplace shipping preview, Offer Card chat, AI RAG citation, Shipper transitions, FCM Push...)
flutter test

# 3. Chạy integration test luồng chuyển shell Photographer <-> Shipper & deep-link Push FCM
#    Chạy headless (không cần thiết bị/emulator):
flutter test -d flutter-tester integration_test/app_flow_integration_test.dart
#    Hoặc chạy trực tiếp trên thiết bị/emulator đang kết nối:
flutter test integration_test/app_flow_integration_test.dart -d <device_id>
```

---

## 7. Đóng gói Phát hành `.apk` (Android) & `.ipa` (iOS)

### Build Android Release `.apk`

```bash
cd mobile

# Dùng cho điện thoại cài trực tiếp kết nối tới Backend server/LAN/ngrok:
flutter build apk --release --dart-define=API_BASE_URL=https://api.analoghub.vn

# Hoặc dùng với Android Emulator / adb reverse (127.0.0.1:8080):
flutter build apk --release --dart-define=API_BASE_URL=http://10.0.2.2:8080
```

File đầu ra nằm tại:

```text
mobile/build/app/outputs/flutter-apk/app-release.apk
```

Cài trực tiếp lên điện thoại Android đang cắm cáp USB:

```bash
adb install -r mobile/build/app/outputs/flutter-apk/app-release.apk
```

*(Ngoài ra, workflow GitHub Actions job `mobile-ci` trong `../.github/workflows/ci.yml` tự động chạy `flutter pub get`, `flutter analyze`, `flutter test`, build APK và xuất artifact `analoghub-mobile-release-apk` mỗi khi có thay đổi trong `mobile/**` hoặc chạy tay qua `workflow_dispatch`.)*

### Build iOS `.ipa` *(yêu cầu máy macOS + Xcode + Apple Developer Team)*

```bash
cd mobile
flutter build ipa --release --dart-define=API_BASE_URL=https://api.analoghub.vn
```

File `.ipa` xuất ra trong `mobile/build/ios/ipa/`. Mở **Xcode → Runner.xcworkspace** để cấu hình Signing & Capabilities (`Push Notifications`, `Background Modes → Remote notifications`) trước khi phân phối TestFlight / Ad-hoc.
