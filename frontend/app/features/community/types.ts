export interface CommunityAuthorSummary {
  userId: string;
  fullName: string;
  avatarUrl?: string | null;
}

export interface ArticleSummary {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  coverImageUrl?: string | null;
  authorExpert: CommunityAuthorSummary;
  likeCount: number;
  bookmarkCount: number;
  commentCount: number;
  createdAt?: string | null;
  isDemo?: boolean;
}

export interface ArticleDetail {
  id: string;
  slug: string;
  title: string;
  contentMarkdown: string;
  category: string;
  coverImageUrl?: string | null;
  status?: string;
  authorExpert: CommunityAuthorSummary;
  stats: {
    likeCount: number;
    bookmarkCount: number;
    commentCount: number;
    likedByMe: boolean;
    bookmarkedByMe: boolean;
  };
  createdAt?: string | null;
  isDemo?: boolean;
}

export type DiscussionPostType = "DISCUSSION" | "QUESTION_QA" | "PHOTO_SHOWCASE";

export interface DiscussionSummary {
  id: string;
  postType: DiscussionPostType | string;
  title: string;
  excerpt: string;
  author: CommunityAuthorSummary;
  attachedArchiveFrameId?: string | null;
  hasAcceptedAnswer: boolean;
  likeCount: number;
  commentCount: number;
  createdAt?: string | null;
  previewImageUrl?: string | null;
  isDemo?: boolean;
}

export interface DiscussionDetail {
  id: string;
  postType: DiscussionPostType | string;
  title: string;
  bodyMarkdown: string;
  author: CommunityAuthorSummary;
  attachedFrame?: {
    frameId: string;
    previewUrl?: string | null;
  } | null;
  acceptedAnswerCommentId?: string | null;
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  bookmarkedByMe: boolean;
  createdAt?: string | null;
  isDemo?: boolean;
}

export interface CreateDiscussionInput {
  postType: DiscussionPostType;
  title: string;
  bodyMarkdown: string;
  attachedArchiveFrameId?: string;
}

export interface CreateArticleInput {
  title: string;
  category: string;
  coverImageS3Key?: string;
  contentMarkdown: string;
  publishImmediately?: boolean;
}

export interface WorkshopItem {
  id: string;
  workshopType: string;
  title: string;
  descriptionMarkdown: string;
  organizer: CommunityAuthorSummary;
  locationAddress: string;
  startTime: string;
  endTime: string;
  maxParticipants: number;
  currentParticipants: number;
  remainingSlots: number;
  ticketPriceVnd: number;
  status: string;
  createdAt?: string | null;
  isDemo?: boolean;
}

export interface WorkshopRegistrationResult {
  registrationId: string;
  workshopId: string;
  status: string;
  ticketPriceVnd: number;
  paymentPurpose?: string | null;
  checkinCode: string;
  createdAt?: string | null;
}

export interface CommunityComment {
  id: string;
  targetType: string;
  targetId: string;
  parentCommentId?: string | null;
  author: CommunityAuthorSummary;
  content: string;
  helpfulCount: number;
  createdAt?: string | null;
  replies: CommunityComment[];
}

export interface CreateCommentInput {
  targetType: "EXPERT_ARTICLE" | "DISCUSSION_POST" | "WORKSHOP";
  targetId: string;
  parentCommentId?: string;
  content: string;
}

export interface ToggleReactionInput {
  targetType: "EXPERT_ARTICLE" | "DISCUSSION_POST" | "COMMENT" | "WORKSHOP";
  targetId: string;
  reactionType: "LIKE" | "BOOKMARK" | "HELPFUL";
  active: boolean;
}

export interface ReactionUpdatedResult {
  targetType: string;
  targetId: string;
  reactionType: string;
  active: boolean;
  currentCount: number;
}
