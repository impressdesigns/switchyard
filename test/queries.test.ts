/// <reference types="vite/client" />
import { expect, test } from "vitest";

// Whether each one fits GitHub's schema is checked when its types are generated: see codegen.ts.
const modules = import.meta.glob("../src/github/*.ts", { eager: true }) as Record<string, Record<string, unknown>>;
const documents = Object.entries(modules).flatMap(([file, module]) =>
  Object.entries(module).flatMap(([name, value]) =>
    value instanceof String ? [{ at: `${file} ${name}`, text: value.toString() }] : [],
  ),
);

test("no variable has a name Octokit keeps for itself", () => {
  expect(documents.length).toBeGreaterThan(0);
  const taken = documents.filter(({ text }) => /\$(query|method|url)\b/.test(text)).map(({ at }) => at);
  expect(taken).toEqual([]);
});
