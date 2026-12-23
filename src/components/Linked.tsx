import type { Linked } from "../github/issues";
import type { Person } from "../github/projects";
import { Avatar } from "./Avatar";
import { State } from "./State";
import { Who } from "./Who";

/** People by picture and name, as a side column lists them. */
export function People({ people }: { people: Person[] }) {
  return (
    <>
      {people.map((person) => (
        <span class="side-person">
          <Avatar src={person.avatarUrl} size="small" /> <Who who={person} />
        </span>
      ))}
    </>
  );
}

/** Other issues and pull requests, each with its state and a link to its page. */
export function LinkedList({ items }: { items: Linked[] }) {
  return (
    <>
      {items.map((item) => (
        <span class="linked">
          <State {...item} />
          <a href={item.path ?? item.url} title={`${item.repository ?? ""} #${item.number}`}>
            {item.title}
          </a>
        </span>
      ))}
    </>
  );
}
