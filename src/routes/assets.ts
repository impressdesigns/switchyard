/** The stylesheet and scripts. They change address when they change, so a browser may keep them for good. */

import { Hono } from "hono";
import type { AppBindings } from "../app";
import { assetAt } from "../assets";

export const assets = new Hono<AppBindings>();

assets.get("/assets/:file", (c) => {
  const found = assetAt(c.req.path);
  if (!found) return c.notFound();
  return c.body(found.body, 200, {
    "Content-Type": found.type,
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  });
});
