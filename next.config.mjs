// Normal `npm run dev` / `npm run build` / `npm start` are unchanged. `npm run build:static` (Firebase Hosting) and the
// GitHub Pages workflow set STATIC_EXPORT=1 (plain files in /out); Pages also sets NEXT_PUBLIC_BASE_PATH=/<repository-name>.
const staticExport = process.env.STATIC_EXPORT === "1";
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(staticExport ? { output: "export" } : {}),
  ...(basePath ? { basePath } : {}),
};

export default nextConfig;
