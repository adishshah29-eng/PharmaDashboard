/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // pdf-parse pulls in pdfjs-dist, which assumes real Node/browser globals
  // depending on which build gets picked. Bundling it for the restricted
  // "action-browser" runtime (used for server actions referenced by client
  // components) breaks at module-eval time. Keeping it external forces a
  // normal Node `require()` at runtime instead.
  serverExternalPackages: ["pdf-parse", "pdfjs-dist"],
};

export default nextConfig;
