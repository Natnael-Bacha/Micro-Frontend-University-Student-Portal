/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_AUTH_SERVICE_URL: string;
  readonly VITE_COURSES_API_URL: string;
  readonly VITE_GRADES_API_URL: string;
  readonly VITE_PAYMENTS_API_URL: string;
  readonly VITE_NOTIFICATION_SERVICE_URL: string;
  readonly VITE_COURSES_REMOTE_URL: string;
  readonly VITE_GRADES_REMOTE_URL: string;
  readonly VITE_PAYMENTS_REMOTE_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
