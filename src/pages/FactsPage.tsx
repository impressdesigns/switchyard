import { type Fact, Facts } from "../components/Facts";
import { Layout, type Viewer } from "../components/Layout";
import { Panel } from "../components/Panel";

export interface FactGroup {
  title: string;
  facts: Fact[];
}

/** A page of plain facts in groups, such as the build's or the session's, in columns side by side. */
export function FactsPage({
  title,
  columns,
  viewer,
  path,
}: {
  title: string;
  columns: FactGroup[][];
  viewer: Viewer;
  path: string;
}) {
  return (
    <Layout title={title} heading={title} viewer={viewer} path={path} width="wide">
      <div class="panel-columns">
        {columns.map((groups) => (
          <div class="panel-column">
            {groups.map((group) => (
              <Panel title={group.title}>
                <Facts facts={group.facts} />
              </Panel>
            ))}
          </div>
        ))}
      </div>
    </Layout>
  );
}
