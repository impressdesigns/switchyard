import { scripts } from "../assets";
import { BoardColumn } from "../components/Board";
import { Menu } from "../components/Controls";
import { ItemTable } from "../components/ItemTable";
import { Layout, type Viewer } from "../components/Layout";
import { Roadmap } from "../components/Roadmap";
import {
  type Arranged,
  type Choice,
  columnable,
  datable,
  type Field,
  groupable,
  LAYOUTS,
  type Project,
  type View,
} from "../github/project-views";

// What a card can show that a project may have no field for, in the order the View menu lists them.
const ON_EVERY_CARD = [
  "Assignees",
  "Labels",
  "Linked pull requests",
  "Reviewers",
  "Repository",
  "Milestone",
  "Type",
  "Parent issue",
  "Sub-issues progress",
  "Created",
  "Updated",
  "Closed",
];
const HIDDEN_AT_FIRST = new Set(["Created", "Updated", "Closed"]);

/** The ways into a project: its overview, then each saved view. */
export function ProjectViews({
  project,
  home,
  current,
  overview = false,
}: {
  project: Project;
  home: string;
  /** The number of the view on show. */
  current?: number;
  overview?: boolean;
}) {
  return (
    <nav class="project-views">
      <a href={`${home}/overview`} aria-current={overview ? "page" : undefined}>
        Overview
      </a>
      {project.views.map((each) => (
        <a href={`${home}/views/${each.number}`} aria-current={each.number === current ? "page" : undefined}>
          {each.name}
        </a>
      ))}
    </nav>
  );
}

interface ProjectPageProps {
  organization: string;
  project: Project;
  /** The saved view on show, when the project has one. */
  view?: View;
  choice: Choice;
  arranged: Arranged;
  viewer: Viewer;
  path: string;
  /** What the address asks for, which links on the page carry along. */
  query: URLSearchParams;
  today: string;
}

/** The fields the View menu offers, and whether each starts shown. */
function offered(
  project: Project,
  view: View | undefined,
  choice: Choice,
  arranged: Arranged,
): { name: string; shown: boolean }[] {
  const saved = new Set(view?.fields ?? []);
  const names =
    choice.layout === "board"
      ? new Set([...ON_EVERY_CARD, ...project.fields.map((field) => field.name)])
      : new Set(project.fields.map((field) => field.name));
  // An organization's issue field shows on a card whether or not the project lists it.
  if (choice.layout === "board")
    for (const group of arranged.groups)
      for (const card of group.cards) for (const name of Object.keys(card.values)) names.add(name);
  names.delete("Title");
  return [...names].map((name) => ({
    name,
    shown:
      saved.size > 0 && view?.layout === choice.layout
        ? saved.has(name)
        : choice.layout !== "board" || (name !== choice.columns && !HIDDEN_AT_FIRST.has(name)),
  }));
}

function Choose({ name, label, fields, current }: { name: string; label: string; fields: Field[]; current?: string }) {
  return (
    <label>
      {label}
      <select class="field" name={name} form="view">
        {name === "columns" ? null : <option value="">None</option>}
        {fields.map((field) => (
          <option value={field.name} selected={field.name === current}>
            {field.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function ViewMenu({
  project,
  view,
  choice,
  arranged,
  home,
}: {
  home: string;
  project: Project;
  view?: View;
  choice: Choice;
  arranged: Arranged;
}) {
  const groups = groupable(project);
  return (
    <Menu id="view-menu" label="View">
      <div class="menu-form">
        <label>
          Layout
          <select class="field" name="layout" form="view">
            {LAYOUTS.map((layout) => (
              <option value={layout} selected={layout === choice.layout}>
                {layout[0]?.toUpperCase()}
                {layout.slice(1)}
              </option>
            ))}
          </select>
        </label>
        {choice.layout === "board" ? (
          <Choose name="columns" label="Columns" fields={columnable(project)} current={choice.columns} />
        ) : (
          <Choose name="group" label="Group" fields={groups} current={choice.group} />
        )}
        {choice.layout === "roadmap" ? (
          <>
            <Choose name="start" label="Start" fields={datable(project)} current={choice.start} />
            <Choose name="end" label="End" fields={datable(project)} current={choice.end} />
          </>
        ) : null}
        <Choose name="sort" label="Sort" fields={project.fields} current={choice.sort[0]?.field} />
        <label>
          <input type="checkbox" name="desc" value="1" form="view" checked={choice.sort[0]?.descending} /> Descending
        </label>
        <Choose name="slice" label="Slice" fields={groups} current={choice.slice} />
        <label>
          <input type="checkbox" name="archived" value="1" form="view" checked={choice.archived} /> Archived
        </label>
        <button class="button" type="submit" form="view">
          Apply
        </button>
      </div>
      {project.canEdit ? (
        <form class="menu-form" method="post" action={`${home}/views`}>
          <input type="hidden" name="project" value={project.id} />
          <input type="hidden" name="view" value={view?.id} />
          <input type="hidden" name="number" value={String(view?.number ?? "")} />
          <input type="hidden" name="layout" value={choice.layout} />
          <input type="hidden" name="filter" value={choice.filter} />
          <input class="field" name="name" value={view?.name} aria-label="View name" required />
          {view ? (
            <button class="button" type="submit" name="what" value="save">
              Save view
            </button>
          ) : null}
          <button class="button" type="submit" name="what" value="new">
            Save as new view
          </button>
          {view && project.views.length > 1 ? (
            <button class="button" type="submit" name="what" value="delete">
              Delete view
            </button>
          ) : null}
        </form>
      ) : null}
      <strong>Fields</strong>
      {offered(project, view, choice, arranged).map((field) => (
        <label>
          <input type="checkbox" data-field-toggle={field.name} checked={field.shown} /> {field.name}
        </label>
      ))}
    </Menu>
  );
}

export function ProjectPage({
  organization,
  project,
  view,
  choice,
  arranged,
  viewer,
  path,
  query,
  today,
}: ProjectPageProps) {
  const home = `/${organization}/projects/${project.number}`;
  // With several organizations on show, say whose project this is.
  const several = viewer.scope.selected.length > 1;
  const board = choice.layout === "board" ? arranged.by : undefined;
  // A group for items with no value only earns its place when it has items.
  const groups = arranged.groups.filter((group) => (board && group.optionId !== "") || group.cards.length > 0);
  const dated = (name: string | undefined) =>
    choice.layout === "roadmap" ? project.fields.find((field) => field.name === name) : undefined;
  const start = dated(choice.start);
  const end = dated(choice.end);
  const table = !board && !start;
  const back = query.size > 0 ? `${path}?${query}` : path;
  const sliced = (only?: string) => {
    const next = new URLSearchParams(query);
    next.delete("only");
    if (only !== undefined) next.set("only", only);
    return `${path}?${next}`;
  };
  return (
    <Layout
      title={project.title}
      section="Projects"
      heading={several ? `${organization} / ${project.title}` : project.title}
      viewer={viewer}
      path={path}
      width="full"
      tools={<ViewMenu project={project} view={view} choice={choice} arranged={arranged} home={home} />}
      data={{
        project: project.id,
        view: `${view?.number ?? 0}.${choice.layout}`,
        ...(board ? { field: board.id, iteration: String(board.dataType === "ITERATION") } : {}),
      }}
      scripts={
        board
          ? [scripts.viewFields, scripts.boardDrag]
          : table && project.canEdit
            ? [scripts.viewFields, scripts.itemEdit]
            : [scripts.viewFields]
      }
    >
      <div class="project">
        <div class="project-bar">
          <ProjectViews project={project} home={home} current={view?.number} />
          <form id="view" class="project-filter" method="get" action={path}>
            <input
              class="field"
              type="search"
              name="q"
              value={choice.filter}
              aria-label="Filter"
              placeholder="Filter"
            />
            <button class="button" type="submit">
              Filter
            </button>
          </form>
          <span class="project-count">
            {arranged.total} {arranged.total === 1 ? "item" : "items"}
          </span>
        </div>
        {project.canEdit ? (
          <form id="items" class="project-bar" method="post" action={`${home}/items`}>
            <input type="hidden" name="project" value={project.id} />
            <input type="hidden" name="back" value={back} />
            <input
              class="field project-add"
              name="named"
              aria-label="Add an item"
              placeholder="Draft title, or repo#123"
            />
            <button class="button" type="submit" name="what" value="add">
              Add
            </button>
            {table ? (
              choice.archived ? (
                <button class="button" type="submit" name="what" value="restore">
                  Restore
                </button>
              ) : (
                <>
                  <button class="button" type="submit" name="what" value="archive">
                    Archive
                  </button>
                  <button class="button" type="submit" name="what" value="remove">
                    Remove
                  </button>
                </>
              )
            ) : null}
          </form>
        ) : null}
        <div class="project-body">
          {choice.slice ? (
            <nav class="project-slices">
              <strong>{choice.slice}</strong>
              <a href={sliced()} aria-current={choice.only === undefined ? "true" : undefined}>
                All
              </a>
              {arranged.slices.map((slice) => (
                <a href={sliced(slice.text)} aria-current={choice.only === slice.text ? "true" : undefined}>
                  {slice.text || `No ${choice.slice}`} <span class="project-count">{slice.count}</span>
                </a>
              ))}
            </nav>
          ) : null}
          {board ? (
            <div class="board">
              {groups.map((group) => (
                <BoardColumn column={group} columnField={board.name} />
              ))}
            </div>
          ) : start ? (
            <Roadmap groups={groups} start={start} end={end} today={today} />
          ) : (
            <ItemTable groups={groups} fields={project.fields} canEdit={project.canEdit} />
          )}
        </div>
      </div>
    </Layout>
  );
}
