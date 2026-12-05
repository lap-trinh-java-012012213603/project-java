/// Dữ liệu tỉnh/quận/phường Việt Nam đồng bộ với Web (`frontend/app/shared/utils/vnLocations.ts`).
class VnWard {
  const VnWard({required this.code, required this.name});

  final String code;
  final String name;
}

class VnDistrict {
  const VnDistrict({
    required this.code,
    required this.name,
    required this.wards,
  });

  final String code;
  final String name;
  final List<VnWard> wards;
}

class VnProvince {
  const VnProvince({
    required this.code,
    required this.name,
    required this.shortName,
    required this.lat,
    required this.lon,
    required this.districts,
  });

  final String code;
  final String name;
  final String shortName;
  final double lat;
  final double lon;
  final List<VnDistrict> districts;
}

const List<VnProvince> vnProvinces = [
  VnProvince(
    code: '79',
    name: 'TP. Hồ Chí Minh',
    shortName: 'Sài Gòn',
    lat: 10.7769,
    lon: 106.7009,
    districts: [
      VnDistrict(
        code: '760',
        name: 'Quận 1',
        wards: [
          VnWard(code: '26734', name: 'Phường Bến Nghé'),
          VnWard(code: '26737', name: 'Phường Bến Thành'),
          VnWard(code: '26740', name: 'Phường Đa Kao'),
          VnWard(code: '26743', name: 'Phường Tân Định'),
        ],
      ),
      VnDistrict(
        code: '770',
        name: 'Quận 3',
        wards: [
          VnWard(code: '27124', name: 'Phường Võ Thị Sáu'),
          VnWard(code: '27130', name: 'Phường 4'),
          VnWard(code: '27136', name: 'Phường 11'),
        ],
      ),
      VnDistrict(
        code: '771',
        name: 'Quận 10',
        wards: [
          VnWard(code: '27178', name: 'Phường 12'),
          VnWard(code: '27181', name: 'Phường 14'),
          VnWard(code: '27184', name: 'Phường 15'),
        ],
      ),
      VnDistrict(
        code: '765',
        name: 'Quận Bình Thạnh',
        wards: [
          VnWard(code: '26911', name: 'Phường 19'),
          VnWard(code: '26917', name: 'Phường 22'),
          VnWard(code: '26920', name: 'Phường 25'),
        ],
      ),
      VnDistrict(
        code: '768',
        name: 'Quận Phú Nhuận',
        wards: [
          VnWard(code: '27067', name: 'Phường 7'),
          VnWard(code: '27076', name: 'Phường 10'),
          VnWard(code: '27082', name: 'Phường 15'),
        ],
      ),
      VnDistrict(
        code: '769',
        name: 'TP. Thủ Đức',
        wards: [
          VnWard(code: '26800', name: 'Phường Thảo Điền'),
          VnWard(code: '26806', name: 'Phường An Phú'),
        ],
      ),
    ],
  ),
  VnProvince(
    code: '01',
    name: 'Hà Nội',
    shortName: 'Hà Nội',
    lat: 21.0285,
    lon: 105.8542,
    districts: [
      VnDistrict(
        code: '002',
        name: 'Quận Hoàn Kiếm',
        wards: [
          VnWard(code: '00037', name: 'Phường Hàng Bạc'),
          VnWard(code: '00046', name: 'Phường Tràng Tiền'),
          VnWard(code: '00052', name: 'Phường Cửa Nam'),
        ],
      ),
      VnDistrict(
        code: '001',
        name: 'Quận Ba Đình',
        wards: [
          VnWard(code: '00001', name: 'Phường Phúc Xá'),
          VnWard(code: '00010', name: 'Phường Điện Biên'),
          VnWard(code: '00019', name: 'Phường Ngọc Khánh'),
        ],
      ),
      VnDistrict(
        code: '006',
        name: 'Quận Đống Đa',
        wards: [
          VnWard(code: '00181', name: 'Phường Láng Hạ'),
          VnWard(code: '00199', name: 'Phường Ô Chợ Dừa'),
          VnWard(code: '00226', name: 'Phường Trung Liệt'),
        ],
      ),
      VnDistrict(
        code: '007',
        name: 'Quận Hai Bà Trưng',
        wards: [
          VnWard(code: '00256', name: 'Phường Bùi Thị Xuân'),
          VnWard(code: '00277', name: 'Phường Bách Khoa'),
        ],
      ),
      VnDistrict(
        code: '005',
        name: 'Quận Cầu Giấy',
        wards: [
          VnWard(code: '00157', name: 'Phường Nghĩa Tân'),
          VnWard(code: '00166', name: 'Phường Dịch Vọng'),
          VnWard(code: '00175', name: 'Phường Trung Hòa'),
        ],
      ),
    ],
  ),
  VnProvince(
    code: '48',
    name: 'Đà Nẵng',
    shortName: 'Đà Nẵng',
    lat: 16.0544,
    lon: 108.2022,
    districts: [
      VnDistrict(
        code: '492',
        name: 'Quận Hải Châu',
        wards: [
          VnWard(code: '20206', name: 'Phường Hải Châu I'),
          VnWard(code: '20215', name: 'Phường Thạch Thang'),
        ],
      ),
      VnDistrict(
        code: '493',
        name: 'Quận Sơn Trà',
        wards: [
          VnWard(code: '20263', name: 'Phường An Hải Bắc'),
          VnWard(code: '20272', name: 'Phường Phước Mỹ'),
        ],
      ),
    ],
  ),
  VnProvince(
    code: '68',
    name: 'Lâm Đồng',
    shortName: 'Đà Lạt',
    lat: 11.9404,
    lon: 108.4583,
    districts: [
      VnDistrict(
        code: '672',
        name: 'TP. Đà Lạt',
        wards: [
          VnWard(code: '24769', name: 'Phường 1'),
          VnWard(code: '24775', name: 'Phường 3'),
        ],
      ),
    ],
  ),
  VnProvince(
    code: '92',
    name: 'Cần Thơ',
    shortName: 'Cần Thơ',
    lat: 10.0452,
    lon: 105.7469,
    districts: [
      VnDistrict(
        code: '916',
        name: 'Quận Ninh Kiều',
        wards: [
          VnWard(code: '31117', name: 'Phường Tân An'),
          VnWard(code: '31126', name: 'Phường Xuân Khánh'),
        ],
      ),
    ],
  ),
  VnProvince(
    code: '46',
    name: 'Thừa Thiên Huế',
    shortName: 'Huế',
    lat: 16.4637,
    lon: 107.5909,
    districts: [
      VnDistrict(
        code: '474',
        name: 'TP. Huế',
        wards: [
          VnWard(code: '19744', name: 'Phường Vĩnh Ninh'),
          VnWard(code: '19753', name: 'Phường Phú Hội'),
        ],
      ),
    ],
  ),
];

const Map<String, String> _extraProvinceNames = {
  '31': 'Hải Phòng',
  '56': 'Khánh Hòa',
  '68': 'Lâm Đồng',
  '74': 'Bình Dương',
  '75': 'Đồng Nai',
  '77': 'Bà Rịa - Vũng Tàu',
  '92': 'Cần Thơ',
};

String getProvinceName(String? code) {
  if (code == null || code.isEmpty) return 'Toàn quốc';
  for (final province in vnProvinces) {
    if (province.code == code) return province.name;
  }
  return _extraProvinceNames[code] ?? 'Việt Nam';
}

String getDistrictName(String? provinceCode, String? districtCode) {
  if (districtCode == null || districtCode.isEmpty) return '';
  for (final province in vnProvinces) {
    if (provinceCode != null &&
        provinceCode.isNotEmpty &&
        province.code != provinceCode) {
      continue;
    }
    for (final district in province.districts) {
      if (district.code == districtCode) return district.name;
    }
  }
  for (final province in vnProvinces) {
    for (final district in province.districts) {
      if (district.code == districtCode) return district.name;
    }
  }
  return '';
}

String getWardName(
  String? provinceCode,
  String? districtCode,
  String? wardCode,
) {
  if (wardCode == null || wardCode.isEmpty) return '';
  for (final province in vnProvinces) {
    if (provinceCode != null &&
        provinceCode.isNotEmpty &&
        province.code != provinceCode) {
      continue;
    }
    for (final district in province.districts) {
      if (districtCode != null &&
          districtCode.isNotEmpty &&
          district.code != districtCode) {
        continue;
      }
      for (final ward in district.wards) {
        if (ward.code == wardCode) return ward.name;
      }
    }
  }
  return '';
}

String formatLocationArea({
  String? provinceCode,
  String? districtCode,
  String? wardCode,
}) {
  final parts = <String>[
    getWardName(provinceCode, districtCode, wardCode),
    getDistrictName(provinceCode, districtCode),
    getProvinceName(provinceCode),
  ].where((part) => part.isNotEmpty).toList();
  return parts.isNotEmpty ? parts.join(', ') : 'Việt Nam';
}
