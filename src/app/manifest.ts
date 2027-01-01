import type { MetadataRoute } from "next";
import { DESCRIPTION, SITE_NAME, TOOL_NAME } from "@/lib/site";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", start_url: "/", scope: "/", display: "standalone",
    name: `${TOOL_NAME} by ${SITE_NAME}`, short_name: TOOL_NAME, description: DESCRIPTION,
    background_color: "#e9eef3", theme_color: "#e9eef3", categories: ["education", "productivity"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
