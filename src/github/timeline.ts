/** The timeline of an issue or a pull request: its comments and what happened between them, in order. */

import { graphql } from "./generated";
import { issuePath, type Person, type Pill, pullPath } from "./projects";

export interface Reaction {
  content: string;
  count: number;
  /** Whether the signed-in person gave it. */
  mine: boolean;
}

/** One change to a comment or description: who made it, when, and the text it left. */
export interface Edit {
  at: string;
  by?: string;
  text: string;
}

interface EditNodes {
  nodes?: ({ editedAt: string; editor?: { login: string } | null; diff?: string | null } | null)[] | null;
}

/** The changes GitHub keeps for a comment. One that was only written, never changed, has none to show. */
export function toEdits(edits: EditNodes | null | undefined): Edit[] {
  const kept = (edits?.nodes ?? []).flatMap((each) =>
    each ? [{ at: each.editedAt, by: each.editor?.login, text: each.diff ?? "" }] : [],
  );
  return kept.length > 1 ? kept : [];
}

export interface Comment {
  kind: "comment";
  id: string;
  author?: Person;
  createdAt: string;
  /** Each time it was changed, newest first. Empty when it never was. */
  edits: Edit[];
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
export type Part =
  string | { pill: Pill } | { text: string; href: string; state?: string; isDraft?: boolean; pull?: boolean };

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

graphql(`fragment Actor on Actor { login avatarUrl ... on User { name } ... on Organization { name } }`);
graphql(`fragment AssigneeLogin on Assignee {
  ... on User { login } ... on Bot { login } ... on Mannequin { login } ... on Organization { login }
}`);
graphql(`fragment ReviewerName on RequestedReviewer {
  ... on User { login } ... on Bot { login } ... on Mannequin { login }
  ... on Team { name } ... on EnterpriseTeam { name }
}`);
graphql(`fragment IssueReference on Issue { __typename number title url state repository { name owner { login } } }`);
graphql(`fragment Reference on ReferencedSubject {
  ...IssueReference
  ... on PullRequest { __typename number title url pullRequestState: state isDraft repository { name owner { login } } }
}`);
graphql(`fragment Reactions on Reactable { reactionGroups { content viewerHasReacted reactors { totalCount } } }`);

// A comment, and each event type with what its sentence needs. Types left out are ones GitHub's own page does not show.
graphql(`
  fragment TimelineNode on IssueTimelineItems {
    __typename
    ... on IssueComment {
      id createdAt lastEditedAt body bodyHTML isMinimized minimizedReason isPinned
      userContentEdits(first: 10) { nodes { editedAt editor { login } diff } }
      author { ...Actor }
      viewerCanUpdate viewerCanDelete viewerCanMinimize viewerCanUnminimize viewerCanReact viewerCanPin
      ...Reactions
    }
    ... on AddedToProjectV2Event { createdAt actor { ...Actor } projectV2: project { title } }
    ... on RemovedFromProjectV2Event { createdAt actor { ...Actor } projectV2: project { title } }
    ... on ProjectV2ItemStatusChangedEvent { createdAt actor { ...Actor } projectV2: project { title } previousStatus status }
    ... on ConvertedFromDraftEvent { createdAt actor { ...Actor } }
    ... on AssignedEvent { createdAt actor { ...Actor } assignee { ...AssigneeLogin } }
    ... on UnassignedEvent { createdAt actor { ...Actor } assignee { ...AssigneeLogin } }
    ... on BlockedByAddedEvent { createdAt actor { ...Actor } other: blockingIssue { ...IssueReference } }
    ... on BlockedByRemovedEvent { createdAt actor { ...Actor } other: blockingIssue { ...IssueReference } }
    ... on BlockingAddedEvent { createdAt actor { ...Actor } other: blockedIssue { ...IssueReference } }
    ... on BlockingRemovedEvent { createdAt actor { ...Actor } other: blockedIssue { ...IssueReference } }
    ... on ParentIssueAddedEvent { createdAt actor { ...Actor } other: parent { ...IssueReference } }
    ... on ParentIssueRemovedEvent { createdAt actor { ...Actor } other: parent { ...IssueReference } }
    ... on SubIssueAddedEvent { createdAt actor { ...Actor } other: subIssue { ...IssueReference } }
    ... on SubIssueRemovedEvent { createdAt actor { ...Actor } other: subIssue { ...IssueReference } }
    ... on ClosedEvent { createdAt actor { ...Actor } stateReason }
    ... on ReopenedEvent { createdAt actor { ...Actor } }
    ... on CommentDeletedEvent { createdAt actor { ...Actor } deletedCommentAuthor { login } }
    ... on ConnectedEvent { createdAt actor { ...Actor } source { ...Reference } linked: subject { ...Reference } }
    ... on DisconnectedEvent { createdAt actor { ...Actor } source { ...Reference } linked: subject { ...Reference } }
    ... on CrossReferencedEvent { createdAt actor { ...Actor } source { ...Reference } willCloseTarget }
    ... on MarkedAsDuplicateEvent { createdAt actor { ...Actor } canonical { ...Reference } }
    ... on UnmarkedAsDuplicateEvent { createdAt actor { ...Actor } canonical { ...Reference } }
    ... on ConvertedToDiscussionEvent { createdAt actor { ...Actor } discussion { title url } }
    ... on MilestonedEvent { createdAt actor { ...Actor } milestoneTitle }
    ... on DemilestonedEvent { createdAt actor { ...Actor } milestoneTitle }
    ... on IssueCommentPinnedEvent { createdAt actor { ...Actor } }
    ... on IssueCommentUnpinnedEvent { createdAt actor { ...Actor } }
    ... on IssueFieldAddedEvent { createdAt actor { ...Actor } issueField { ... on IssueFieldCommon { name } } color value }
    ... on IssueFieldChangedEvent { createdAt actor { ...Actor } issueField { ... on IssueFieldCommon { name } } newColor newValue previousColor previousValue }
    ... on IssueFieldRemovedEvent { createdAt actor { ...Actor } issueField { ... on IssueFieldCommon { name } } }
    ... on IssueTypeAddedEvent { createdAt actor { ...Actor } issueType { name color } }
    ... on IssueTypeChangedEvent { createdAt actor { ...Actor } issueType { name color } prevIssueType { name color } }
    ... on IssueTypeRemovedEvent { createdAt actor { ...Actor } issueType { name color } }
    ... on LabeledEvent { createdAt actor { ...Actor } label { name color } }
    ... on UnlabeledEvent { createdAt actor { ...Actor } label { name color } }
    ... on LockedEvent { createdAt actor { ...Actor } lockReason }
    ... on UnlockedEvent { createdAt actor { ...Actor } }
    ... on PinnedEvent { createdAt actor { ...Actor } }
    ... on UnpinnedEvent { createdAt actor { ...Actor } }
    ... on ReferencedEvent { createdAt actor { ...Actor } commit { abbreviatedOid url messageHeadline } }
    ... on RenamedTitleEvent { createdAt actor { ...Actor } currentTitle previousTitle }
    ... on TransferredEvent { createdAt actor { ...Actor } fromRepository { nameWithOwner } }
  }
`);

/** One page of an issue's timeline. */
graphql(`
  fragment IssueTimeline on IssueTimelineItemsConnection {
    pageInfo { hasNextPage endCursor }
    nodes { ...TimelineNode }
  }
`);

/** One page of a pull request's timeline: what an issue's has, and what only a pull request has. */
graphql(`
  fragment PullTimeline on PullRequestTimelineItemsConnection {
    pageInfo { hasNextPage endCursor }
    nodes {
      __typename
      ...TimelineNode
      ... on PullRequestCommit {
        added: commit { abbreviatedOid url messageHeadline committedDate author { name user { ...Actor } } }
      }
      ... on PullRequestReview {
        id createdAt reviewState: state bodyHTML url
        author { ...Actor }
        comments { totalCount }
      }
      ... on MergedEvent { createdAt actor { ...Actor } mergeRefName commit { abbreviatedOid url messageHeadline } }
      ... on ReviewRequestedEvent { createdAt actor { ...Actor } requestedReviewer { ...ReviewerName } }
      ... on ReviewRequestRemovedEvent { createdAt actor { ...Actor } requestedReviewer { ...ReviewerName } }
      ... on ReviewDismissedEvent { createdAt actor { ...Actor } review { author { login } } }
      ... on HeadRefForcePushedEvent { createdAt actor { ...Actor } beforeCommit { abbreviatedOid } afterCommit { abbreviatedOid url messageHeadline } }
      ... on BaseRefForcePushedEvent { createdAt actor { ...Actor } beforeCommit { abbreviatedOid } afterCommit { abbreviatedOid url messageHeadline } }
      ... on HeadRefDeletedEvent { createdAt actor { ...Actor } headRefName }
      ... on HeadRefRestoredEvent { createdAt actor { ...Actor } }
      ... on BaseRefChangedEvent { createdAt actor { ...Actor } currentRefName previousRefName }
      ... on BaseRefDeletedEvent { createdAt actor { ...Actor } baseRefName }
      ... on AutomaticBaseChangeSucceededEvent { createdAt actor { ...Actor } newBase oldBase }
      ... on ReadyForReviewEvent { createdAt actor { ...Actor } }
      ... on ConvertToDraftEvent { createdAt actor { ...Actor } }
      ... on AutoMergeEnabledEvent { createdAt actor { ...Actor } }
      ... on AutoMergeDisabledEvent { createdAt actor { ...Actor } }
      ... on AutoRebaseEnabledEvent { createdAt actor { ...Actor } }
      ... on AutoSquashEnabledEvent { createdAt actor { ...Actor } }
      ... on AddedToMergeQueueEvent { createdAt actor { ...Actor } }
      ... on RemovedFromMergeQueueEvent { createdAt actor { ...Actor } }
      ... on DeployedEvent { createdAt actor { ...Actor } deployment { environment } }
    }
  }
`);

/** Further pages of a timeline, by the id of the issue or pull request. */
export const MORE_TIMELINE = graphql(`
  query MoreTimeline($id: ID!, $after: String!) {
    node(id: $id) {
      ... on Issue { timelineItems(first: 100, after: $after) { ...IssueTimeline } }
    }
  }
`);
export const MORE_PULL_TIMELINE = graphql(`
  query MorePullTimeline($id: ID!, $after: String!) {
    node(id: $id) {
      ... on PullRequest { timelineItems(first: 100, after: $after) { ...PullTimeline } }
    }
  }
`);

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
  id?: string | null;
  createdAt?: string | null;
  lastEditedAt?: string | null;
  userContentEdits?: EditNodes | null;
  body?: string | null;
  bodyHTML?: string | null;
  isMinimized?: boolean | null;
  minimizedReason?: string | null;
  isPinned?: boolean | null;
  author?: Person | null;
  actor?: Person | null;
  viewerCanUpdate?: boolean | null;
  viewerCanDelete?: boolean | null;
  viewerCanMinimize?: boolean | null;
  viewerCanUnminimize?: boolean | null;
  viewerCanReact?: boolean | null;
  viewerCanPin?: boolean | null;
  reactionGroups?: ReactionGroupNode[] | null;
  projectV2?: { title: string } | null;
  previousStatus?: string | null;
  status?: string | null;
  assignee?: { login?: string } | null;
  other?: ReferenceNode | null;
  stateReason?: string | null;
  deletedCommentAuthor?: { login: string } | null;
  source?: ReferenceNode | null;
  linked?: ReferenceNode | null;
  willCloseTarget?: boolean | null;
  canonical?: ReferenceNode | null;
  discussion?: { title: string; url: string } | null;
  milestoneTitle?: string | null;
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
  reviewState?: string | null;
  url?: string | null;
  comments?: { totalCount: number } | null;
  mergeRefName?: string | null;
  requestedReviewer?: { login?: string; name?: string } | null;
  review?: { author?: { login: string } | null } | null;
  beforeCommit?: { abbreviatedOid: string } | null;
  afterCommit?: { abbreviatedOid: string; url: string; messageHeadline: string } | null;
  headRefName?: string | null;
  currentRefName?: string | null;
  previousRefName?: string | null;
  baseRefName?: string | null;
  newBase?: string | null;
  oldBase?: string | null;
  deployment?: { environment?: string | null } | null;
  currentTitle?: string | null;
  previousTitle?: string | null;
  fromRepository?: { nameWithOwner: string } | null;
}

/** Where a page of a timeline ends. */
export interface Page {
  hasNextPage: boolean;
  endCursor: string | null;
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
    pull: !isIssue,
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
        edits: toEdits(node.userContentEdits),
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
