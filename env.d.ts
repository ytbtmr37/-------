/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_KEY: string;
  // يمكنك إضافة متغيرات بيئة Vite الأخرى هنا
  // readonly VITE_SOME_OTHER_VAR: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}