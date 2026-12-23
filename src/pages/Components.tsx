import filter from "../client/filter.js?raw";
import viewFields from "../client/view-fields.js?raw";
import { Avatar } from "../components/Avatar";
import { BoardColumn } from "../components/Board";
import { Filter, GitHubMark, Menu } from "../components/Controls";
import { Facts } from "../components/Facts";
import { ItemTable } from "../components/ItemTable";
import { Layout, type Viewer } from "../components/Layout";
import { Empty, Panel, PanelGrid } from "../components/Panel";
import { Pill, Pills } from "../components/Pill";
import { Progress } from "../components/Progress";
import { Roadmap } from "../components/Roadmap";
import { Row, Rows } from "../components/Rows";
import { State } from "../components/State";
import type { Field, Group } from "../github/project-views";

const AVATAR = "https://github.com/octocat.png?size=48";

const FIELDS: [Field, ...Field[]] = [
  { id: "title", name: "Title", dataType: "TITLE", options: [] },
  { id: "assignees", name: "Assignees", dataType: "ASSIGNEES", options: [] },
  { id: "target", name: "Target", dataType: "DATE", options: [] },
];

const COLUMN: Group = {
  optionId: "sample",
  name: "In progress",
  description: "Being worked on",
  color: "ORANGE",
  cards: [
    {
      itemId: "sample-1",
      values: { Target: [{ text: "2026-01-20", start: "2026-01-20" }] },
      kind: "ISSUE",
      title: "A card with everything on it",
      number: 12,
      url: "#",
      repository: "app",
      state: "OPEN",
      createdAt: "2026-01-02T00:00:00Z",
      assignees: [{ login: "octocat", avatarUrl: AVATAR }],
      reviewers: [],
      type: { text: "Epic", color: "BLUE" },
      fields: [{ field: "Priority", text: "High", color: "RED" }],
      labels: [{ text: "bug", color: "d73a4a" }],
      milestone: "Launch",
      parent: { repository: "app", number: 2, title: "The bigger thing", url: "#", state: "OPEN" },
      subIssues: { total: 4, completed: 1, percentCompleted: 25 },
      pullRequests: [{ repository: "app", number: 15, title: "Do it", url: "#", state: "OPEN", isDraft: true }],
    },
    {
      itemId: "sample-2",
      values: {},
      kind: "DRAFT_ISSUE",
      title: "A draft with nothing else",
      assignees: [],
      reviewers: [],
      fields: [],
      labels: [],
      pullRequests: [],
    },
  ],
};

/**
 * Every shared component with made-up data. Look here before writing markup
 * for a page: if a component nearly fits, extend it.
 */
export function ComponentsPage({ viewer }: { viewer: Viewer }) {
  return (
    <Layout
      title="Components"
      heading="Components"
      viewer={viewer}
      path="/components"
      width="wide"
      scripts={[filter, viewFields]}
      tools={
        <Menu id="example-menu" label="Menu">
          A menu's choices go here.
        </Menu>
      }
    >
      <PanelGrid>
        <Panel title="Panel with rows" count={2} action={{ label: "An action", href: "#" }}>
          <Rows>
            <Row title="A row" href="#" about="A quieter second line" trailing="3 items" name="a row" />
            <Row
              title="A row with more"
              href="#"
              leading={<Avatar src={AVATAR} size="square" />}
              badge={<Pill text="Draft" quiet />}
              name="a row with more"
            />
          </Rows>
        </Panel>
        <Panel title="Empty panel" count={0}>
          <Empty>What a panel says when it has nothing to list.</Empty>
        </Panel>
        <Panel title="Facts">
          <Facts
            facts={[
              ["A label", "a value"],
              ["A number", 42],
              ["Nothing read", undefined],
            ]}
          />
        </Panel>
        <Panel title="Pills, states and progress">
          <Empty>
            <Pills>
              {["BLUE", "GRAY", "GREEN", "ORANGE", "PINK", "PURPLE", "RED", "YELLOW"].map((color) => (
                <Pill text={color.toLowerCase()} color={color} />
              ))}
              <Pill text="a label" color="d73a4a" />
              <Pill text="no color" />
            </Pills>
            <p>
              <State state="OPEN" /> open <State state="OPEN" isDraft /> draft <State state="CLOSED" /> closed{" "}
              <State state="MERGED" /> merged <State state="CLOSED" stateReason="NOT_PLANNED" /> not planned
            </p>
            <Progress completed={1} total={4} percent={25} />
          </Empty>
        </Panel>
        <Panel title="Controls and avatars">
          <Empty>
            <Filter label="Filter the rows in the first panel" />
            <p>
              <button class="button" type="button">
                A button
              </button>
            </p>
            <p>
              <a class="button button-primary" href="/components">
                <GitHubMark /> A primary button
              </a>
            </p>
            <Avatar src={AVATAR} name="octocat" /> <Avatar src={AVATAR} name="octocat" size="small" outlined />{" "}
            <Avatar src={AVATAR} name="octocat" size="square" />
          </Empty>
        </Panel>
        <BoardColumn column={COLUMN} columnField="Status" />
      </PanelGrid>
      <ItemTable groups={[COLUMN]} fields={FIELDS} />
      <Roadmap groups={[COLUMN]} start={FIELDS[2] ?? FIELDS[0]} today="2026-01-10" />
    </Layout>
  );
}
