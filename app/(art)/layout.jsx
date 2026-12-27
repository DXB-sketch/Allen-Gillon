import SiteChrome from "../../components/SiteChrome";
import { jsonLdProps, siteGraph } from "../../lib/schema.mjs";
import { hostMetadata, hostViewport } from "../../lib/seo.mjs";

// Site-wide metadata for annsartroom.com (Ann's paintings):
// metadataBase, title template, the blue-led icon set and manifest, Open
// Graph defaults and the twitter card. Each page adds its own title,
// description and canonical with pageMetadata("art", route) from
// lib/seo.mjs (docs/SEO-WIRING.md).
export const metadata = hostMetadata("art");
export const viewport = hostViewport("art");

// Static HTML with an edge cache header; see app/(main)/layout.jsx.
export const revalidate = false;

export default function ArtLayout({ children }) {
  return (
    <>
      <script {...jsonLdProps(siteGraph("art"))} />
      <SiteChrome site="art">{children}</SiteChrome>
    </>
  );
}
