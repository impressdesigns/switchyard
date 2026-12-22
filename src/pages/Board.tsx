import boardDrag from "../client/board-drag.js?raw";
import viewFields from "../client/view-fields.js?raw";
import { BoardColumn } from "../components/Board";
import { Menu } from "../components/Controls";
import { Layout, type Viewer } from "../components/Layout";
import type { Board } from "../github/projects";

// Fields every card can carry, in the order the View menu lists them. Those
// in HIDDEN_AT_FIRST start switched off, as they do on GitHub's own boards.
const BUILT_IN = [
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

/** Every field the View menu offers: the board's own, the built-in ones, then whatever the cards carry. */
function viewFieldsOf(board: Board): { name: string; shown: boolean }[] {
  const names = new Set([board.field.name, ...BUILT_IN]);
  for (const column of board.columns)
    for (const card of column.cards) for (const value of card.fields) if (value.field) names.add(value.field);
  return [...names].map((name) => ({ name, shown: name !== board.field.name && !HIDDEN_AT_FIRST.has(name) }));
}

function ViewMenu({ board }: { board: Board }) {
  return (
    <Menu label="View">
      <strong>Fields</strong>
      {viewFieldsOf(board).map((field) => (
        <label>
          <input type="checkbox" data-field-toggle={field.name} checked={field.shown} /> {field.name}
        </label>
      ))}
    </Menu>
  );
}

interface BoardPageProps {
  organization: string;
  board: Board;
  viewer: Viewer;
  path: string;
}

export function BoardPage({ organization, board, viewer, path }: BoardPageProps) {
  // A column for cards with no value only earns its place when it has cards.
  const columns = board.columns.filter((column) => column.optionId !== "" || column.cards.length > 0);
  // With several organizations on show, say whose board this is.
  const several = (viewer.scope?.selected.length ?? 1) > 1;
  return (
    <Layout
      title={board.title}
      section="Projects"
      heading={several ? `${organization} / ${board.title}` : board.title}
      viewer={viewer}
      path={path}
      width="full"
      tools={<ViewMenu board={board} />}
      data={{ project: board.projectId, field: board.field.id }}
      scripts={[viewFields, boardDrag]}
    >
      <div class="board">
        {columns.map((column) => (
          <BoardColumn column={column} columnField={board.field.name} />
        ))}
      </div>
    </Layout>
  );
}
