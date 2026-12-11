import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // postgres n'est chargé que côté serveur, via import dynamique.
  serverExternalPackages: ["postgres"],
};

export default nextConfig;
