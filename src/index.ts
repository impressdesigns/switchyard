import * as Sentry from "@sentry/cloudflare";
import { Hono } from "hono";
import type { AppBindings } from "./app";
import { GitHubError } from "./github/app";
import { security } from "./middleware/security";
import { session } from "./middleware/session";
import { problem } from "./problems";
import { artifacts } from "./routes/artifacts";
import { assets } from "./routes/assets";
import { auth } from "./routes/auth";
import { dashboard } from "./routes/dashboard";
import { issues } from "./routes/issues";
import { labelRoutes } from "./routes/labels";
import { lists } from "./routes/lists";
import { profiles } from "./routes/profiles";
import { projects } from "./routes/projects";
import { pullRequests } from "./routes/pull-requests";
import { repositories } from "./routes/repositories";
import { status } from "./routes/status";

const app = new Hono<AppBindings>();

app.use(security);

// The stylesheet and scripts are the same for everyone, and the sign-in page needs them too.
app.route("/", assets);

app.use(session);

// One file per section of the site. A new section is added here.
app.route("/", auth);
app.route("/", dashboard);
app.route("/", projects);
app.route("/", lists);
app.route("/", labelRoutes);
app.route("/", artifacts);
app.route("/", issues);
app.route("/", pullRequests);
app.route("/", status);
app.route("/", repositories);
app.route("/", profiles);

app.onError((error, c) => {
  if (error instanceof GitHubError) {
    Sentry.logger.error("GitHub refused a request", {
      status: error.status,
      path: new URL(error.request.url).pathname,
      body: JSON.stringify(error.response?.data ?? ""),
    });
    return problem(c, 502, "GitHub refused the request", error.message);
  }
  return problem(c, 500, "Something went wrong", error.message);
});

app.notFound((c) => problem(c, 404, "There is no page here", "Or it is one you cannot see."));

export default app;
