import type { ConsumerAiFeedback } from "@/features/archive/types";

export type AiAssistantMode = "FILM_ADVISOR" | "SCAN_CRITIQUE" | "HYBRID_QA";

export type LightingConditionCode =
  | "BRIGHT_SUNLIGHT"
  | "OVERCAST_SHADE"
  | "GOLDEN_HOUR"
  | "INDOOR_WARM"
  | "NIGHT_NEON"
  | "MIXED_LIGHTING";

export type FilmFormatCode = "FMT_135" | "FMT_120" | "FMT_SHEET";

export type PreferredColorToneCode =
  | "WARM_PASTEL"
  | "VINTAGE_GREEN"
  | "VIVID_SATURATED"
  | "CINEMATIC_TUNGSTEN"
  | "HIGH_CONTRAST_BW"
  | "FINE_GRAIN_BW";

export interface FilmStockAdvisorInput {
  shootingScenario: string;
  lightingCondition: LightingConditionCode;
  filmFormat: FilmFormatCode;
  preferredColorTone?: PreferredColorToneCode;
  maxBudgetPerRollVnd?: number;
  cameraMaxShutterSpeed?: string;
}

export interface ConsumerRecommendedFilm {
  rank: number;
  brand: string;
  name: string;
  iso: number;
  filmFormatLabel: string;
  processLabel: string;
  recommendedEiRating: number;
  exposureAdvice: string;
  scannerPairingLabel: string;
  compatibleLabsCount: number;
}

export interface ConsumerRecommendedLab {
  slug: string;
  name: string;
  fullAddress: string;
  avgRating: number;
  minPriceVnd?: number | null;
  turnaroundHours?: number | null;
  explanationVi?: string;
  processLabels: string[];
}

export interface ConsumerFilmAdvisorResult {
  advisorSummary: string;
  films: ConsumerRecommendedFilm[];
  suggestedLabs: ConsumerRecommendedLab[];
}

export interface ConsumerHybridCitation {
  knowledgeItems: Array<{
    articleSlug: string;
    title: string;
    snippet: string;
  }>;
  labItems: Array<{
    slug: string;
    name: string;
    fullAddress: string;
    minPriceVnd?: number | null;
    avgRating?: number | null;
    processLabels: string[];
  }>;
  listingItems: Array<{
    slug: string;
    title: string;
    brand: string;
    modelName: string;
    conditionLabel: string;
    priceVnd: number;
  }>;
}

export interface ConsumerRagAnswerMeta {
  abstained: boolean;
  safetyWarningAttached: boolean;
  safetyNoticeVi?: string;
}

export interface ConsumerHybridSearchResult {
  answerSummaryVi: string;
  citations: ConsumerHybridCitation;
  ragMeta?: ConsumerRagAnswerMeta;
}

export interface AiChatTurn {
  id: string;
  role: "user" | "assistant";
  mode: AiAssistantMode;
  text: string;
  createdAt: string;
  filmAdvice?: ConsumerFilmAdvisorResult;
  scanCritique?: ConsumerAiFeedback & {
    frameLabel?: string;
    rollTitle?: string;
    thumbUrl?: string | null;
  };
  hybridCitations?: ConsumerHybridCitation;
  ragMeta?: ConsumerRagAnswerMeta;
}

export interface AiSessionThread {
  id: string;
  backendSessionId?: string;
  title: string;
  mode: AiAssistantMode;
  updatedAt: string;
  turns: AiChatTurn[];
}
