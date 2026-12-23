/** The headers that limit what a page may load and do, sent with every answer. */

import { secureHeaders } from "hono/secure-headers";

/**
 * Pages show HTML that GitHub rendered and hold a session that can write, so a page may run
 * only this site's own scripts and send forms only to this site.
 */
export const security = secureHeaders({
  contentSecurityPolicy: {
    defaultSrc: ["'none'"],
    scriptSrc: ["'self'"],
    // Menus are placed, and labels colored, by style attributes. An embedded artifact brings its own styles.
    styleSrc: ["'self'", "'unsafe-inline'"],
    // Avatars and the images in comments come from GitHub's several hosts.
    imgSrc: ["'self'", "https:", "data:"],
    mediaSrc: ["https:"],
    connectSrc: ["'self'"],
    formAction: ["'self'"],
    frameAncestors: ["'none'"],
    baseUri: ["'none'"],
  },
  referrerPolicy: "same-origin",
  xFrameOptions: "DENY",
});
