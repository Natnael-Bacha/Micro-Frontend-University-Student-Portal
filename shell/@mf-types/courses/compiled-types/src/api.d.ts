export type ApiResponse<T> = {
    data: T;
    role?: string;
    userId?: number;
};
export type ApiOptions = Omit<RequestInit, 'headers'> & {
    headers?: Record<string, string>;
};
export declare class ApiError extends Error {
    status: number;
    payload: unknown;
    constructor(message: string, status: number, payload: unknown);
}
export declare function apiRequest<T>(baseUrl: string, path: string, token: string | null, options?: ApiOptions): Promise<ApiResponse<T>>;
