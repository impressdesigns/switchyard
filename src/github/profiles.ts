/** A person's or an organization's profile, as GitHub shows it to the signed-in person. */

import type { GitHub } from "./app";
import { graphql } from "./generated";

export interface Profile {
  kind: "person" | "organization";
  login: string;
  name?: string;
  avatarUrl: string;
  url: string;
  /** A person's bio, or an organization's description. */
  about?: string;
  company?: string;
  location?: string;
  website?: string;
}

export const PROFILE = graphql(`
  query Profile($login: String!) {
    repositoryOwner(login: $login) {
      __typename login avatarUrl url
      ... on User { name bio company location websiteUrl }
      ... on Organization { name description location websiteUrl }
    }
  }
`);

/** The profile by that login, or nothing when GitHub knows no such person or organization. */
export async function profile(github: GitHub, login: string): Promise<Profile | undefined> {
  const answer = await github.graphql(PROFILE, { login }, true).catch(() => undefined);
  const found = answer?.repositoryOwner;
  if (!found) return undefined;
  const person = found.__typename === "User";
  return {
    kind: person ? "person" : "organization",
    login: found.login,
    name: ("name" in found ? found.name : undefined) ?? undefined,
    avatarUrl: found.avatarUrl,
    url: found.url,
    about: ("bio" in found ? found.bio : "description" in found ? found.description : undefined) ?? undefined,
    company: ("company" in found ? found.company : undefined) ?? undefined,
    location: ("location" in found ? found.location : undefined) ?? undefined,
    website: ("websiteUrl" in found ? found.websiteUrl : undefined) ?? undefined,
  };
}
