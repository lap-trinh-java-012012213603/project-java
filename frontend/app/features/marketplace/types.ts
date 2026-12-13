export type ListingSortBy = "RELEVANCE" | "NEWEST" | "PRICE_ASC" | "PRICE_DESC";

export interface TechnicalSpecs {
  shutterSpeedAccuracy?: string;
  lightMeterStatus?: string;
  opticsCondition?: string;
  lightSealCondition?: string;
  mountType?: string;
  serialNumber?: string;
  [key: string]: unknown;
}

export interface ListingSearchParams {
  q?: string;
  category?: string;
  brand?: string;
  conditionGrades?: string[];
  minPriceVnd?: number;
  maxPriceVnd?: number;
  allowSwap?: boolean;
  allowPriceOffer?: boolean;
  provinceCode?: string;
  sortBy?: ListingSortBy;
  page?: number;
  size?: number;
}

export interface ListingSummary {
  listingId: string;
  sellerUserId?: string;
  slug: string;
  title: string;
  highlightedTitle?: string | null;
  category: string;
  brand: string;
  modelName: string;
  conditionGrade: string;
  priceVnd: number;
  allowPriceOffer: boolean;
  allowSwap: boolean;
  preferredSwapItems?: string | null;
  thumbnailUrl?: string | null;
  provinceCode?: string;
  districtCode?: string;
  status?: string;
  createdAt?: string;
  isDemo?: boolean;
}

export interface ListingSearchPage {
  items: ListingSummary[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface ListingImage {
  id: string;
  s3Key?: string;
  imageUrl: string;
  sortOrder: number;
}

export interface SellerProfileSummary {
  userId: string;
  fullName: string;
  avatarUrl?: string | null;
  joinedAt?: string | null;
  avgSellerRating: number;
  totalCompletedSales: number;
  itemAsDescribedRate: number;
}

export interface SellerReviewItem {
  reviewId: string;
  buyerFullName: string;
  rating: number;
  itemAsDescribed: boolean;
  comment: string;
  createdAt: string;
}

export interface ViewerOfferSummary {
  offerId: string;
  offerType: string;
  offeredPriceVnd?: number | null;
  cashTopupVnd?: number | null;
  status: string;
  expiresAt?: string | null;
}

export interface ListingDetail {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  brand: string;
  modelName: string;
  conditionGrade: string;
  technicalSpecs: TechnicalSpecs;
  priceVnd: number;
  allowPriceOffer: boolean;
  allowSwap: boolean;
  preferredSwapItems?: string | null;
  provinceCode: string;
  districtCode: string;
  status: string;
  images: ListingImage[];
  sellerProfile: SellerProfileSummary;
  sellerReviews?: SellerReviewItem[];
  activeOfferCount: number;
  viewerActiveOffer?: ViewerOfferSummary | null;
  version?: number;
  expiresAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  isDemo?: boolean;
}

export interface PresignListingImageInput {
  fileName: string;
  contentType: string;
  fileSizeBytes: number;
}

export interface PresignedImageUpload {
  objectKey: string;
  uploadPutUrl: string;
  publicPreviewUrl: string;
  expiresInSeconds: number;
}

export interface CreateListingInput {
  title: string;
  description: string;
  category: string;
  brand: string;
  modelName: string;
  conditionGrade: string;
  technicalSpecs: TechnicalSpecs;
  priceVnd: number;
  allowPriceOffer: boolean;
  allowSwap: boolean;
  preferredSwapItems?: string;
  provinceCode: string;
  districtCode: string;
  imageS3Keys: string[];
  publishImmediately?: boolean;
}

export interface UpdateListingInput {
  title: string;
  description: string;
  category: string;
  brand: string;
  modelName: string;
  conditionGrade: string;
  technicalSpecs: TechnicalSpecs;
  priceVnd: number;
  allowPriceOffer: boolean;
  allowSwap: boolean;
  preferredSwapItems?: string;
  provinceCode: string;
  districtCode: string;
  imageS3Keys: string[];
  status: string;
  version: number;
}

export type OfferType = "PRICE" | "SWAP" | "SWAP_WITH_CASH";

export interface CreateOfferInput {
  offerType: OfferType;
  offeredPriceVnd?: number;
  swapOfferedListingId?: string;
  swapItemDescription?: string;
  cashTopupVnd?: number;
  messageToSeller?: string;
}

export interface OfferCreatedResult {
  offerId: string;
  listingId: string;
  buyerUserId: string;
  sellerUserId: string;
  offerType: string;
  offeredPriceVnd?: number | null;
  swapOfferedListingId?: string | null;
  swapItemDescription?: string | null;
  cashTopupVnd?: number | null;
  counterAmountVnd?: number | null;
  status: string;
  conversationId: string;
  offerCardMessageId: string;
  expiresAt?: string | null;
  createdAt?: string | null;
}

export interface OfferSummary {
  offerId: string;
  listingId: string;
  buyer: {
    userId: string;
    fullName: string;
    avatarUrl?: string | null;
  };
  offerType: string;
  offeredPriceVnd?: number | null;
  swapOfferedListingId?: string | null;
  swapItemDescription?: string | null;
  cashTopupVnd?: number | null;
  counterAmountVnd?: number | null;
  status: string;
  expiresAt?: string | null;
  createdAt?: string | null;
}

export interface RespondOfferInput {
  action: "ACCEPT" | "REJECT" | "COUNTER" | "CANCEL";
  counterAmountVnd?: number;
  responseNote?: string;
}

export interface OfferUpdatedResult {
  offerId: string;
  listingId: string;
  offerType: string;
  offeredPriceVnd?: number | null;
  cashTopupVnd?: number | null;
  counterAmountVnd?: number | null;
  agreedAmountVnd?: number | null;
  status: string;
  expiresAt?: string | null;
  updatedAt?: string | null;
}

export type DeliveryProviderCode = "AHAMOVE" | "LALAMOVE" | "INTERNAL_DRIVER";

export interface ShippingFeeEstimate {
  estimatedFeeVnd: number;
  distanceKm: number;
  provider: DeliveryProviderCode;
  isInterProvince: boolean;
}

export interface CreateMarketOrderInput {
  listingId: string;
  acceptedOfferId?: string;
  shippingAddressId: string;
  deliveryProvider: DeliveryProviderCode;
  buyerNote?: string;
}

export interface MarketOrderCreatedResult {
  id: string;
  orderCode: string;
  buyerUserId: string;
  sellerUserId: string;
  acceptedOfferId?: string | null;
  orderType: string;
  itemTotalVnd: number;
  shippingFeeVnd: number;
  totalPayableVnd: number;
  status: string;
  paymentPurpose: string;
  paymentExpiresAt?: string | null;
  createdAt?: string | null;
}

export interface ReportListingInput {
  listingId: string;
  reasonCode: string;
  details: string;
}
