import 'dart:typed_data';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mime/mime.dart';

import '../../../../core/network/api_envelope.dart';
import '../../../../core/router/app_routes.dart';
import '../../../../core/theme/analog_colors.dart';
import '../../../../core/theme/analog_theme.dart';
import '../../../../core/utils/vn_locations.dart';
import '../../../../core/widgets/widgets.dart';
import '../../data/marketplace_repository.dart';
import '../../models/marketplace_models.dart';
import '../controllers/marketplace_controllers.dart';

class PickedRawImage {
  const PickedRawImage({
    required this.fileName,
    required this.contentType,
    required this.bytes,
  });

  final String fileName;
  final String contentType;
  final Uint8List bytes;
}

typedef ListingImagePickerFn =
    Future<List<PickedRawImage>> Function(ImageSource source);

/// Cho phép override hàm chọn ảnh trong widget test để test trọn luồng đăng tin S3.
final listingImagePickerProvider = Provider<ListingImagePickerFn>((ref) {
  return (source) async {
    final picker = ImagePicker();
    if (source == ImageSource.gallery) {
      final files = await picker.pickMultiImage(
        maxWidth: 1800,
        maxHeight: 1800,
        imageQuality: 84,
      );
      final out = <PickedRawImage>[];
      for (final f in files) {
        final bytes = await f.readAsBytes();
        final name = f.name.isNotEmpty ? f.name : 'camera_gear.jpg';
        out.add(
          PickedRawImage(
            fileName: name,
            contentType: lookupMimeType(name) ?? 'image/jpeg',
            bytes: bytes,
          ),
        );
      }
      return out;
    } else {
      final f = await picker.pickImage(
        source: ImageSource.camera,
        maxWidth: 1800,
        maxHeight: 1800,
        imageQuality: 84,
      );
      if (f == null) return const [];
      final bytes = await f.readAsBytes();
      final name = f.name.isNotEmpty ? f.name : 'camera_capture.jpg';
      return [
        PickedRawImage(
          fileName: name,
          contentType: lookupMimeType(name) ?? 'image/jpeg',
          bytes: bytes,
        ),
      ];
    }
  };
});

/// Màn hình Đăng bán / Chỉnh sửa tin thiết bị phim C2C với upload ảnh trực tiếp lên S3.
class UpsertListingScreen extends ConsumerStatefulWidget {
  const UpsertListingScreen({super.key, this.editingListingId});

  final String? editingListingId;

  bool get isEditMode =>
      editingListingId != null && editingListingId!.trim().isNotEmpty;

  @override
  ConsumerState<UpsertListingScreen> createState() =>
      _UpsertListingScreenState();
}

class _UpsertListingScreenState extends ConsumerState<UpsertListingScreen> {
  final _formKey = GlobalKey<FormState>();
  final _titleCtrl = TextEditingController();
  final _brandCtrl = TextEditingController();
  final _modelCtrl = TextEditingController();
  final _priceCtrl = TextEditingController();
  final _descCtrl = TextEditingController();
  final _shutterCtrl = TextEditingController(
    text: 'Chuẩn xác toàn dải 1s – 1/1000s',
  );
  final _meterCtrl = TextEditingController(text: 'Đo sáng hoạt động chính xác');
  final _opticsCtrl = TextEditingController(
    text: 'Thấu kính trong, không mốc rễ tre',
  );
  final _sealCtrl = TextEditingController(text: 'Mút chắn sáng đã thay mới');
  final _swapPrefCtrl = TextEditingController();

  String _category = 'CAMERA_BODY';
  String _conditionGrade = 'NEAR_MINT';
  String _provinceCode = vnProvinces.first.code;
  String _districtCode = vnProvinces.first.districts.first.code;
  bool _allowPriceOffer = true;
  bool _allowSwap = true;
  String _editingStatus = 'ACTIVE';
  int _editingVersion = 0;

  final List<_PhotoSlot> _photos = [];
  bool _loadingExisting = false;
  bool _uploadingPhotos = false;
  bool _submitting = false;
  String? _errorMessage;

  static const List<(String, String)> _categories = [
    ('CAMERA_BODY', 'Thân máy phim'),
    ('LENS', 'Ống kính rời'),
    ('FILM_ROLL', 'Cuộn phim lẻ'),
    ('ACCESSORY', 'Phụ kiện & Đo sáng'),
    ('DARKROOM_GEAR', 'Thiết bị buồng tối'),
  ];

  static const List<(String, String)> _conditions = [
    ('MINT', 'Sưu tầm như mới (99%)'),
    ('NEAR_MINT', 'Rất đẹp (97–98%)'),
    ('EXCELLENT', 'Ngoại hình đẹp (93–95%)'),
    ('VERY_GOOD', 'Hoạt động hoàn hảo (90%)'),
    ('GOOD', 'Hoạt động ổn định'),
  ];

  @override
  void initState() {
    super.initState();
    if (widget.isEditMode) {
      Future.microtask(_loadEditingDetail);
    }
  }

  @override
  void dispose() {
    _titleCtrl.dispose();
    _brandCtrl.dispose();
    _modelCtrl.dispose();
    _priceCtrl.dispose();
    _descCtrl.dispose();
    _shutterCtrl.dispose();
    _meterCtrl.dispose();
    _opticsCtrl.dispose();
    _sealCtrl.dispose();
    _swapPrefCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadEditingDetail() async {
    setState(() => _loadingExisting = true);
    try {
      final detail = await ref
          .read(marketplaceRepositoryProvider)
          .getListingDetail(widget.editingListingId!);
      if (!mounted) return;
      final province = vnProvinces.firstWhere(
        (p) => p.code == detail.provinceCode,
        orElse: () => vnProvinces.first,
      );
      final district = province.districts.firstWhere(
        (d) => d.code == detail.districtCode,
        orElse: () => province.districts.first,
      );

      setState(() {
        _titleCtrl.text = detail.title;
        _brandCtrl.text = detail.brand;
        _modelCtrl.text = detail.modelName;
        _priceCtrl.text = '${detail.priceVnd.round()}';
        _descCtrl.text = detail.description;
        _category = detail.category;
        _conditionGrade = detail.conditionGrade;
        _provinceCode = province.code;
        _districtCode = district.code;
        _allowPriceOffer = detail.allowPriceOffer;
        _allowSwap = detail.allowSwap;
        _swapPrefCtrl.text = detail.preferredSwapItems ?? '';
        _shutterCtrl.text = detail.technicalSpecs.shutterSpeedAccuracy ?? '';
        _meterCtrl.text = detail.technicalSpecs.lightMeterStatus ?? '';
        _opticsCtrl.text = detail.technicalSpecs.opticsCondition ?? '';
        _sealCtrl.text = detail.technicalSpecs.lightSealCondition ?? '';
        _editingStatus = detail.status;
        _editingVersion = detail.version;
        _photos
          ..clear()
          ..addAll(
            detail.images.map(
              (img) => _PhotoSlot(
                s3Key: img.s3Key ?? img.id,
                previewUrl: img.imageUrl,
              ),
            ),
          );
      });
    } catch (error) {
      if (mounted) {
        setState(() => _errorMessage = parseApiError(error));
      }
    } finally {
      if (mounted) setState(() => _loadingExisting = false);
    }
  }

  Future<void> _pickAndUploadPhotos(ImageSource source) async {
    final pickerFn = ref.read(listingImagePickerProvider);
    final rawFiles = await pickerFn(source);
    if (rawFiles.isEmpty || !mounted) return;

    setState(() {
      _uploadingPhotos = true;
      _errorMessage = null;
    });

    try {
      final repo = ref.read(marketplaceRepositoryProvider);
      for (final raw in rawFiles) {
        if (raw.bytes.length > 10 * 1024 * 1024) {
          throw const ApiException(
            code: 'FILE_TOO_LARGE',
            message: 'Mỗi tấm ảnh thiết bị không được vượt quá 10 MB.',
          );
        }
        final uploaded = await repo.uploadListingPhoto(
          fileName: raw.fileName,
          contentType: raw.contentType,
          bytes: raw.bytes,
        );
        if (!mounted) return;
        setState(() {
          _photos.add(
            _PhotoSlot(
              s3Key: uploaded.objectKey,
              previewUrl: uploaded.previewUrl,
              localBytes: raw.bytes,
            ),
          );
        });
      }
    } catch (error) {
      if (mounted) {
        setState(() => _errorMessage = parseApiError(error));
      }
    } finally {
      if (mounted) setState(() => _uploadingPhotos = false);
    }
  }

  Future<void> _submitForm() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    if (_photos.length < 2) {
      setState(() {
        _errorMessage =
            'Vui lòng tải lên tối thiểu 2 ảnh thực tế của thiết bị để bảo chứng 72h.';
      });
      return;
    }

    final parsedPrice =
        int.tryParse(_priceCtrl.text.replaceAll('.', '').trim()) ?? 0;

    setState(() {
      _submitting = true;
      _errorMessage = null;
    });

    final payload = UpsertListingPayload(
      title: _titleCtrl.text,
      description: _descCtrl.text,
      category: _category,
      brand: _brandCtrl.text,
      modelName: _modelCtrl.text,
      conditionGrade: _conditionGrade,
      technicalSpecs: TechnicalSpecs(
        shutterSpeedAccuracy: _shutterCtrl.text,
        lightMeterStatus: _meterCtrl.text,
        opticsCondition: _opticsCtrl.text,
        lightSealCondition: _sealCtrl.text,
      ),
      priceVnd: parsedPrice,
      allowPriceOffer: _allowPriceOffer,
      allowSwap: _allowSwap,
      preferredSwapItems: _allowSwap ? _swapPrefCtrl.text : null,
      provinceCode: _provinceCode,
      districtCode: _districtCode,
      imageS3Keys: _photos.map((p) => p.s3Key).toList(),
      status: _editingStatus,
      version: _editingVersion,
    );

    try {
      final repo = ref.read(marketplaceRepositoryProvider);
      String? targetSlugOrId;
      if (widget.isEditMode) {
        await repo.updateListing(widget.editingListingId!, payload);
        targetSlugOrId = widget.editingListingId!;
      } else {
        final created = await repo.createListing(payload);
        targetSlugOrId = created.slug.isNotEmpty ? created.slug : created.id;
      }

      ref.read(marketplaceFeedControllerProvider.notifier).loadInitial();
      ref.read(marketplaceFeedControllerProvider.notifier).loadMyListings();

      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            widget.isEditMode
                ? 'Đã cập nhật tin thiết bị thành công.'
                : 'Đăng bán thiết bị lên Chợ C2C thành công!',
          ),
        ),
      );
      final router = GoRouter.maybeOf(context);
      if (widget.isEditMode) {
        if (router != null && router.canPop()) {
          router.pop();
        }
      } else {
        router?.pushReplacement(
          AppRoutes.marketplaceDetailPath(targetSlugOrId),
        );
      }
    } catch (error) {
      if (mounted) {
        setState(() => _errorMessage = parseApiError(error));
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final selectedProvince = vnProvinces.firstWhere(
      (p) => p.code == _provinceCode,
      orElse: () => vnProvinces.first,
    );

    return Scaffold(
      appBar: AppBar(
        title: Text(
          widget.isEditMode ? 'Chỉnh sửa tin thiết bị' : 'Đăng bán thiết bị phim',
        ),
      ),
      body: _loadingExisting
          ? const Center(
              child: CircularProgressIndicator(
                color: AnalogColors.terracottaCta,
              ),
            )
          : Form(
              key: _formKey,
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 36),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                  // 1. Tải ảnh S3
                  Text(
                    'Ảnh thực tế thiết bị (${_photos.length}/8 — tối thiểu 2 ảnh)',
                    style: Theme.of(context).textTheme.titleSmall,
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 10,
                    runSpacing: 10,
                    children: [
                      for (int i = 0; i < _photos.length; i++)
                        _UploadedPhotoTile(
                          slot: _photos[i],
                          onRemove: () => setState(() => _photos.removeAt(i)),
                        ),
                      if (_photos.length < 8) ...[
                        _AddPhotoTile(
                          key: const Key('upsert_pick_gallery_btn'),
                          icon: Icons.photo_library_outlined,
                          label: _uploadingPhotos ? 'Đang tải...' : 'Thư viện',
                          onTap: _uploadingPhotos
                              ? null
                              : () => _pickAndUploadPhotos(ImageSource.gallery),
                        ),
                        _AddPhotoTile(
                          key: const Key('upsert_pick_camera_btn'),
                          icon: Icons.photo_camera_outlined,
                          label: 'Chụp ảnh',
                          onTap: _uploadingPhotos
                              ? null
                              : () => _pickAndUploadPhotos(ImageSource.camera),
                        ),
                      ],
                    ],
                  ),

                  const SizedBox(height: 18),

                  // 2. Thông tin chính
                  TextFormField(
                    key: const Key('upsert_title_input'),
                    controller: _titleCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Tiêu đề tin đăng',
                      hintText: 'VD: Nikon FM2n Black + Nikkor 50mm f/1.4 AI-S',
                    ),
                    validator: (v) => (v == null || v.trim().length < 8)
                        ? 'Tiêu đề cần tối thiểu 8 ký tự.'
                        : null,
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String>(
                    initialValue: _category,
                    decoration: const InputDecoration(
                      labelText: 'Danh mục thiết bị',
                    ),
                    items: [
                      for (final c in _categories)
                        DropdownMenuItem(value: c.$1, child: Text(c.$2)),
                    ],
                    onChanged: (v) {
                      if (v != null) setState(() => _category = v);
                    },
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: TextFormField(
                          key: const Key('upsert_brand_input'),
                          controller: _brandCtrl,
                          decoration: const InputDecoration(
                            labelText: 'Thương hiệu',
                            hintText: 'Nikon / Canon / Leica',
                          ),
                          validator: (v) => (v == null || v.trim().isEmpty)
                              ? 'Nhập hãng'
                              : null,
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: TextFormField(
                          key: const Key('upsert_model_input'),
                          controller: _modelCtrl,
                          decoration: const InputDecoration(
                            labelText: 'Dòng máy / Ống kính',
                            hintText: 'FM2n / AE-1',
                          ),
                          validator: (v) => (v == null || v.trim().isEmpty)
                              ? 'Nhập model'
                              : null,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String>(
                    initialValue: _conditionGrade,
                    decoration: const InputDecoration(
                      labelText: 'Đánh giá ngoại hình & vận hành',
                    ),
                    items: [
                      for (final c in _conditions)
                        DropdownMenuItem(value: c.$1, child: Text(c.$2)),
                    ],
                    onChanged: (v) {
                      if (v != null) setState(() => _conditionGrade = v);
                    },
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    key: const Key('upsert_price_input'),
                    controller: _priceCtrl,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(
                      labelText: 'Giá bán mong muốn (VND)',
                      suffixText: '₫',
                    ),
                    validator: (v) {
                      final parsed = int.tryParse(
                        (v ?? '').replaceAll('.', '').trim(),
                      );
                      if (parsed == null || parsed < 50000) {
                        return 'Giá bán phải từ 50.000 ₫ trở lên.';
                      }
                      return null;
                    },
                  ),

                  const SizedBox(height: 18),

                  // 3. Kiểm tra cơ học
                  Text(
                    'Tình trạng cơ tốc & quang học',
                    style: AnalogTheme.editorialStyle(fontSize: 18),
                  ),
                  const SizedBox(height: 10),
                  TextFormField(
                    controller: _shutterCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Cơ tốc màn trập',
                    ),
                  ),
                  const SizedBox(height: 10),
                  TextFormField(
                    controller: _meterCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Đo sáng',
                    ),
                  ),
                  const SizedBox(height: 10),
                  TextFormField(
                    controller: _opticsCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Quang học thấu kính / Kính ngắm',
                    ),
                  ),
                  const SizedBox(height: 10),
                  TextFormField(
                    controller: _sealCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Mút chắn sáng buồng phim',
                    ),
                  ),

                  const SizedBox(height: 18),

                  // 4. Khu vực & Tùy chọn thương lượng
                  Row(
                    children: [
                      Expanded(
                        child: DropdownButtonFormField<String>(
                          isExpanded: true,
                          initialValue: _provinceCode,
                          decoration: const InputDecoration(
                            labelText: 'Tỉnh / Thành phố',
                          ),
                          items: [
                            for (final p in vnProvinces)
                              DropdownMenuItem(
                                value: p.code,
                                child: Text(
                                  p.shortName,
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                          ],
                          onChanged: (v) {
                            if (v == null) return;
                            final p = vnProvinces.firstWhere(
                              (e) => e.code == v,
                              orElse: () => vnProvinces.first,
                            );
                            setState(() {
                              _provinceCode = p.code;
                              _districtCode = p.districts.first.code;
                            });
                          },
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: DropdownButtonFormField<String>(
                          isExpanded: true,
                          initialValue: _districtCode,
                          decoration: const InputDecoration(
                            labelText: 'Quận / Huyện',
                          ),
                          items: [
                            for (final d in selectedProvince.districts)
                              DropdownMenuItem(
                                value: d.code,
                                child: Text(
                                  d.name,
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                          ],
                          onChanged: (v) {
                            if (v != null) setState(() => _districtCode = v);
                          },
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  SwitchListTile.adaptive(
                    contentPadding: EdgeInsets.zero,
                    activeTrackColor: AnalogColors.terracottaCta,
                    title: const Text('Cho phép người mua trả giá'),
                    value: _allowPriceOffer,
                    onChanged: (v) => setState(() => _allowPriceOffer = v),
                  ),
                  SwitchListTile.adaptive(
                    contentPadding: EdgeInsets.zero,
                    activeTrackColor: AnalogColors.terracottaCta,
                    title: const Text('Nhận giao lưu / đổi máy phim'),
                    value: _allowSwap,
                    onChanged: (v) => setState(() => _allowSwap = v),
                  ),
                  if (_allowSwap) ...[
                    const SizedBox(height: 8),
                    TextFormField(
                      controller: _swapPrefCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Dòng máy ưu tiên đổi (tùy chọn)',
                        hintText: 'VD: Leica M, medium format 6x6 hoặc lens 35mm',
                      ),
                    ),
                  ],
                  const SizedBox(height: 12),
                  TextFormField(
                    key: const Key('upsert_desc_input'),
                    controller: _descCtrl,
                    maxLines: 4,
                    decoration: const InputDecoration(
                      labelText: 'Mô tả chi tiết lịch sử sử dụng & phụ kiện kèm theo',
                      hintText: 'Kèm dây đeo da, cap zin, pin LR44 mới...',
                    ),
                    validator: (v) => (v == null || v.trim().length < 15)
                        ? 'Mô tả chi tiết cần tối thiểu 15 ký tự.'
                        : null,
                  ),

                  if (_errorMessage != null) ...[
                    const SizedBox(height: 12),
                    Text(
                      _errorMessage!,
                      style: const TextStyle(
                        color: AnalogColors.brick,
                        fontSize: 13,
                      ),
                    ),
                  ],

                  const SizedBox(height: 20),
                  AnalogButton(
                    key: const Key('upsert_submit_listing_btn'),
                    label: widget.isEditMode
                        ? 'Lưu thay đổi tin đăng'
                        : 'Đăng bán lên Chợ AnalogHub',
                    fullWidth: true,
                    size: AnalogButtonSize.lg,
                    isLoading: _submitting || _uploadingPhotos,
                    onPressed: _submitForm,
                  ),
                ],
                ),
              ),
            ),
    );
  }
}

class _PhotoSlot {
  const _PhotoSlot({
    required this.s3Key,
    required this.previewUrl,
    this.localBytes,
  });

  final String s3Key;
  final String previewUrl;
  final Uint8List? localBytes;
}

class _UploadedPhotoTile extends StatelessWidget {
  const _UploadedPhotoTile({required this.slot, required this.onRemove});

  final _PhotoSlot slot;
  final VoidCallback onRemove;

  @override
  Widget build(BuildContext context) {
    final hasHttp =
        slot.previewUrl.startsWith('http://') ||
        slot.previewUrl.startsWith('https://');

    return SizedBox(
      width: 88,
      height: 88,
      child: Stack(
        fit: StackFit.expand,
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(10),
            child: slot.localBytes != null
                ? Image.memory(slot.localBytes!, fit: BoxFit.cover)
                : hasHttp
                ? CachedNetworkImage(
                    imageUrl: slot.previewUrl,
                    fit: BoxFit.cover,
                    errorWidget: (_, _, _) => Container(
                      color: AnalogColors.surface,
                      child: const Icon(Icons.image_outlined),
                    ),
                  )
                : Container(
                    color: AnalogColors.surface,
                    child: const Icon(Icons.image_outlined),
                  ),
          ),
          Positioned(
            top: 4,
            right: 4,
            child: InkWell(
              onTap: onRemove,
              child: Container(
                padding: const EdgeInsets.all(3),
                decoration: const BoxDecoration(
                  color: Color(0xAA191919),
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.close_rounded,
                  size: 13,
                  color: Colors.white,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _AddPhotoTile extends StatelessWidget {
  const _AddPhotoTile({
    super.key,
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(10),
      child: Container(
        width: 88,
        height: 88,
        decoration: BoxDecoration(
          color: AnalogColors.surface,
          borderRadius: BorderRadius.circular(10),
          border: Border.all(color: AnalogColors.borderStrong),
        ),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, size: 22, color: AnalogColors.terracottaCta),
            const SizedBox(height: 4),
            Text(
              label,
              style: Theme.of(context).textTheme.labelSmall?.copyWith(
                color: AnalogColors.inkSecondary,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
