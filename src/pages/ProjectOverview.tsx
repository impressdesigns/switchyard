import { Avatar } from "../components/Avatar";
import { Menu, MenuLink } from "../components/Controls";
import { Layout, type Viewer } from "../components/Layout";
import { Empty } from "../components/Panel";
import { colorOf } from "../components/Pill";
import { State } from "../components/State";
import type { Overview } from "../github/project-overview";
import type { Field, Group, Item, Project } from "../github/project-views";
import { ProjectViews } from "./Project";

interface ProjectOverviewPageProps {
  organization: string;
  project: Project;
  overview: Overview;
  viewer: Viewer;
  path: string;
  query: URLSearchParams;
}

/** The choices of a field as buttons, the item's own one pressed. One press changes it. */
function Rank({ item, by, action, back }: { item: Item; by: Field; action: string; back: string }) {
  const current = item.values[by.name]?.[0];
  return (
    <form class="rank" method="post" action={action} aria-label={by.name}>
      <input type="hidden" name="item" value={item.itemId} />
      {item.contentId ? <input type="hidden" name="content" value={item.contentId} /> : null}
      <input type="hidden" name="by" value={by.name} />
      <input type="hidden" name="back" value={back} />
      {(by.edit?.options ?? []).map((option) => {
        const drawn = colorOf(option.color);
        return (
          <button
            class={["rank-choice", drawn.class].filter(Boolean).join(" ")}
            style={drawn.style}
            type="submit"
            name="value"
            value={option.id}
            aria-pressed={option.id === current?.id || option.name === current?.text ? "true" : "false"}
          >
            {option.name}
          </button>
        );
      })}
    </form>
  );
}

function OverviewItem({ item, rank }: { item: Item; rank?: { by: Field; action: string; back: string } }) {
  return (
    <li class="overview-item" id={item.itemId}>
      <State
        state={item.state ?? "OPEN"}
        stateReason={item.stateReason}
        isDraft={item.kind === "DRAFT_ISSUE" || item.isDraft}
        pull={item.kind === "PULL_REQUEST"}
      />
      <div class="overview-main">
        {item.path ? (
          <a class="overview-title" href={item.path}>
            {item.title}
          </a>
        ) : (
          <span class="overview-title">{item.title}</span>
        )}
        <div class="overview-about">
          {item.repository && item.number !== undefined ? (
            <span>
              {item.repository}#{item.number}
            </span>
          ) : null}
          {item.assignees.map((person) => (
            <span class="overview-person">
              <Avatar src={person.avatarUrl} name={person.login} size="small" /> {person.name || person.login}
            </span>
          ))}
          {item.subIssues ? (
            <span>
              {item.subIssues.completed} of {item.subIssues.total} done
            </span>
          ) : null}
          {rank ? null : item.closedAt ? <span>{item.closedAt.slice(0, 10)}</span> : null}
        </div>
      </div>
      {rank ? <Rank item={item} {...rank} /> : null}
    </li>
  );
}

function Section({
  title,
  groups,
  by,
  rank,
  none,
}: {
  title: string;
  groups: Group[];
  by?: Field;
  rank?: { by: Field; action: string; back: string };
  none: string;
}) {
  const total = groups.reduce((sum, group) => sum + group.cards.length, 0);
  return (
    <section class="overview-section">
      <h2>
        {title} <span class="project-count">{total}</span>
      </h2>
      {total === 0 ? <Empty>{none}</Empty> : null}
      {groups.map((group) => {
        const drawn = colorOf(group.color);
        return (
          <div class={["overview-group", drawn.class].filter(Boolean).join(" ")} style={drawn.style}>
            {by ? (
              <h3>
                <span class="overview-dot" />
                {group.name} <span class="project-count">{group.cards.length}</span>
              </h3>
            ) : null}
            <ul class="overview-items">
              {group.cards.map((item) => (
                <OverviewItem item={item} rank={rank} />
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}

/** A project as a summary: what is under way and what was lately finished, by priority or another field. */
export function ProjectOverviewPage({
  organization,
  project,
  overview,
  viewer,
  path,
  query,
}: ProjectOverviewPageProps) {
  const home = `/${organization}/projects/${project.number}`;
  const several = viewer.scope.selected.length > 1;
  const back = query.size > 0 ? `${path}?${query}` : path;
  const { by, status, started } = overview;
  const asking = (name: string, value: string) => {
    const next = new URLSearchParams(query);
    next.set(name, value);
    return `${path}?${next}`;
  };
  const rank = by && project.canEdit && by.edit?.kind === "single" ? { by, action: path, back } : undefined;
  return (
    <Layout
      title={`${project.title} overview`}
      section="Projects"
      heading={several ? `${organization} / ${project.title}` : project.title}
      viewer={viewer}
      path={path}
    >
      <div class="overview">
        <div class="project-bar">
          <ProjectViews project={project} home={home} overview />
          <span class="overview-tools">
            {overview.groupable.length > 0 ? (
              <Menu id="overview-by" label={by ? `By ${by.name}` : "Not grouped"}>
                {overview.groupable.map((field) => (
                  <MenuLink href={asking("by", field.name)}>{field.name}</MenuLink>
                ))}
                <MenuLink href={asking("by", "")}>Not grouped</MenuLink>
              </Menu>
            ) : null}
            {status ? (
              <Menu id="overview-started" label={started ? started.name : "All open"}>
                {status.options.map((option) => (
                  <MenuLink href={asking("started", option.name)}>{option.name}</MenuLink>
                ))}
                <MenuLink href={asking("started", "")}>All open</MenuLink>
              </Menu>
            ) : null}
          </span>
        </div>
        <Section
          title={started?.name ?? "Open"}
          groups={overview.underway}
          by={by}
          rank={rank}
          none="Nothing under way."
        />
        <Section
          title={`Done in the last ${overview.days} days`}
          groups={overview.done}
          by={by}
          none="Nothing finished."
        />
      </div>
    </Layout>
  );
}
