import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  async redirects() {
    return [
      { source: "/platform", destination: "/platform/overview", permanent: false },
      { source: "/super-admin", destination: "/super-admin/overview", permanent: false },
      { source: "/tenant", destination: "/tenant/ten_sst/overview", permanent: false },
      { source: "/tenant/:tenantId", destination: "/tenant/:tenantId/overview", permanent: false },
      { source: "/tenant-super-admin", destination: "/tenant-super-admin/ten_sst/overview", permanent: false },
      {
        source: "/tenant-super-admin/:tenantId",
        destination: "/tenant-super-admin/:tenantId/overview",
        permanent: false,
      },
      { source: "/tenant-landing", destination: "/tenant-landing/ten_sst", permanent: false },
      { source: "/ui-components", destination: "/ui-components/design-system", permanent: false },
      { source: "/ui-components/overview", destination: "/ui-components/design-system", permanent: false },
    ];
  },
};

export default nextConfig;
