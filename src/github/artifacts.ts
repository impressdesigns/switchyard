/** One artifact of an issue or pull request, with the versions GitHub keeps of it. */

import type { GitHub } from "./app";
import type { ArtifactAt } from "./issue-links";

export interface ArtifactVersion {
  version: number;
  name: string;
  body: string;
  /** HTML as GitHub renders and sanitizes it. An issue's artifact comes with it; a pull request's does not. */
  bodyHTML?: string;
  /** The commit a pull request's artifact was made for. */
  commit?: string;
  actor?: string;
  createdAt?: string;
}

export interface ArtifactHistory {
  number: number;
  type: string;
  /** Newest first. The first is the artifact as it stands. */
  versions: ArtifactVersion[];
  /** Whether GitHub keeps more versions than were read. */
  more: boolean;
}

interface VersionNode {
  version?: number;
  name?: string;
  body?: string;
  body_html?: string;
  commit_oid?: string;
  actor?: { login?: string } | null;
  created_at?: string;
}

interface Answer {
  artifact?: { number?: number; type?: string };
  versions?: VersionNode[];
  has_next_page?: boolean;
}

/** An artifact and its versions, or nothing when there is none by that number. */
export async function artifact(github: GitHub, at: ArtifactAt, number: number): Promise<ArtifactHistory | undefined> {
  let answer: Answer;
  try {
    answer = await github.rest<Answer>(
      "GET",
      `/repos/${at.owner}/${at.name}/${at.pull ? "pulls" : "issues"}/${at.issue}/artifacts/${number}?per_page=100`,
    );
  } catch (error) {
    console.warn("The artifact could not be read:", error instanceof Error ? error.message : error);
    return undefined;
  }
  const versions = (Array.isArray(answer.versions) ? answer.versions : []).map((each) => ({
    version: each.version ?? 0,
    name: each.name ?? "",
    body: each.body ?? "",
    bodyHTML: each.body_html,
    commit: each.commit_oid,
    actor: each.actor?.login,
    createdAt: each.created_at,
  }));
  if (!answer.artifact || versions.length === 0) return undefined;
  return {
    number: answer.artifact.number ?? number,
    type: answer.artifact.type ?? "",
    versions,
    more: answer.has_next_page ?? false,
  };
}

/**
 * A version's Markdown as HTML. GitHub renders and sanitizes it: what an issue's
 * artifact came with, or the same renderer asked again for a pull request's.
 * Links GitHub wrote for its own site are pointed there.
 */
export async function rendered(github: GitHub, at: ArtifactAt, version: ArtifactVersion): Promise<string> {
  const html =
    version.bodyHTML ??
    (await github.rest<string>("POST", "/markdown", {
      text: version.body,
      mode: "gfm",
      context: `${at.owner}/${at.name}`,
    }));
  return html.replace(/\b(href|src)="\/(?!\/)/g, '$1="https://github.com/');
}
