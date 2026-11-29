export interface ApiMeta {
  timestamp?: string;
  traceId?: string;
}

export interface ApiResponse<T> {
  success: boolean;
  code: string;
  message: string;
  data: T;
  timestamp?: string;
  meta?: ApiMeta;
}

export interface ApiFieldError {
  field: string;
  rejectedValue?: unknown;
  message: string;
}

export interface ApiErrorResponse {
  success: false;
  code?: string;
  errorCode?: string;
  message: string;
  path?: string;
  timestamp?: string;
  traceId?: string;
  fieldErrors?: ApiFieldError[] | null;
}

export interface PageResponse<T> {
  items?: T[];
  item?: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  hasNext?: boolean;
  hasPrevious?: boolean;
}

export interface CursorPageResponse<T> {
  items: T[];
  nextCursor: string | null;
  hasMore: boolean;
  limit: number;
}

export function unwrapApiData<T>(payload: ApiResponse<T> | T): T {
  if (
    payload !== null &&
    typeof payload === "object" &&
    "data" in payload &&
    "success" in payload
  ) {
    return (payload as ApiResponse<T>).data;
  }
  return payload as T;
}

export function extractPageItems<T>(page?: PageResponse<T> | T[] | null): T[] {
  if (!page) return [];
  if (Array.isArray(page)) return page;
  if (Array.isArray(page.items)) return page.items;
  if (Array.isArray(page.item)) return page.item;
  return [];
}

export function normalizePageResponse<T>(
  page?: PageResponse<T> | null
): PageResponse<T> {
  if (!page) {
    return { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 };
  }
  const resolved = extractPageItems(page);
  return {
    ...page,
    items: resolved,
    item: page.item ?? resolved,
  };
}
