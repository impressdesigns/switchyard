/** The headers that limit what a page may load and do, sent with every answer. */

import type { MiddlewareHandler } from "hono";
import { secureHeaders } from "hono/secure-headers";

/**
 * Pages show HTML that GitHub rendered and hold a session that can write, so a page may run
 * only this site's own scripts and send forms only to this site.
 */
const pages = secureHeaders({
  contentSecurityPolicy: {
    defaultSrc: ["'none'"],
    scriptSrc: ["'self'"],
    // Menus are placed, and labels colored, by style attributes. An embedded artifact brings its own styles.
    styleSrc: ["'self'", "'unsafe-inline'"],
    // Avatars and the images in comments come from GitHub's several hosts.
    imgSrc: ["'self'", "https:", "data:"],
    mediaSrc: ["https:"],
    connectSrc: ["'self'"],
    // An embedded artifact is drawn in a frame of this site's own address.
    frameSrc: ["'self'"],
    formAction: ["'self'"],
    frameAncestors: ["'none'"],
    baseUri: ["'none'"],
  },
  referrerPolicy: "same-origin",
  xFrameOptions: "DENY",
});

/**
 * An embedded artifact is someone's whole page, scripts included. The `sandbox` here gives it an
 * origin of its own wherever it is opened, so it holds no session and can ask this site for nothing,
 * and the rest keeps it from loading or sending anything beyond what it carries.
 */
const embedded = secureHeaders({
  contentSecurityPolicy: {
    sandbox: ["allow-scripts"],
    defaultSrc: ["'none'"],
    scriptSrc: ["'unsafe-inline'", "'unsafe-eval'", "data:", "blob:"],
    styleSrc: ["'unsafe-inline'"],
    imgSrc: ["https:", "data:", "blob:"],
    mediaSrc: ["https:", "data:", "blob:"],
    fontSrc: ["data:"],
    connectSrc: ["data:", "blob:"],
    workerSrc: ["blob:"],
    formAction: ["'none'"],
    frameAncestors: ["'self'"],
    baseUri: ["'none'"],
  },
  referrerPolicy: "no-referrer",
  xFrameOptions: "SAMEORIGIN",
});

/** Whether an address is an embedded artifact's own page. */
export const isEmbedded = (path: string) => /\/artifacts\/[0-9]+\/embedded$/.test(path);

export const security: MiddlewareHandler = (c, next) => (isEmbedded(c.req.path) ? embedded : pages)(c, next);
