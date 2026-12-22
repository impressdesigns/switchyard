/** The timeline of an issue or a pull request: its comments and what happened between them, in order. */

import { issuePath, type Person, type Pill, pullPath } from "./projects";

export interface Reaction {
  content: string;
  count: number;
  /** Whether the signed-in person gave it. */
  mine: boolean;
}

export interface Comment {
  kind: "comment";
  id: string;
  author?: Person;
  createdAt: string;
  edited: boolean;
  /** The Markdown as written, for editing. */
  body: string;
  /** HTML as GitHub renders and sanitizes it. */
  bodyHTML: string;
  /** Why it is hidden, when it is. */
  hidden?: string;
  pinned: boolean;
  reactions: Reaction[];
  can: { update: boolean; delete: boolean; hide: boolean; unhide: boolean; react: boolean; pin: boolean };
}

/** A piece of an event's sentence: plain words, a colored value, or a link. */
export type Part = string | { pill: Pill } | { text: string; href: string; state?: string; isDraft?: boolean };

export interface Event {
  kind: "event";
  actor?: Person;
  createdAt: string;
  parts: Part[];
}

/** A review of a pull request: its verdict, and what the reviewer wrote with it. */
export interface Review {
  kind: "review";
  id: string;
  author?: Person;
  createdAt: string;
  /** APPROVED, CHANGES_REQUESTED, COMMENTED or DISMISSED. */
  state: string;
  bodyHTML: string;
  /** How many comments it left on the code. */
  comments: number;
  url: string;
}

export type TimelineItem = Comment | Event | Review;

const REPOSITORY = "repository { name owner { login } }";
const ISSUE_REFERENCE = `__typename number title url state ${REPOSITORY}`;
const REFERENCE = `
  ... on Issue { ${ISSUE_REFERENCE} }
  ... on PullRequest { __typename number title url pullRequestState: state isDraft ${REPOSITORY} }
`;
const ASSIGNEE = `
  ... on User { login } ... on Bot { login } ... on Mannequin { login } ... on Organization { login }
`;

export const REACTIONS = "reactionGroups { content viewerHasReacted reactors { totalCount } }";

// Each event type with what its sentence needs. Types left out are ones GitHub's own page does not show.
const EVENTS: Record<string, string> = {
  AddedToProjectV2Event: "projectV2: project { title }",
  RemovedFromProjectV2Event: "projectV2: project { title }",
  ProjectV2ItemStatusChangedEvent: "projectV2: project { title } previousStatus status",
  ConvertedFromDraftEvent: "",
  AssignedEvent: `assignee { ${ASSIGNEE} }`,
  UnassignedEvent: `assignee { ${ASSIGNEE} }`,
  BlockedByAddedEvent: `other: blockingIssue { ${ISSUE_REFERENCE} }`,
  BlockedByRemovedEvent: `other: blockingIssue { ${ISSUE_REFERENCE} }`,
  BlockingAddedEvent: `other: blockedIssue { ${ISSUE_REFERENCE} }`,
  BlockingRemovedEvent: `other: blockedIssue { ${ISSUE_REFERENCE} }`,
  ParentIssueAddedEvent: `other: parent { ${ISSUE_REFERENCE} }`,
  ParentIssueRemovedEvent: `other: parent { ${ISSUE_REFERENCE} }`,
  SubIssueAddedEvent: `other: subIssue { ${ISSUE_REFERENCE} }`,
  SubIssueRemovedEvent: `other: subIssue { ${ISSUE_REFERENCE} }`,
  ClosedEvent: "stateReason",
  ReopenedEvent: "",
  CommentDeletedEvent: "deletedCommentAuthor { login }",
  ConnectedEvent: `source { ${REFERENCE} } linked: subject { ${REFERENCE} }`,
  DisconnectedEvent: `source { ${REFERENCE} } linked: subject { ${REFERENCE} }`,
  CrossReferencedEvent: `source { ${REFERENCE} } willCloseTarget`,
  MarkedAsDuplicateEvent: `canonical { ${REFERENCE} }`,
  UnmarkedAsDuplicateEvent: `canonical { ${REFERENCE} }`,
  ConvertedToDiscussionEvent: "discussion { title url }",
  MilestonedEvent: "milestoneTitle",
  DemilestonedEvent: "milestoneTitle",
  IssueCommentPinnedEvent: "",
  IssueCommentUnpinnedEvent: "",
  IssueFieldAddedEvent: "issueField { ... on IssueFieldCommon { name } } color value",
  IssueFieldChangedEvent:
    "issueField { ... on IssueFieldCommon { name } } newColor newValue previousColor previousValue",
  IssueFieldRemovedEvent: "issueField { ... on IssueFieldCommon { name } }",
  IssueTypeAddedEvent: "issueType { name color }",
  IssueTypeChangedEvent: "issueType { name color } prevIssueType { name color }",
  IssueTypeRemovedEvent: "issueType { name color }",
  LabeledEvent: "label { name color }",
  UnlabeledEvent: "label { name color }",
  LockedEvent: "lockReason",
  UnlockedEvent: "",
  PinnedEvent: "",
  UnpinnedEvent: "",
  ReferencedEvent: "commit { abbreviatedOid url messageHeadline }",
  RenamedTitleEvent: "currentTitle previousTitle",
  TransferredEvent: "fromRepository { nameWithOwner }",
};

const REVIEWER = `
  ... on User { login } ... on Bot { login } ... on Mannequin { login }
  ... on Team { name } ... on EnterpriseTeam { name }
`;
const COMMIT = "abbreviatedOid url messageHeadline";

// What a pull request's timeline has that an issue's does not.
const PULL_EVENTS: Record<string, string> = {
  MergedEvent: `mergeRefName commit { ${COMMIT} }`,
  ReviewRequestedEvent: `requestedReviewer { ${REVIEWER} }`,
  ReviewRequestRemovedEvent: `requestedReviewer { ${REVIEWER} }`,
  ReviewDismissedEvent: "review { author { login } }",
  HeadRefForcePushedEvent: `beforeCommit { abbreviatedOid } afterCommit { ${COMMIT} }`,
  BaseRefForcePushedEvent: `beforeCommit { abbreviatedOid } afterCommit { ${COMMIT} }`,
  HeadRefDeletedEvent: "headRefName",
  HeadRefRestoredEvent: "",
  BaseRefChangedEvent: "currentRefName previousRefName",
  BaseRefDeletedEvent: "baseRefName",
  AutomaticBaseChangeSucceededEvent: "newBase oldBase",
  ReadyForReviewEvent: "",
  ConvertToDraftEvent: "",
  AutoMergeEnabledEvent: "",
  AutoMergeDisabledEvent: "",
  AutoRebaseEnabledEvent: "",
  AutoSquashEnabledEvent: "",
  AddedToMergeQueueEvent: "",
  RemovedFromMergeQueueEvent: "",
  DeployedEvent: "deployment { environment }",
};

function page(events: Record<string, string>, more = ""): string {
  return `
  pageInfo { hasNextPage endCursor }
  nodes {
    __typename
    ... on IssueComment {
      id createdAt lastEditedAt body bodyHTML isMinimized minimizedReason isPinned
      author { login avatarUrl }
      viewerCanUpdate viewerCanDelete viewerCanMinimize viewerCanUnminimize viewerCanReact viewerCanPin
      ${REACTIONS}
    }
    ${more}
    ${Object.entries(events)
      .map(([type, fields]) => `... on ${type} { createdAt actor { login avatarUrl } ${fields} }`)
      .join("\n    ")}
  }
`;
}

/** The fields of one page of an issue's timeline. */
export const TIMELINE = page(EVENTS);

/** The fields of one page of a pull request's timeline. */
export const PULL_TIMELINE = page(
  { ...EVENTS, ...PULL_EVENTS },
  `
    ... on PullRequestCommit {
      added: commit { ${COMMIT} committedDate author { name user { login avatarUrl } } }
    }
    ... on PullRequestReview {
      id createdAt reviewState: state bodyHTML url
      author { login avatarUrl }
      comments { totalCount }
    }
  `,
);

/** Further pages of a timeline, by the id of the issue or pull request. */
export const MORE_TIMELINE = `
  query($id: ID!, $after: String!) {
    node(id: $id) {
      ... on Issue { timelineItems(first: 100, after: $after) { ${TIMELINE} } }
    }
  }
`;
export const MORE_PULL_TIMELINE = `
  query($id: ID!, $after: String!) {
    node(id: $id) {
      ... on PullRequest { timelineItems(first: 100, after: $after) { ${PULL_TIMELINE} } }
    }
  }
`;

interface ReferenceNode {
  __typename?: string;
  number?: number;
  title?: string;
  url?: string;
  state?: string;
  pullRequestState?: string;
  isDraft?: boolean;
  repository?: { name: string; owner?: { login: string } };
}

interface Named {
  name: string;
  color?: string | null;
}

export interface ReactionGroupNode {
  content: string;
  viewerHasReacted: boolean;
  reactors: { totalCount: number };
}

export interface TimelineNode {
  __typename: string;
  id?: string;
  createdAt?: string;
  lastEditedAt?: string | null;
  body?: string;
  bodyHTML?: string;
  isMinimized?: boolean;
  minimizedReason?: string | null;
  isPinned?: boolean | null;
  author?: Person | null;
  actor?: Person | null;
  viewerCanUpdate?: boolean;
  viewerCanDelete?: boolean;
  viewerCanMinimize?: boolean;
  viewerCanUnminimize?: boolean;
  viewerCanReact?: boolean;
  viewerCanPin?: boolean;
  reactionGroups?: ReactionGroupNode[] | null;
  projectV2?: { title: string } | null;
  previousStatus?: string;
  status?: string;
  assignee?: { login?: string } | null;
  other?: ReferenceNode | null;
  stateReason?: string | null;
  deletedCommentAuthor?: { login: string } | null;
  source?: ReferenceNode | null;
  linked?: ReferenceNode | null;
  willCloseTarget?: boolean;
  canonical?: ReferenceNode | null;
  discussion?: { title: string; url: string } | null;
  milestoneTitle?: string;
  issueField?: { name?: string } | null;
  color?: string | null;
  value?: string | null;
  newColor?: string | null;
  newValue?: string | null;
  previousColor?: string | null;
  previousValue?: string | null;
  issueType?: Named | null;
  prevIssueType?: Named | null;
  label?: Named | null;
  lockReason?: string | null;
  commit?: { abbreviatedOid: string; url: string; messageHeadline: string } | null;
  /** The commit of a pull request's own commit entry. */
  added?: {
    abbreviatedOid: string;
    url: string;
    messageHeadline: string;
    committedDate: string;
    author?: { name?: string | null; user?: Person | null } | null;
  } | null;
  reviewState?: string;
  url?: string;
  comments?: { totalCount: number } | null;
  mergeRefName?: string;
  requestedReviewer?: { login?: string; name?: string } | null;
  review?: { author?: { login: string } | null } | null;
  beforeCommit?: { abbreviatedOid: string } | null;
  afterCommit?: { abbreviatedOid: string; url: string; messageHeadline: string } | null;
  headRefName?: string;
  currentRefName?: string;
  previousRefName?: string;
  baseRefName?: string;
  newBase?: string;
  oldBase?: string;
  deployment?: { environment?: string | null } | null;
  currentTitle?: string;
  previousTitle?: string;
  fromRepository?: { nameWithOwner: string } | null;
}

export interface TimelinePage {
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
  nodes: (TimelineNode | null)[];
}

export function toReactions(groups: ReactionGroupNode[] | null | undefined): Reaction[] {
  return (groups ?? [])
    .map((group) => ({ content: group.content, count: group.reactors.totalCount, mine: group.viewerHasReacted }))
    .filter((group) => group.count > 0);
}

function words(value: string | null | undefined): string {
  return (value ?? "").toLowerCase().replaceAll("_", " ");
}

/** A link to another issue or pull request, to its page here. */
function reference(node: ReferenceNode | null | undefined): Part {
  if (!node?.url || node.number === undefined) return "something that can no longer be seen";
  const owner = node.repository?.owner?.login;
  const isIssue = node.__typename === "Issue";
  return {
    text: `${node.title ?? ""} ${node.repository?.name ?? ""}#${node.number}`.trim(),
    href:
      owner && node.repository ? (isIssue ? issuePath : pullPath)(owner, node.repository.name, node.number) : node.url,
    state: node.state ?? node.pullRequestState,
    isDraft: node.isDraft,
  };
}

function pill(named: Named | null | undefined, fallback = "a value"): Part {
  return { pill: { text: named?.name ?? fallback, color: named?.color ?? undefined } };
}

function commit(of: { abbreviatedOid: string; url: string; messageHeadline: string }): Part {
  return { text: `${of.abbreviatedOid} ${of.messageHeadline}`, href: of.url };
}

/** The sentence for an event, after the name of whoever did it. Nothing for an event this page does not show. */
function sentence(node: TimelineNode, issueNumber: number): Part[] | undefined {
  const project = node.projectV2?.title ?? "a project";
  const field = node.issueField?.name ?? "a field";
  const reviewer = node.requestedReviewer?.login ?? node.requestedReviewer?.name ?? "someone";
  switch (node.__typename) {
    case "AddedToProjectV2Event":
      return [`added this to ${project}`];
    case "RemovedFromProjectV2Event":
      return [`removed this from ${project}`];
    case "ProjectV2ItemStatusChangedEvent":
      return node.previousStatus
        ? [`moved this from ${node.previousStatus} to ${node.status} in ${project}`]
        : [`moved this to ${node.status} in ${project}`];
    case "ConvertedFromDraftEvent":
      return ["converted this from a draft"];
    case "AssignedEvent":
      return [`assigned ${node.assignee?.login ?? "someone"}`];
    case "UnassignedEvent":
      return [`unassigned ${node.assignee?.login ?? "someone"}`];
    case "BlockedByAddedEvent":
      return ["marked this as blocked by", reference(node.other)];
    case "BlockedByRemovedEvent":
      return ["removed the block by", reference(node.other)];
    case "BlockingAddedEvent":
      return ["marked this as blocking", reference(node.other)];
    case "BlockingRemovedEvent":
      return ["removed the block on", reference(node.other)];
    case "ParentIssueAddedEvent":
      return ["added the parent", reference(node.other)];
    case "ParentIssueRemovedEvent":
      return ["removed the parent", reference(node.other)];
    case "SubIssueAddedEvent":
      return ["added the sub-issue", reference(node.other)];
    case "SubIssueRemovedEvent":
      return ["removed the sub-issue", reference(node.other)];
    case "ClosedEvent":
      return [node.stateReason ? `closed this as ${words(node.stateReason)}` : "closed this"];
    case "ReopenedEvent":
      return ["reopened this"];
    case "CommentDeletedEvent":
      return [`deleted a comment from ${node.deletedCommentAuthor?.login ?? "someone"}`];
    case "ConnectedEvent":
      return ["linked", reference(node.linked?.number === issueNumber ? node.source : node.linked)];
    case "DisconnectedEvent":
      return ["unlinked", reference(node.linked?.number === issueNumber ? node.source : node.linked)];
    case "CrossReferencedEvent":
      return [
        node.willCloseTarget ? "linked a pull request that will close this" : "mentioned this in",
        reference(node.source),
      ];
    case "MarkedAsDuplicateEvent":
      return ["marked this as a duplicate of", reference(node.canonical)];
    case "UnmarkedAsDuplicateEvent":
      return ["marked this as not a duplicate of", reference(node.canonical)];
    case "ConvertedToDiscussionEvent":
      return node.discussion
        ? ["converted this to the discussion", { text: node.discussion.title, href: node.discussion.url }]
        : ["converted this to a discussion"];
    case "MilestonedEvent":
      return [`added this to the ${node.milestoneTitle} milestone`];
    case "DemilestonedEvent":
      return [`removed this from the ${node.milestoneTitle} milestone`];
    case "IssueCommentPinnedEvent":
      return ["pinned a comment"];
    case "IssueCommentUnpinnedEvent":
      return ["unpinned a comment"];
    case "IssueFieldAddedEvent":
      return [`set ${field} to`, pill({ name: node.value ?? "a value", color: node.color })];
    case "IssueFieldChangedEvent":
      return [
        `changed ${field} from`,
        pill({ name: node.previousValue ?? "nothing", color: node.previousColor }),
        "to",
        pill({ name: node.newValue ?? "nothing", color: node.newColor }),
      ];
    case "IssueFieldRemovedEvent":
      return [`cleared ${field}`];
    case "IssueTypeAddedEvent":
      return ["set the type to", pill(node.issueType)];
    case "IssueTypeChangedEvent":
      return ["changed the type from", pill(node.prevIssueType), "to", pill(node.issueType)];
    case "IssueTypeRemovedEvent":
      return ["removed the type", pill(node.issueType)];
    case "LabeledEvent":
      return ["added", pill(node.label, "a label")];
    case "UnlabeledEvent":
      return ["removed", pill(node.label, "a label")];
    case "LockedEvent":
      return [node.lockReason ? `locked this as ${words(node.lockReason)}` : "locked this"];
    case "UnlockedEvent":
      return ["unlocked this"];
    case "PinnedEvent":
      return ["pinned this"];
    case "UnpinnedEvent":
      return ["unpinned this"];
    case "ReferencedEvent":
      return node.commit
        ? [
            "referenced this in",
            { text: `${node.commit.abbreviatedOid} ${node.commit.messageHeadline}`, href: node.commit.url },
          ]
        : ["referenced this in a commit"];
    case "RenamedTitleEvent":
      return [`changed the title from "${node.previousTitle}" to "${node.currentTitle}"`];
    case "TransferredEvent":
      return [`transferred this from ${node.fromRepository?.nameWithOwner ?? "another repository"}`];
    case "MergedEvent":
      return node.commit
        ? [`merged this into ${node.mergeRefName} in`, commit(node.commit)]
        : [`merged this into ${node.mergeRefName}`];
    case "ReviewRequestedEvent":
      return [`requested a review from ${reviewer}`];
    case "ReviewRequestRemovedEvent":
      return [`removed the request for a review from ${reviewer}`];
    case "ReviewDismissedEvent":
      return [`dismissed the review from ${node.review?.author?.login ?? "someone"}`];
    case "HeadRefForcePushedEvent":
    case "BaseRefForcePushedEvent": {
      const which = node.__typename === "HeadRefForcePushedEvent" ? "the branch" : "the base branch";
      const from = node.beforeCommit ? ` from ${node.beforeCommit.abbreviatedOid}` : "";
      return node.afterCommit
        ? [`force-pushed ${which}${from} to`, commit(node.afterCommit)]
        : [`force-pushed ${which}`];
    }
    case "HeadRefDeletedEvent":
      return [`deleted the branch ${node.headRefName}`];
    case "HeadRefRestoredEvent":
      return ["restored the branch"];
    case "BaseRefChangedEvent":
      return [`changed the base from ${node.previousRefName} to ${node.currentRefName}`];
    case "BaseRefDeletedEvent":
      return [`deleted the base branch ${node.baseRefName ?? ""}`.trim()];
    case "AutomaticBaseChangeSucceededEvent":
      return [`moved the base from ${node.oldBase} to ${node.newBase}`];
    case "ReadyForReviewEvent":
      return ["marked this as ready for review"];
    case "ConvertToDraftEvent":
      return ["marked this as a draft"];
    case "AutoMergeEnabledEvent":
      return ["turned on auto-merge"];
    case "AutoMergeDisabledEvent":
      return ["turned off auto-merge"];
    case "AutoRebaseEnabledEvent":
      return ["turned on auto-merge by rebase"];
    case "AutoSquashEnabledEvent":
      return ["turned on auto-merge by squash"];
    case "AddedToMergeQueueEvent":
      return ["added this to the merge queue"];
    case "RemovedFromMergeQueueEvent":
      return ["removed this from the merge queue"];
    case "DeployedEvent":
      return [`deployed this to ${node.deployment?.environment ?? "an environment"}`];
    default:
      return undefined;
  }
}

/** One page of GitHub's timeline as comments and events. */
export function toTimeline(nodes: (TimelineNode | null)[], issueNumber: number): TimelineItem[] {
  const items: TimelineItem[] = [];
  for (const node of nodes) {
    if (node?.__typename === "PullRequestCommit" && node.added) {
      const by = node.added.author;
      items.push({
        kind: "event",
        // A commit's author need not have an account.
        actor: by?.user ?? (by?.name ? { login: by.name, avatarUrl: "" } : undefined),
        createdAt: node.added.committedDate,
        parts: ["added", commit(node.added)],
      });
      continue;
    }
    if (!node?.createdAt) continue;
    if (node.__typename === "IssueComment" && node.id) {
      items.push({
        kind: "comment",
        id: node.id,
        author: node.author ?? undefined,
        createdAt: node.createdAt,
        edited: Boolean(node.lastEditedAt),
        body: node.body ?? "",
        bodyHTML: node.bodyHTML ?? "",
        hidden: node.isMinimized ? (node.minimizedReason ?? "hidden") : undefined,
        pinned: node.isPinned ?? false,
        reactions: toReactions(node.reactionGroups),
        can: {
          update: node.viewerCanUpdate ?? false,
          delete: node.viewerCanDelete ?? false,
          hide: node.viewerCanMinimize ?? false,
          unhide: node.viewerCanUnminimize ?? false,
          react: node.viewerCanReact ?? false,
          pin: node.viewerCanPin ?? false,
        },
      });
      continue;
    }
    if (node.__typename === "PullRequestReview" && node.id) {
      // A review still being written belongs to its writer alone.
      if (node.reviewState === "PENDING") continue;
      items.push({
        kind: "review",
        id: node.id,
        author: node.author ?? undefined,
        createdAt: node.createdAt,
        state: node.reviewState ?? "COMMENTED",
        bodyHTML: node.bodyHTML ?? "",
        comments: node.comments?.totalCount ?? 0,
        url: node.url ?? "",
      });
      continue;
    }
    const parts = sentence(node, issueNumber);
    if (parts) items.push({ kind: "event", actor: node.actor ?? undefined, createdAt: node.createdAt, parts });
  }
  return items;
}
