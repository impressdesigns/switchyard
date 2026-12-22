import filter from "../client/filter.js?raw";
import { Avatar } from "../components/Avatar";
import { Filter } from "../components/Controls";
import { Layout, type Viewer } from "../components/Layout";
import { Empty, Panel } from "../components/Panel";
import { Row, Rows } from "../components/Rows";
import type { Organization } from "../github/organizations";

export function OrganizationsPage({ organizations, viewer }: { organizations: Organization[]; viewer: Viewer }) {
  return (
    <Layout title="Organizations" viewer={viewer} scripts={[filter]}>
      {organizations.length > 8 ? <Filter label="Find an organization" /> : null}
      <Panel title="Organizations" count={organizations.length}>
        {organizations.length === 0 ? (
          <Empty>The app is not installed on any organization you belong to.</Empty>
        ) : (
          <Rows>
            {organizations.map((organization) => (
              <Row
                title={organization.login}
                href={`/orgs/${organization.login}`}
                leading={<Avatar src={organization.avatarUrl} size="square" />}
                name={organization.login.toLowerCase()}
              />
            ))}
          </Rows>
        )}
      </Panel>
    </Layout>
  );
}
