export type ApiResponse<T> = {
  data: T;
  role?: string;
  userId?: number;
};

export type ApiOptions = Omit<RequestInit, 'headers'> & {
  headers?: Record<string, string>;
};

export class ApiError extends Error {
  status: number;
  payload: unknown;

  constructor(message: string, status: number, payload: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.payload = payload;
  }
}

const errorMessage = (payload: unknown): string => {
  if (
    typeof payload === 'object' &&
    payload !== null &&
    'message' in payload &&
    typeof payload.message === 'string'
  ) {
    return payload.message;
  }

  return 'Request failed';
};

export async function apiRequest<T>(
  baseUrl: string,
  path: string,
  token: string | null,
  options: ApiOptions = {},
): Promise<ApiResponse<T>> {
  const { headers, ...requestOptions } = options;
  const response = await fetch(`${baseUrl.replace(/\/$/, '')}${path}`, {
    ...requestOptions,
    headers: {
      Accept: 'application/json',
      ...(requestOptions.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
  });

  const payload: unknown =
    response.status === 204 ? null : await response.json().catch(() => null);

  if (!response.ok) {
    throw new ApiError(errorMessage(payload), response.status, payload);
  }

  return {
    data: payload as T,
    role: response.headers.get('X-User-Role') ?? undefined,
    userId: Number(response.headers.get('X-User-Id')) || undefined,
  };
}
