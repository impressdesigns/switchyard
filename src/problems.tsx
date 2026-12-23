/** What a route answers when it cannot do what was asked: a page for a person, JSON for a script. */

import type { AppContext } from "./app";
import { ProblemPage } from "./pages/Problem";

type Status = 400 | 401 | 403 | 404 | 500 | 502;

/** The page the request came from, when it is one of this site's own. */
function cameFrom(c: AppContext): string | undefined {
  const referer = c.req.header("Referer");
  if (!referer) return undefined;
  try {
    const from = new URL(referer);
    return from.origin === new URL(c.req.url).origin ? `${from.pathname}${from.search}` : undefined;
  } catch {
    return undefined;
  }
}

/** Says what went wrong. A browser going to a page gets a page; a script gets JSON. */
export async function problem(c: AppContext, status: Status, title: string, detail?: string): Promise<Response> {
  if (!(c.req.header("Accept") ?? "").includes("text/html")) {
    return c.json({ error: detail ? `${title}: ${detail}` : title }, status);
  }
  return c.html(`<!doctype html>${await (<ProblemPage title={title} detail={detail} back={cameFrom(c)} />)}`, status);
}

/** What a form's route answers when GitHub turns the change down. */
export function refused(c: AppContext, error: unknown): Promise<Response> {
  return problem(c, 502, "GitHub did not make the change", error instanceof Error ? error.message : undefined);
}

/** What any route answers to a change that did not come from this site's own pages. */
export function crossSite(c: AppContext): Promise<Response> {
  return problem(c, 403, "Cross-site request refused");
}

/** What a route answers to a form it cannot make sense of. */
export function unusable(c: AppContext, detail: string): Promise<Response> {
  return problem(c, 400, "That could not be done", detail);
}
