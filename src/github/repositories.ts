/** One repository: what it is, for the page that gathers its issues and pull requests. */

import type { GitHub } from "./app";
import { graphql } from "./generated";
import { missing } from "./item";

export interface Repository {
  organization: string;
  name: string;
  description?: string;
  url: string;
  private: boolean;
  archived: boolean;
  /** Whether issues can be opened in it by the signed-in person. */
  canOpenIssues: boolean;
}

export const REPOSITORY = graphql(`
  query Repository($owner: String!, $name: String!) {
    repository(owner: $owner, name: $name) {
      name description url isPrivate isArchived hasIssuesEnabled viewerCanCreateIssues
      owner { login }
    }
  }
`);

/** The repository by that name, or nothing when there is none the caller may see. */
export async function repository(github: GitHub, owner: string, name: string): Promise<Repository | undefined> {
  const answer = await github.graphql(REPOSITORY, { owner, name }, true).catch((error: unknown) => {
    if (missing(error)) return undefined;
    throw error;
  });
  const found = answer?.repository;
  if (!found) return undefined;
  return {
    organization: found.owner.login,
    name: found.name,
    description: found.description ?? undefined,
    url: found.url,
    private: found.isPrivate,
    archived: found.isArchived,
    canOpenIssues: (found.hasIssuesEnabled && found.viewerCanCreateIssues) ?? false,
  };
}
