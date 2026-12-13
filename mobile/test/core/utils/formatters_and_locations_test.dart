import 'package:analoghub_mobile/core/utils/formatters.dart';
import 'package:analoghub_mobile/core/utils/vn_locations.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('Vietnamese formatters', () {
    test('formats VND currency and compact map prices', () {
      expect(formatVnd(65000), '65.000 ₫');
      expect(formatVnd(0, freeLabel: 'Miễn phí'), 'Miễn phí');
      expect(formatVnd(null), 'Liên hệ');
      expect(formatCompactVnd(65000), '65k');
      expect(formatCompactVnd(1200000), '1,2tr');
    });

    test('formats dates and relative times cleanly', () {
      final now = DateTime(2026, 12, 6, 10, 30);
      expect(formatDateVi(DateTime(2026, 12, 6)), '06/12/2026');
      expect(
        formatRelativeTimeVi(DateTime(2026, 12, 6, 10, 25), now: now),
        '5 phút trước',
      );
      expect(
        formatRelativeTimeVi(DateTime(2026, 12, 6, 8, 30), now: now),
        '2 giờ trước',
      );
    });

    test('translates backend enums into consumer-friendly Vietnamese labels', () {
      expect(formatFilmFormatLabel('FMT_135'), 'Phim 35mm');
      expect(formatProcessLabel('C41'), 'Phim màu C-41');
      expect(formatConditionGradeLabel('NEAR_MINT'), 'Rất đẹp (97–98%)');
      expect(formatScannerLabel('NORITSU_HS1800'), 'Noritsu HS-1800');
      expect(
        formatLabOrderStatusLabel('IN_LAB_PROCESSING'),
        'Đang tráng & quét tại buồng tối',
      );
    });
  });

  group('Vietnamese location helpers', () {
    test('resolves province, district, ward and full area label', () {
      expect(getProvinceName('79'), 'TP. Hồ Chí Minh');
      expect(getDistrictName('79', '760'), 'Quận 1');
      expect(getWardName('79', '760', '26734'), 'Phường Bến Nghé');
      expect(
        formatLocationArea(
          provinceCode: '79',
          districtCode: '760',
          wardCode: '26734',
        ),
        'Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh',
      );
    });
  });
}
