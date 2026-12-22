import { type Fact, Facts } from "../components/Facts";
import { Layout, type Viewer } from "../components/Layout";
import { Panel } from "../components/Panel";

export interface FactGroup {
  title: string;
  facts: Fact[];
}

/** A page of plain facts in groups, such as the build's or the session's. */
export function FactsPage({
  title,
  groups,
  viewer,
  path,
}: {
  title: string;
  groups: FactGroup[];
  viewer: Viewer;
  path: string;
}) {
  return (
    <Layout title={title} heading={title} viewer={viewer} path={path}>
      {groups.map((group) => (
        <Panel title={group.title}>
          <Facts facts={group.facts} />
        </Panel>
      ))}
    </Layout>
  );
}
