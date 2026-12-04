import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/classrooms/*/students/*/reports/pdf": ["./src/assets/fonts/*.ttf"],
  },
};

export default nextConfig;
