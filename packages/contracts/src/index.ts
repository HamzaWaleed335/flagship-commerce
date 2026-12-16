
export interface OrderConfirmed {
  eventId: string;
  eventType: "OrderConfirmed";
  tenantId: string;
  orderId: string;
  occurredAt: string;
}
