/** The organizations a signed-in person can open here. */

import type { GitHub } from "./app";
import { present } from "./connections";
import { graphql } from "./generated";

export interface Organization {
  login: string;
  avatarUrl: string;
  /** The name on its profile, where it has one. */
  name?: string;
}

// An installation names its organization by login only, so the profile names are asked for apart.
const NAMES = graphql(`
  query OrganizationNames {
    viewer { organizations(first: 100) { nodes { login name } } }
  }
`);

async function names(github: GitHub): Promise<Map<string, string>> {
  try {
    const answer = await github.graphql(NAMES, {}, true);
    return new Map(
      present(answer.viewer?.organizations).flatMap((each) =>
        each.name ? [[each.login.toLowerCase(), each.name]] : [],
      ),
    );
  } catch (error) {
    console.warn("Organization names could not be read:", error instanceof Error ? error.message : error);
    return new Map();
  }
}

interface InstallationsAnswer {
  total_count: number;
  installations: { target_type: string; account: { login: string; avatar_url: string } | null }[];
}

/**
 * Every organization where the app is installed and the person has access:
 * GitHub answers this for the person's own token, so there is no list of
 * organizations to keep anywhere.
 */
export async function organizations(github: GitHub): Promise<Organization[]> {
  const found: Organization[] = [];
  const named = names(github);
  for (let page = 1, seen = 0; ; page++) {
    const answer = await github.rest<InstallationsAnswer>("GET", `/user/installations?per_page=100&page=${page}`);
    for (const installation of answer.installations) {
      if (installation.target_type === "Organization" && installation.account) {
        found.push({ login: installation.account.login, avatarUrl: installation.account.avatar_url });
      }
    }
    seen += answer.installations.length;
    if (answer.installations.length === 0 || seen >= answer.total_count) break;
  }
  const known = await named;
  for (const each of found) each.name = known.get(each.login.toLowerCase());
  return found.sort((a, b) => a.login.localeCompare(b.login, "en", { sensitivity: "base" }));
}
