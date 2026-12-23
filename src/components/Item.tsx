import type { Child } from "hono/jsx";
import type { Selection } from "../github/issue-editing";
import type { Person, Pill as PillValue } from "../github/projects";
import { Avatar } from "./Avatar";
import { AssignSelf, ChooseMany, EditForm, PickOne } from "./Editors";
import { ActForm } from "./Form";
import { Icon } from "./Icon";
import { People } from "./Linked";
import { Pill, Pills } from "./Pill";
import { SideItem } from "./Side";

interface ItemTitleProps {
  /** The issue's or pull request's id. */
  subject: string;
  title: string;
  number: number;
  /** Where its edits post, when the person may change it. */
  action?: string;
  /** What else is changed beside the title. */
  children?: Child;
}

/** The title an issue's or pull request's page opens with, and the form that changes it. */
export function ItemTitle({ subject, title, number, action, children }: ItemTitleProps) {
  return (
    <>
      <h1 class="issue-title" id="title-shown">
        {title} <span class="issue-number">#{number}</span>
        {action ? (
          <button
            class="icon-button"
            type="button"
            title="Edit the title"
            data-shows="title-edit"
            data-hides="title-shown"
          >
            <Icon name="pencil" label="Edit the title" />
          </button>
        ) : null}
      </h1>
      {action ? (
        <div class="title-edit" id="title-edit" hidden>
          <ActForm action={action} what="title" values={{ issue: subject }}>
            <input class="field" name="title" value={title} aria-label="Title" required />
            <button class="button button-go" type="submit">
              Save
            </button>
            <button class="button" type="button" data-shows="title-shown" data-hides="title-edit">
              Cancel
            </button>
          </ActForm>
          {children}
        </div>
      ) : null}
    </>
  );
}

interface SharedSideProps {
  /** The issue or pull request, as far as the two are alike. */
  item: {
    id: string;
    assignees: Person[];
    labels: PillValue[];
    status?: string;
    statusColor?: string;
  };
  editing: { assignees?: Selection; labels?: Selection; status?: Selection };
  action: string;
  /** The signed-in person's login. */
  login: string;
}

/** The side column entries an issue and a pull request both open with: assignees, labels and status. */
export function SharedSide({ item, editing, action, login }: SharedSideProps) {
  const hidden = { issue: item.id };
  return (
    <>
      <SideItem
        title="Assignees"
        edit={
          editing.assignees ? (
            <EditForm action={action} what="assignees" hidden={hidden}>
              <ChooseMany name="id" {...editing.assignees} />
            </EditForm>
          ) : null
        }
      >
        {item.assignees.length > 0 ? (
          <People people={item.assignees} />
        ) : (
          <AssignSelf action={action} hidden={hidden} choices={editing.assignees?.options} login={login} />
        )}
      </SideItem>
      <SideItem
        title="Labels"
        edit={
          editing.labels ? (
            <EditForm action={action} what="labels" hidden={hidden}>
              <ChooseMany name="id" {...editing.labels} />
            </EditForm>
          ) : null
        }
      >
        {item.labels.length > 0 ? (
          <Pills>
            {item.labels.map((label) => (
              <Pill {...label} />
            ))}
          </Pills>
        ) : null}
      </SideItem>
      <SideItem
        title="Status"
        edit={
          editing.status ? (
            <EditForm action={action} what="status" hidden={hidden}>
              <PickOne name="id" clearable={false} {...editing.status} />
            </EditForm>
          ) : null
        }
      >
        {item.status ? <Pill text={item.status} color={item.statusColor} /> : null}
      </SideItem>
    </>
  );
}

interface SideMilestoneProps {
  subject: string;
  milestone?: string;
  editing?: Selection;
  action: string;
}

export function SideMilestone({ subject, milestone, editing, action }: SideMilestoneProps) {
  return (
    <SideItem
      title="Milestone"
      edit={
        editing ? (
          <EditForm action={action} what="milestone" hidden={{ issue: subject }}>
            <PickOne name="id" {...editing} />
          </EditForm>
        ) : null
      }
    >
      {milestone}
    </SideItem>
  );
}

/** Everyone who has taken part, as faces that open their pages. */
export function SideParticipants({ people }: { people: Person[] }) {
  return (
    <SideItem title="Participants">
      {people.length > 0 ? (
        <span class="side-people">
          {people.map((person) => (
            <a href={`/${person.login}`} title={person.name ?? person.login}>
              <Avatar src={person.avatarUrl} size="small" />
            </a>
          ))}
        </span>
      ) : null}
    </SideItem>
  );
}
