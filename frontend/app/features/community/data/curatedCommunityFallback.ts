import type {
  ArticleDetail,
  ArticleSummary,
  CommunityComment,
  DiscussionDetail,
  DiscussionSummary,
  WorkshopItem,
} from "../types";

const DISCUSSION_TYPE_LABELS: Record<string, string> = {
  QUESTION_QA: "Hỏi đáp kỹ thuật",
  PHOTO_SHOWCASE: "Góc khoe ảnh phim",
  DISCUSSION: "Thảo luận cộng đồng",
};

export function formatDiscussionTypeLabel(type?: string | null): string {
  if (!type) return "Thảo luận";
  return DISCUSSION_TYPE_LABELS[type.toUpperCase()] || "Thảo luận cộng đồng";
}

const WORKSHOP_TYPE_LABELS: Record<string, string> = {
  PHOTOWALK: "Dạo phố chụp phim (Photowalk)",
  DARKROOM_WORKSHOP: "Thực hành buồng tối",
  DARKROOM: "Thực hành buồng tối",
  TALKSHOW: "Trò chuyện nhiếp ảnh",
};

export function formatWorkshopTypeLabel(type?: string | null): string {
  if (!type) return "Sự kiện cộng đồng";
  return WORKSHOP_TYPE_LABELS[type.toUpperCase()] || "Buổi giao lưu nhiếp ảnh";
}

const DAY_MS = 24 * 60 * 60 * 1000;

export const CURATED_ARTICLES: ArticleDetail[] = [
  {
    id: "demo-article-do-sang",
    slug: "bi-quyet-do-sang-cho-nguoi-moi-chup-phim",
    title: "Bí quyết đo sáng vùng tối cho phim âm bản màu (C-41)",
    category: "SHOOTING_GUIDE",
    coverImageUrl:
      "https://images.unsplash.com/photo-1452780212940-6f5c0d14d848?auto=format&fit=crop&w=1400&q=85",
    contentMarkdown: `### Vì sao phim âm bản màu sợ thiếu sáng hơn dư sáng?

Khác với cảm biến máy ảnh số (dễ mất chi tiết vùng sáng gắt khi dư sáng), phim âm bản màu như **Kodak Gold 200**, **Ultramax 400** hay **Portra 400** lại có độ chịu dư sáng rất rộng — lên đến +2 hoặc +3 stops.

Ngược lại, khi khung hình bị thiếu sáng quá 1 stop, lớp nhũ tương không nhận đủ ánh sáng để tạo mật độ hạt bạc, khiến ảnh khi scan phải kéo sáng lên kéo theo **hạt thô (grain)** và **ám xanh lục** ở các vùng bóng.

### Nguyên tắc 3 bước đo sáng ngoài trời

1. **Ưu tiên đo sáng vào vùng tối quan trọng** (ví dụ bóng râm trên khuôn mặt hoặc mặt tường tối bên cạnh chủ thể).
2. **Mở thêm 1 stop khi chụp ngược sáng nhẹ**: Nếu máy cơ báo đủ sáng ở 1/250s tại f/5.6, bạn hãy xoay về 1/125s để giữ khuôn mặt sáng trong trẻo.
3. **Tin vào quy tắc Sunny 16** khi pin đo sáng trên máy cơ hết bất ngờ: Trời nắng gắt để f/16 cùng tốc độ gần nhất với ISO cuộn phim.`,
    authorExpert: {
      userId: "demo-expert-hai-dang",
      fullName: "Chuyên gia Hải Đăng",
      avatarUrl: null,
    },
    stats: {
      likeCount: 128,
      bookmarkCount: 64,
      commentCount: 2,
      likedByMe: false,
      bookmarkedByMe: false,
    },
    createdAt: new Date(Date.now() - 4 * DAY_MS).toISOString(),
    isDemo: true,
  },
  {
    id: "demo-article-push-pull",
    slug: "hieu-dung-ve-trang-push-pull-khi-gui-tiem",
    title: "Hiểu đúng về tráng Push / Pull khi chụp thiếu sáng buổi tối",
    category: "FILM_CHEMISTRY",
    coverImageUrl:
      "https://images.unsplash.com/photo-1514933651103-005eec06c04b?auto=format&fit=crop&w=1400&q=85",
    contentMarkdown: `### Tráng Push (+1 / +2 stops) là gì?

Khi bạn lắp một cuộn phim **ISO 400** (như Ilford HP5 Plus hoặc Portra 400) nhưng lại đi chụp ở quán cà phê tối hay buổi diễn đêm, bạn buộc phải đặt vòng xoay ISO trên máy lên **800 (+1 stop)** hoặc **1600 (+2 stops)** để chụp được tốc độ không bị rung tay.

Khi mang cuộn phim tới phòng lab, bạn nhớ **ghi chú "Push +1"** ngay ở Bước 1 khi đặt lịch. Kỹ thuật viên sẽ kéo dài thời gian ngâm thuốc hiện hình (developer) để bù lại phần ánh sáng thiếu hụt.

### Lưu ý khi chọn Push phim

- Phim đen trắng như **Kodak Tri-X 400** và **HP5 Plus 400** phản ứng với Push cực đẹp, tăng tương phản mạnh mẽ đầy nghệ thuật.
- Không nên thay đổi ISO giữa chừng trong cùng 1 cuộn phim vì cả cuộn sẽ được tráng chung một thời gian hóa chất.`,
    authorExpert: {
      userId: "demo-expert-bao-ngoc",
      fullName: "Kỹ thuật viên Bảo Ngọc",
      avatarUrl: null,
    },
    stats: {
      likeCount: 94,
      bookmarkCount: 41,
      commentCount: 1,
      likedByMe: false,
      bookmarkedByMe: false,
    },
    createdAt: new Date(Date.now() - 8 * DAY_MS).toISOString(),
    isDemo: true,
  },
  {
    id: "demo-article-scanner-noritsu-frontier",
    slug: "so-sanh-mau-sac-may-scan-noritsu-va-fuji-frontier",
    title: "Nên chọn máy scan Noritsu hay Fuji Frontier cho từng dòng phim?",
    category: "SCANNING_TECHNIQUES",
    coverImageUrl:
      "https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?auto=format&fit=crop&w=1400&q=85",
    contentMarkdown: `### Fuji Frontier SP-3000 — Sắc da dịu, tông xanh mát hoài cổ

Nếu bạn yêu thích ảnh chân dung nhẹ nhàng hoặc nét trong trẻo mùa hè kiểu Nhật Bản, Frontier xử lý vùng highlight cực êm, tôn màu xanh lá và hồng da tự nhiên.

### Noritsu HS-1800 — Chi tiết trung thực, dải tương phản sâu

Với phong cảnh, kiến trúc hoặc cuộn **CineStill 800T**, Noritsu cho dải chuyển sáng tối rộng, màu trung tính dễ hậu kỳ và độ chi tiết vùng shadow rất tốt.`,
    authorExpert: {
      userId: "demo-expert-minh-tri",
      fullName: "Chuyên gia Minh Trí",
      avatarUrl: null,
    },
    stats: {
      likeCount: 156,
      bookmarkCount: 88,
      commentCount: 0,
      likedByMe: false,
      bookmarkedByMe: false,
    },
    createdAt: new Date(Date.now() - 11 * DAY_MS).toISOString(),
    isDemo: true,
  },
];

export function toArticleSummary(detail: ArticleDetail): ArticleSummary {
  const plainText = detail.contentMarkdown
    .replace(/#{1,6}\s+/g, "")
    .replace(/\*\*/g, "")
    .trim();
  return {
    id: detail.id,
    slug: detail.slug,
    title: detail.title,
    excerpt: plainText.slice(0, 175) + (plainText.length > 175 ? "..." : ""),
    category: detail.category,
    coverImageUrl: detail.coverImageUrl,
    authorExpert: detail.authorExpert,
    likeCount: detail.stats.likeCount,
    bookmarkCount: detail.stats.bookmarkCount,
    commentCount: detail.stats.commentCount,
    createdAt: detail.createdAt,
    isDemo: detail.isDemo,
  };
}

export const CURATED_DISCUSSIONS: DiscussionDetail[] = [
  {
    id: "demo-disc-light-leak",
    postType: "QUESTION_QA",
    title: "Ảnh bị vệt cam ở mép phải khung hình trên Canon AE-1 là do đâu?",
    bodyMarkdown:
      "Mình vừa nhận ảnh scan từ tiệm về thấy 5 tấm cuối cuộn bị một dải màu cam sáng chạy dọc bên phải khung hình. Liệu có phải máy bị hở sáng nắp lưng không ạ?",
    author: {
      userId: "demo-member-thao-vy",
      fullName: "Nguyễn Thảo Vy",
      avatarUrl: null,
    },
    acceptedAnswerCommentId: "demo-comment-qa-1",
    likeCount: 19,
    commentCount: 2,
    likedByMe: false,
    bookmarkedByMe: false,
    createdAt: new Date(Date.now() - 2 * DAY_MS).toISOString(),
    isDemo: true,
  },
  {
    id: "demo-disc-showcase-dalat",
    postType: "PHOTO_SHOWCASE",
    title: "Bình minh đồi thông Trại Mát — Kodak Gold 200 trên Nikon FM2n",
    bodyMarkdown:
      "Sáng 6h trời lạnh 14 độ nhưng ánh nắng xuyên qua màn sương lên màu ấm áp quá trời. Tấm này mình khép khẩu f/5.6 tốc 1/250s, tráng scan tại Nắng Film Lab.",
    author: {
      userId: "demo-member-gia-bao",
      fullName: "Trần Gia Bảo",
      avatarUrl: null,
    },
    attachedFrame: {
      frameId: "demo-frame-dalat-1",
      previewUrl:
        "https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1200&q=85",
    },
    likeCount: 47,
    commentCount: 1,
    likedByMe: false,
    bookmarkedByMe: false,
    createdAt: new Date(Date.now() - 1 * DAY_MS).toISOString(),
    isDemo: true,
  },
  {
    id: "demo-disc-pin-do-sang",
    postType: "QUESTION_QA",
    title: "Máy Olympus OM-1n dùng pin gì để đo sáng không bị sai số 1.35V?",
    bodyMarkdown:
      "Nghe nói dòng máy cổ dùng pin thủy ngân PX625 1.35V nay không còn sản xuất. Mọi người hay dùng pin nào thay thế mà vẫn đo sáng chuẩn ạ?",
    author: {
      userId: "demo-member-quoc-anh",
      fullName: "Phạm Quốc Anh",
      avatarUrl: null,
    },
    likeCount: 12,
    commentCount: 0,
    likedByMe: false,
    bookmarkedByMe: false,
    createdAt: new Date(Date.now() - 5 * DAY_MS).toISOString(),
    isDemo: true,
  },
];

export function toDiscussionSummary(detail: DiscussionDetail): DiscussionSummary {
  return {
    id: detail.id,
    postType: detail.postType,
    title: detail.title,
    excerpt: detail.bodyMarkdown.slice(0, 160),
    author: detail.author,
    attachedArchiveFrameId: detail.attachedFrame?.frameId || null,
    hasAcceptedAnswer: Boolean(detail.acceptedAnswerCommentId),
    likeCount: detail.likeCount,
    commentCount: detail.commentCount,
    createdAt: detail.createdAt,
    previewImageUrl: detail.attachedFrame?.previewUrl || null,
    isDemo: detail.isDemo,
  };
}

export const CURATED_COMMENTS_BY_TARGET: Record<string, CommunityComment[]> = {
  "demo-article-do-sang": [
    {
      id: "demo-comment-art-1",
      targetType: "EXPERT_ARTICLE",
      targetId: "demo-article-do-sang",
      author: { userId: "demo-user-1", fullName: "Lê Minh Khoa" },
      content: "Bài viết giải thích cực dễ hiểu! Cuộn sau mình sẽ thử đo sáng vào vùng tối theo hướng dẫn.",
      helpfulCount: 11,
      createdAt: new Date(Date.now() - 3 * DAY_MS).toISOString(),
      replies: [],
    },
  ],
  "demo-disc-light-leak": [
    {
      id: "demo-comment-qa-1",
      targetType: "DISCUSSION_POST",
      targetId: "demo-disc-light-leak",
      author: { userId: "demo-expert-hai-dang", fullName: "Chuyên gia Hải Đăng" },
      content:
        "Vệt sáng màu cam/đỏ chạy dọc mép khung hình chính là dấu hiệu ánh sáng lọt từ mặt sau nắp lưng phim (thường ở rãnh bản lề). Bạn chỉ cần mang ra tiệm thay lại bộ mút chắn sáng (light seal) khoảng 100k–150k là hết hẳn nhé.",
      helpfulCount: 24,
      createdAt: new Date(Date.now() - 1.5 * DAY_MS).toISOString(),
      replies: [],
    },
  ],
};

export const CURATED_WORKSHOPS: WorkshopItem[] = [
  {
    id: "demo-ws-photowalk-saigon",
    workshopType: "PHOTOWALK",
    title: "Photowalk Chợ Lớn sáng Chủ nhật — Săn nắng xiên phố cũ",
    descriptionMarkdown:
      "Buổi đi bộ chụp phim sáng cuối tuần cùng cộng đồng AnalogHub Sài Gòn, chia sẻ mẹo đo sáng ngược nắng và giao lưu thử máy giữa các thành viên.",
    organizer: { userId: "demo-expert-hai-dang", fullName: "Chuyên gia Hải Đăng" },
    locationAddress: "Cổng Bưu điện Quận 5, TP. Hồ Chí Minh",
    startTime: new Date(Date.now() + 4 * DAY_MS).toISOString(),
    endTime: new Date(Date.now() + 4 * DAY_MS + 3 * 60 * 60 * 1000).toISOString(),
    maxParticipants: 25,
    currentParticipants: 18,
    remainingSlots: 7,
    ticketPriceVnd: 0,
    status: "UPCOMING",
    isDemo: true,
  },
  {
    id: "demo-ws-darkroom-bw",
    workshopType: "DARKROOM_WORKSHOP",
    title: "Tự tay tráng cuộn phim Đen Trắng đầu tiên trong buồng tối",
    descriptionMarkdown:
      "Thực hành từng bước quấn phim vào reel trong túi tối, pha hóa chất D-76, xóc tank hiện hình và phơi phim chuẩn quy trình buồng tối.",
    organizer: { userId: "demo-expert-bao-ngoc", fullName: "Kỹ thuật viên Bảo Ngọc" },
    locationAddress: "Nắng Film Lab — 42 Nguyễn Văn Tráng, Quận 1",
    startTime: new Date(Date.now() + 9 * DAY_MS).toISOString(),
    endTime: new Date(Date.now() + 9 * DAY_MS + 3 * 60 * 60 * 1000).toISOString(),
    maxParticipants: 12,
    currentParticipants: 8,
    remainingSlots: 4,
    ticketPriceVnd: 250000,
    status: "UPCOMING",
    isDemo: true,
  },
];
