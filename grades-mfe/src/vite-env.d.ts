/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GRADES_API_URL: string;
  readonly VITE_COURSES_API_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
