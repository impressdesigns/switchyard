import type { CodegenConfig } from "@graphql-codegen/cli";

// Every query and mutation in src/github is checked against GitHub's schema,
// as Octokit publishes it, and given the type of its variables and its answer.
const config: CodegenConfig = {
  schema: ["node_modules/@octokit/graphql-schema/schema.graphql", "src/github/schema-ahead.graphql"],
  documents: ["src/github/*.ts"],
  ignoreNoDocuments: true,
  generates: {
    "src/github/generated/": {
      preset: "client",
      presetConfig: { fragmentMasking: false },
      config: {
        documentMode: "string",
        useTypeImports: true,
        enumsAsTypes: true,
        skipTypename: true,
        defaultScalarType: "unknown",
        scalars: {
          ID: "string",
          Base64String: "string",
          BigInt: "string",
          Date: "string",
          DateTime: "string",
          GitObjectID: "string",
          GitRefname: "string",
          GitSSHRemote: "string",
          GitTimestamp: "string",
          HTML: "string",
          PreciseDateTime: "string",
          URI: "string",
          X509Certificate: "string",
        },
      },
    },
  },
};

export default config;
