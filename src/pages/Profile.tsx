import { Avatar } from "../components/Avatar";
import { Layout, type Viewer } from "../components/Layout";
import { PanelRow } from "../components/Panel";
import type { Profile } from "../github/profiles";
import type { Work } from "../github/work";
import { WorkPanel } from "./Dashboard";
import { listPath } from "./List";

interface ProfilePageProps {
  profile: Profile;
  work: Work;
  /** Whether the lists reach over several organizations, so rows name theirs. */
  several: boolean;
  viewer: Viewer;
}

/** A person or an organization: who they are, and what of theirs is open. */
export function ProfilePage({ profile, work, several, viewer }: ProfilePageProps) {
  const person = profile.kind === "person";
  const of = person ? `author:${profile.login}` : `org:${profile.login}`;
  const facts = [profile.company, profile.location].filter(Boolean);
  return (
    <Layout title={profile.name ?? profile.login} viewer={viewer} path={`/${profile.login}`} width="full">
      <header class="profile">
        <Avatar src={profile.avatarUrl} size={person ? undefined : "square"} />
        <div class="profile-who">
          <h1 class="profile-name">
            {profile.name ?? profile.login}
            {profile.name ? <span class="profile-login">{profile.login}</span> : null}
          </h1>
          {profile.about ? <p class="profile-about">{profile.about}</p> : null}
          <p class="profile-facts">
            {facts.join(" · ")}
            {facts.length > 0 ? " · " : ""}
            {profile.website && /^https?:\/\//.test(profile.website) ? (
              <>
                <a href={profile.website} target="_blank" rel="noopener noreferrer">
                  {profile.website.replace(/^https?:\/\//, "")}
                </a>
                {" · "}
              </>
            ) : null}
            <a href={profile.url} target="_blank" rel="noopener noreferrer">
              GitHub
            </a>
          </p>
        </div>
      </header>
      <PanelRow>
        <WorkPanel
          title={person ? "Asked to review" : "Waiting on your review"}
          list={work.reviewRequested}
          empty="Nothing is waiting on a review."
          all={listPath(
            "pull request",
            `is:open ${person ? `review-requested:${profile.login}` : `${of} review-requested:@me`}`,
          )}
          several={several}
        />
        <WorkPanel
          title={person ? "Assigned" : "Assigned to you"}
          list={work.assigned}
          empty="Nothing open is assigned."
          all={listPath("issue", `is:open ${person ? `assignee:${profile.login}` : `${of} assignee:@me`}`)}
          several={several}
        />
        <WorkPanel
          title="Open issues"
          list={work.issues}
          empty="There are no open issues."
          all={listPath("issue", `is:open ${of}`)}
          several={several}
        />
        <WorkPanel
          title="Open pull requests"
          list={work.pullRequests}
          empty="There are no open pull requests."
          all={listPath("pull request", `is:open ${of}`)}
          several={several}
        />
      </PanelRow>
    </Layout>
  );
}
