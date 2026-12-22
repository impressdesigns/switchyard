/**
 * GitHub's API as the signed-in person. The requests themselves are
 * Octokit's; this file only says who is asking and how a page reads an
 * answer.
 */

import { Octokit } from "@octokit/core";
import { GraphqlResponseError } from "@octokit/graphql";
import type { TypedDocumentString } from "./generated/graphql";

export { RequestError as GitHubError } from "@octokit/request-error";

const API_VERSION = "2026-03-10";
const USER_AGENT = "switchyard";

/** Reads and writes with one person's token, so GitHub shows and records things as them. */
type AnyDocument = TypedDocumentString<unknown, never>;
type ResultOf<Document> = Document extends TypedDocumentString<infer Result, infer _> ? Result : never;
type VariablesOf<Document> = Document extends TypedDocumentString<infer _, infer Variables> ? Variables : never;

export class GitHub {
  private constructor(private readonly octokit: Octokit) {}

  static asUser(token: string): GitHub {
    return new GitHub(new Octokit({ auth: token, userAgent: USER_AGENT }));
  }

  /** One REST call: what GitHub answered, read as JSON where it is JSON. */
  async rest<T = unknown>(method: string, path: string, body?: Record<string, unknown>): Promise<T> {
    const answer = await this.octokit.request(`${method} ${path}`, {
      ...body,
      headers: { "x-github-api-version": API_VERSION },
    });
    return answer.data as T;
  }

  /**
   * Runs a GraphQL query. With `partial`, an answer GitHub gave only in part
   * is still used: what it withheld, such as a field the caller may not read,
   * comes back empty.
   */
  async graphql<Document extends AnyDocument>(
    document: Document,
    variables: VariablesOf<Document>,
    partial = false,
  ): Promise<ResultOf<Document>> {
    try {
      return await this.octokit.graphql(document.toString(), variables as Record<string, unknown>);
    } catch (error) {
      if (!(error instanceof GraphqlResponseError)) throw error;
      const messages = (error.errors ?? []).map((each) => each.message).join("; ");
      if (partial && error.data) {
        console.warn("GitHub answered in part:", messages);
        return error.data as ResultOf<Document>;
      }
      throw new Error(`GitHub refused the request: ${messages || "no data"}`);
    }
  }
}
