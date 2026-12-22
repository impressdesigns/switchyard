/** The organizations a signed-in person can open here. */

import type { GitHub } from "./app";

export interface Organization {
  login: string;
  avatarUrl: string;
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
  for (let page = 1, seen = 0; ; page++) {
    const answer = await github.json<InstallationsAnswer>("GET", `/user/installations?per_page=100&page=${page}`);
    for (const installation of answer.installations) {
      if (installation.target_type === "Organization" && installation.account) {
        found.push({ login: installation.account.login, avatarUrl: installation.account.avatar_url });
      }
    }
    seen += answer.installations.length;
    if (answer.installations.length === 0 || seen >= answer.total_count) break;
  }
  return found.sort((a, b) => a.login.localeCompare(b.login, "en", { sensitivity: "base" }));
}
