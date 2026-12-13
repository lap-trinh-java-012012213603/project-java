export type DeliveryTabKey = "nearby" | "active" | "earnings" | "account";

export interface DeliveryContactPoint {
  contactName?: string;
  contactPhone?: string;
  fullAddress?: string;
  latitude?: number;
  longitude?: number;
}

export interface AvailableDeliveryTask {
  taskId: string;
  externalTrackingId?: string | null;
  referenceType: string;
  referenceId: string;
  direction: string;
  provider: string;
  status: string;
  shippingFeeVnd: number;
  distanceToPickupKm?: number | null;
  estimatedRouteDistanceKm?: number | null;
  pickupContactAddress: DeliveryContactPoint;
  dropoffContactAddress: DeliveryContactPoint;
  pickupDeadlineAt?: string | null;
  createdAt?: string | null;
  orderCodeLabel?: string;
  itemSummaryVi?: string;
  isPreviewFallback?: boolean;
}

export interface AcceptDeliveryTaskInput {
  currentLatitude: number;
  currentLongitude: number;
  estimatedArrivalMinutes?: number;
}

export interface DeliveryTaskAcceptedResult {
  taskId: string;
  externalTrackingId?: string | null;
  referenceType: string;
  referenceId: string;
  direction: string;
  provider: string;
  assignedDriverUserId?: string;
  status: string;
  shippingFeeVnd: number;
  pickupContactAddress: DeliveryContactPoint;
  dropoffContactAddress: DeliveryContactPoint;
  pickupDeadlineAt?: string | null;
  updatedAt?: string | null;
}

export interface UpdateDeliveryTaskStatusInput {
  targetStatus: "PICKED_UP" | "IN_TRANSIT" | "DELIVERED" | string;
  latitude: number;
  longitude: number;
  proofOfDeliveryS3Key?: string;
  note?: string;
}

export interface DeliveryTaskStatusUpdatedResult {
  taskId: string;
  status?: string;
  currentStatus?: string;
  updatedAt?: string;
}

export interface DriverLocationUpdateInput {
  latitude: number;
  longitude: number;
  headingDegrees?: number;
  speedKmh?: number;
}

export interface DriverLocationUpdatedResult {
  taskId: string;
  status: string;
  latitude: number;
  longitude: number;
  persistedToDb: boolean;
  broadcastedAt: string;
}
