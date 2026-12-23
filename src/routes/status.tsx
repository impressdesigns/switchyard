/** Facts about the deployment and the viewer's own session, and the component gallery. */

import { Hono } from "hono";
import { type AppBindings, github, render, viewerOf } from "../app";
import { rateLimit } from "../github/work";
import { ComponentsPage } from "../pages/Components";
import { FactsPage } from "../pages/FactsPage";

export const status = new Hono<AppBindings>();

function instant(milliseconds: number | undefined): string | undefined {
  return milliseconds === undefined ? undefined : new Date(milliseconds).toISOString();
}

status.get("/healthz", (c) => c.text("ok"));

// The deployment's build and service facts, then the viewer's own session
// and request, all shown as read. Nothing here is a secret: a setting that
// holds one is shown only as set or not set.
status.get("/session", async (c) => {
  const session = c.get("session");
  const cf = c.req.raw.cf as IncomingRequestCfProperties | undefined;
  const version = c.env.CF_VERSION_METADATA;
  const limit = await rateLimit(github(c)).catch(() => undefined);
  const set = (value: string | undefined) => (value ? "set" : "not set");
  // The deployment first, then the viewer's own session and request.
  const columns = [
    [
      {
        title: "Build",
        facts: [
          ["Version", version?.id],
          ["Tag", version?.tag],
          ["Deployed", version?.timestamp],
        ],
      },
      {
        title: "Settings",
        facts: [
          ["Board field", c.env.BOARD_FIELD],
          ["Sentry", set(c.env.SENTRY_DSN)],
          ["Sentry environment", c.env.SENTRY_ENVIRONMENT],
          ["PostHog", set(c.env.POSTHOG_PROJECT_TOKEN)],
        ],
      },
      {
        title: "GitHub",
        facts: [
          ["Reached", limit ? "yes" : "no"],
          ["GraphQL points left this hour", limit && `${limit.graphql.remaining} of ${limit.graphql.limit}`],
          ["GraphQL allowance resets", instant(limit?.graphql.resetsAt)],
          ["REST requests left this hour", limit && `${limit.rest.remaining} of ${limit.rest.limit}`],
          ["REST allowance resets", instant(limit?.rest.resetsAt)],
        ],
      },
    ],
    [
      {
        title: "Session",
        facts: [
          ["GitHub login", session?.login],
          ["Access token renews", instant(session?.accessExpiresAt)],
          ["Sign-in lasts until", instant(session?.refreshExpiresAt)],
        ],
      },
      {
        title: "Request",
        facts: [
          ["Ray", c.req.header("cf-ray")],
          ["Data center", cf?.colo],
          ["Country", cf?.country],
          ["City", cf?.city],
          ["Region", cf?.region],
          ["Time zone", cf?.timezone],
          ["Network number", cf?.asn],
          ["Network", cf?.asOrganization],
          ["HTTP protocol", cf?.httpProtocol],
          ["TLS version", cf?.tlsVersion],
          ["TLS cipher", cf?.tlsCipher],
          ["Round trip, ms", cf?.clientTcpRtt],
        ],
      },
    ],
  ] satisfies Parameters<typeof FactsPage>[0]["columns"];
  return render(
    c,
    <FactsPage title="Session and status" columns={columns} viewer={await viewerOf(c)} path="/session" />,
  );
});

// Every shared component, drawn with made-up data.
status.get("/components", async (c) => render(c, <ComponentsPage viewer={await viewerOf(c)} />));
