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

// The viewer's own session and request, then the deployment's build and
// service facts, all shown as read. Nothing here is a secret: a setting that
// holds one is shown only as set or not set.
status.get("/session", async (c) => {
  const session = c.get("session");
  const cf = c.req.raw.cf as IncomingRequestCfProperties | undefined;
  const version = c.env.CF_VERSION_METADATA;
  const limit = await rateLimit(github(c)).catch(() => undefined);
  const set = (value: string | undefined) => (value ? "set" : "not set");
  const groups = [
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
        ["Organization without sign-in", c.env.GITHUB_ORG],
        ["Board field", c.env.BOARD_FIELD],
        ["GitHub sign-in", c.get("client") ? "on" : "off"],
        ["Sentry", set(c.env.SENTRY_DSN)],
        ["Sentry environment", c.env.SENTRY_ENVIRONMENT],
        ["PostHog", set(c.env.POSTHOG_PROJECT_TOKEN)],
      ],
    },
    {
      title: "GitHub",
      facts: [
        ["Reached", limit ? "yes" : "no"],
        ["Requests as", session ? "the signed-in person" : "the app"],
        ["GraphQL points left this hour", limit && `${limit.remaining} of ${limit.limit}`],
        ["Allowance resets", instant(limit?.resetsAt)],
      ],
    },
  ] satisfies Parameters<typeof FactsPage>[0]["groups"];
  return render(c, <FactsPage title="Session and status" groups={groups} viewer={await viewerOf(c)} path="/session" />);
});

// The status page's old address.
status.get("/status", (c) => c.redirect("/session"));

// Every shared component, drawn with made-up data.
status.get("/components", async (c) => render(c, <ComponentsPage viewer={await viewerOf(c)} />));
