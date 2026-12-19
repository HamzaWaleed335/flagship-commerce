
export type InternalServiceName = "catalog" | "order";

export type InternalHttpMethod =
  | "GET"
  | "POST"
  | "PUT"
  | "PATCH"
  | "DELETE";

export interface InternalServiceRequest {
  method: InternalHttpMethod;
  path: string;
  body?: unknown;
  tenantId: string;
  userId: string;
}

export interface InternalServiceResponse<T = unknown> {
  status: number;
  data: T;
}
