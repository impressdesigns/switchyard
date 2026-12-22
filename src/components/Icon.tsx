import check from "@primer/octicons/build/svg/check-16.svg?raw";
import checkCircleFill from "@primer/octicons/build/svg/check-circle-fill-16.svg?raw";
import comment from "@primer/octicons/build/svg/comment-16.svg?raw";
import dotFill from "@primer/octicons/build/svg/dot-fill-16.svg?raw";
import merged from "@primer/octicons/build/svg/git-merge-16.svg?raw";
import pullRequest from "@primer/octicons/build/svg/git-pull-request-16.svg?raw";
import pullRequestClosed from "@primer/octicons/build/svg/git-pull-request-closed-16.svg?raw";
import pullRequestDraft from "@primer/octicons/build/svg/git-pull-request-draft-16.svg?raw";
import issueClosed from "@primer/octicons/build/svg/issue-closed-16.svg?raw";
import issueDraft from "@primer/octicons/build/svg/issue-draft-16.svg?raw";
import issueOpened from "@primer/octicons/build/svg/issue-opened-16.svg?raw";
import linkExternal from "@primer/octicons/build/svg/link-external-16.svg?raw";
import markGithub from "@primer/octicons/build/svg/mark-github-16.svg?raw";
import pulse from "@primer/octicons/build/svg/pulse-16.svg?raw";
import signOut from "@primer/octicons/build/svg/sign-out-16.svg?raw";
import skip from "@primer/octicons/build/svg/skip-16.svg?raw";
import table from "@primer/octicons/build/svg/table-16.svg?raw";
import triangleDown from "@primer/octicons/build/svg/triangle-down-16.svg?raw";
import xCircleFill from "@primer/octicons/build/svg/x-circle-fill-16.svg?raw";
import { raw } from "hono/html";

// GitHub's own icons, from Octicons, under the names Octicons gives them. Add one here to use it.
const ICONS = {
  check,
  "check-circle-fill": checkCircleFill,
  comment,
  "dot-fill": dotFill,
  "git-merge": merged,
  "git-pull-request": pullRequest,
  "git-pull-request-closed": pullRequestClosed,
  "git-pull-request-draft": pullRequestDraft,
  "issue-closed": issueClosed,
  "issue-draft": issueDraft,
  "issue-opened": issueOpened,
  "link-external": linkExternal,
  "mark-github": markGithub,
  pulse,
  "sign-out": signOut,
  skip,
  table,
  "triangle-down": triangleDown,
  "x-circle-fill": xCircleFill,
} as const;

export type IconName = keyof typeof ICONS;

interface IconProps {
  name: IconName;
  size?: number;
  /** What it says, when it stands alone with no words beside it. */
  label?: string;
}

export function Icon({ name, size = 16, label }: IconProps) {
  // Each file is one svg element; its shapes go inside ours.
  const shapes = ICONS[name].replace(/^<svg[^>]*>|<\/svg>\s*$/g, "");
  return (
    <svg
      class="icon"
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="currentColor"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : "true"}
    >
      {raw(shapes)}
    </svg>
  );
}
