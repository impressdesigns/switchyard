/// <reference types="vite/client" />
import { schema as published } from "@octokit/graphql-schema";
import { buildSchema, parse, validate } from "graphql";
import { expect, test } from "vitest";

// GitHub's schema, as Octokit publishes it.
const schema = buildSchema(published.idl, { assumeValid: true });
const modules = import.meta.glob("../src/github/*.ts", { eager: true }) as Record<string, Record<string, unknown>>;
const documents = Object.entries(modules).flatMap(([file, module]) =>
  Object.entries(module).flatMap(([name, value]) =>
    typeof value === "string" && /^\s*(query|mutation)\b/.test(value) ? [{ at: `${file} ${name}`, text: value }] : [],
  ),
);

// What GitHub's API has that the published schema does not have yet. An entry leaves once the package catches up.
const AHEAD = ["planningStatus", "viewerCanSetPlanningStatus", "setPullRequestStatus"];

test("every query and mutation sent to GitHub fits GitHub's schema", () => {
  expect(documents.length).toBeGreaterThan(0);
  const wrong = documents.flatMap(({ at, text }) =>
    validate(schema, parse(text)).map((error) => `${at}: ${error.message}`),
  );
  const ahead = (message: string) => AHEAD.find((name) => message.includes(`"${name}"`));
  expect(wrong.filter((message) => !ahead(message))).toEqual([]);
  expect(AHEAD.filter((name) => !wrong.some((message) => ahead(message) === name))).toEqual([]);
});

test("no variable has a name Octokit keeps for itself", () => {
  const taken = documents.filter(({ text }) => /\$(query|method|url)\b/.test(text)).map(({ at }) => at);
  expect(taken).toEqual([]);
});
