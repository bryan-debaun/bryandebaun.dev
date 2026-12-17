import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Importing a .txt file gives its contents. The Lumisona dictionary is one.
  turbopack: {
    rules: { "*.txt": { type: "text" } },
  },
  // The voice's model is read from disk, so tracing can't see it. The voice also
  // needs its library's Linux files, and only those.
  outputFileTracingIncludes: {
    "/api/lumisona/speech": [
      "./voice/model/*.onnx",
      "./node_modules/onnxruntime-node/bin/napi-v6/linux/x64/*",
    ],
  },
  outputFileTracingExcludes: {
    "/api/lumisona/speech": [
      "./node_modules/**/onnxruntime-node/bin/napi-v6/{darwin,win32}/**",
      "./node_modules/**/onnxruntime-node/bin/napi-v6/linux/arm64/**",
    ],
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "covers.openlibrary.org",
        pathname: "/b/**",
      },
    ],
  },
  // The articles section was renamed from /philosophy to /writing. Old URLs
  // (which have published, indexed articles like /philosophy/cptsd) must keep
  // working, so permanently (308) redirect them to their /writing equivalents.
  async redirects() {
    return [
      {
        source: "/philosophy",
        destination: "/writing",
        permanent: true,
      },
      {
        source: "/philosophy/:slug*",
        destination: "/writing/:slug*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
