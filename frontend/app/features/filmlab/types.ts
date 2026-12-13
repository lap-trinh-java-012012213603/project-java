export type LabSortBy = "DISTANCE" | "RATING" | "PRICE_ASC" | "TURNAROUND_ASC";

export interface LabSearchParams {
  q?: string;
  lat?: number;
  lon?: number;
  radiusKm?: number;
  provinceCode?: string;
  districtCode?: string;
  formats?: string[];
  processes?: string[];
  scannerModels?: string[];
  maxPriceVnd?: number;
  maxTurnaroundHours?: number;
  onlyAccepting?: boolean;
  sortBy?: LabSortBy;
  page?: number;
  size?: number;
}

export interface GeoCoordinateDto {
  lat: number;
  lon: number;
}

export interface LabSearchHitDto {
  labId: string;
  slug: string;
  name: string;
  bio?: string | null;
  fullAddress: string;
  districtCode?: string | null;
  provinceCode?: string | null;
  location?: GeoCoordinateDto | null;
  distanceKm?: number | null;
  coverImageUrl?: string | null;
  supportedFormats: string[];
  supportedProcesses: string[];
  scannerModels: string[];
  minPriceVnd?: number | null;
  maxPriceVnd?: number | null;
  estimatedTurnaroundHours?: number | null;
  isAcceptingOrders?: boolean | null;
  avgRating?: number | null;
  reviewCount?: number | null;
}

export interface LabSearchResponse {
  items: LabSearchHitDto[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface LabAutocompleteSuggestionDto {
  labId: string;
  slug: string;
  name: string;
  highlightedName?: string | null;
  shortAddress?: string | null;
  avgRating?: number | null;
  minPriceVnd?: number | null;
  isAcceptingOrders?: boolean | null;
}

export interface LabAutocompleteResponse {
  suggestions: LabAutocompleteSuggestionDto[];
}

export interface LabEntity {
  id: string;
  ownerUserId: string;
  slug: string;
  name: string;
  bio?: string | null;
  phone?: string | null;
  fullAddress: string;
  districtCode?: string | null;
  provinceCode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  operatingHours?: Record<string, unknown> | null;
  status: string;
  avgRating?: number | null;
  reviewCount?: number | null;
}

export interface ServicePackageDto {
  id: string;
  labId: string;
  categoryCode: string;
  name: string;
  filmFormat: string;
  processType: string;
  scanResolution: string;
  unitPriceVnd: number;
  estimatedHours: number;
  isActive?: boolean;
  active?: boolean;
}

export interface LabCapacityRuleDto {
  id: string;
  processType: string;
  dailyCapacityRolls?: number;
  isAcceptingOrders?: boolean;
}

export interface LabDetailResponse {
  lab: LabEntity;
  packages: ServicePackageDto[];
  capacities?: LabCapacityRuleDto[];
}

export interface FilmStockDto {
  id: string;
  code: string;
  brand: string;
  name: string;
  iso: number;
  filmFormat: string;
  processType: string;
  colorBalance?: string | null;
  grainLevel?: string | null;
  characteristicTags?: string[];
}

export interface HomeListingHitDto {
  listingId: string;
  slug: string;
  title: string;
  category: string;
  brand: string;
  modelName: string;
  conditionGrade: string;
  priceVnd: number;
  allowPriceOffer?: boolean;
  allowSwap?: boolean;
  thumbnailUrl?: string | null;
  provinceCode?: string | null;
  districtCode?: string | null;
}

export interface LabReviewDto {
  id: string;
  labId: string;
  authorName: string;
  rating: number;
  comment: string;
  filmStockLabel?: string;
  scannerLabel?: string;
  samplePhotoUrls?: string[];
  createdAt: string;
  verifiedOrder?: boolean;
}

export interface CreateLabReviewInput {
  rating: number;
  comment: string;
  filmStockLabel?: string;
  scannerLabel?: string;
  orderId?: string;
}

export interface HomeArticleSummaryDto {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  coverImageUrl?: string | null;
  authorExpert?: {
    fullName?: string;
    avatarUrl?: string | null;
  } | null;
  likeCount?: number;
  commentCount?: number;
  createdAt?: string;
}
