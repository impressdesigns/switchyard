/** What the routes that take a change share: the patterns a value must fit, and reading a form. */

import { type AppContext, organization } from "./app";

/** One of GitHub's node ids. */
export const NODE_ID = /^[A-Za-z0-9_=-]{1,200}$/;
export const REPOSITORY = /^[A-Za-z0-9._-]{1,100}$/;
export const COMMIT = /^[0-9a-f]{40,64}$/;

/** The repository an address names, when the address is well formed. */
export function repositoryOf(c: AppContext): { org: string; repo: string } | undefined {
  const org = organization(c);
  const repo = c.req.param("repo") ?? "";
  return org && REPOSITORY.test(repo) ? { org, repo } : undefined;
}

export interface Fields {
  /** The form itself, for a route whose fields have names made from ids. */
  form: FormData;
  /** A value that is not blank. */
  text: (name: string) => string | undefined;
  /** One of a fixed set of words. */
  one: <Word extends string>(name: string, allowed: readonly Word[]) => Word | undefined;
  /** A node id. */
  id: (name: string) => string | undefined;
  /** Every node id sent under a name. */
  ids: (name: string) => string[];
}

/** A posted form's fields, each read through the check its kind needs. */
export async function fields(c: AppContext): Promise<Fields> {
  const form = await c.req.formData();
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" && value.trim() !== "" ? value : undefined;
  };
  return {
    form,
    text,
    one: <Word extends string>(name: string, allowed: readonly Word[]) =>
      allowed.find((word) => word === form.get(name)),
    id: (name) => {
      const value = text(name);
      return value && NODE_ID.test(value) ? value : undefined;
    },
    ids: (name) => form.getAll(name).filter((each): each is string => typeof each === "string" && NODE_ID.test(each)),
  };
}

/** What a form's route answers when GitHub turns the change down. */
export function refused(c: AppContext, error: unknown): Response {
  return c.text(`GitHub did not make the change: ${error instanceof Error ? error.message : "unknown error"}`, 502);
}

/** What any route answers to a change that did not come from this site's own pages. */
export function crossSite(c: AppContext): Response {
  return c.text("Cross-site request refused.", 403);
}
