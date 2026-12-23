import type { Child } from "hono/jsx";
import type { Scope } from "../app";
import menus from "../client/menus.js?raw";
import { stylesheet } from "../styles";
import { Avatar } from "./Avatar";
import { Filter, Menu, MenuButton, MenuLink } from "./Controls";
import { Icon, type IconName } from "./Icon";

export interface Viewer {
  /** Whether this deployment has GitHub sign-in set up. */
  person: { login: string; avatarUrl: string };
  scope: Scope;
}

/** The sections of the site, in the order the navigation lists them. */
const SECTIONS = [
  { name: "Issues", path: "/issues", icon: "issue-opened" },
  { name: "Pull requests", path: "/pulls", icon: "git-pull-request" },
  { name: "Projects", path: "/projects", icon: "table" },
] as const satisfies readonly { name: string; path: string; icon: IconName }[];

// Past this many, the organization menu gets a box to find one by name.
const MANY = 8;
export type Section = (typeof SECTIONS)[number]["name"];

interface DocumentProps {
  title: string;
  /** Data the page's scripts read off the body element. */
  data?: Record<string, string>;
  /** Browser scripts, from src/client, run after the page is drawn. */
  scripts?: string[];
  children?: Child;
}

/** The bare page: the stylesheet, the body and its scripts. Most pages want Layout. */
export function Document({ title, data = {}, scripts = [], children }: DocumentProps) {
  const attributes = Object.fromEntries(Object.entries(data).map(([name, value]) => [`data-${name}`, value]));
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{title}</title>
        <style dangerouslySetInnerHTML={{ __html: stylesheet }} />
      </head>
      <body {...attributes}>
        {children}
        {scripts.map((script) => (
          <script dangerouslySetInnerHTML={{ __html: script }} />
        ))}
      </body>
    </html>
  );
}

/** Which organizations the pages show: a filter, chosen in the header. */
function OrganizationFilter({ scope, returnTo }: { scope: Scope; returnTo: string }) {
  if (scope.available.length === 0) return null;
  const selected = new Set(scope.selected);
  const label =
    scope.selected.length === 1
      ? scope.selected[0]
      : scope.selected.length === scope.available.length
        ? "All organizations"
        : `${scope.selected.length} organizations`;
  return (
    <span class="header-crumb">
      <Menu id="organizations" label={label} align="left">
        <form class="menu-form" method="post" action="/organizations" data-submit-on-close>
          <input type="hidden" name="return_to" value={returnTo} />
          {scope.available.length > MANY ? <Filter label="Find an organization" /> : null}
          {scope.available.map((organization) => (
            <label data-name={organization.login.toLowerCase()}>
              <input
                type="checkbox"
                name="organization"
                value={organization.login}
                checked={selected.has(organization.login)}
              />
              <Avatar src={organization.avatarUrl} size="square" />
              {organization.name ?? organization.login}
            </label>
          ))}
        </form>
      </Menu>
    </span>
  );
}

function Account({ viewer }: { viewer: Viewer }) {
  return (
    <Menu
      id="account"
      label={
        <>
          <Avatar src={viewer.person.avatarUrl} /> {viewer.person.login}
        </>
      }
    >
      <MenuLink href="/session" icon="pulse">
        Session and status
      </MenuLink>
      <hr />
      <form method="post" action="/auth/logout">
        <MenuButton icon="sign-out">Sign out</MenuButton>
      </form>
    </Menu>
  );
}

export interface LayoutProps extends Omit<DocumentProps, "title"> {
  /** What the page is, for the browser's tab. */
  title?: string;
  viewer: Viewer;
  /** The page's own address, to come back to after the organizations change. */
  path?: string;
  section?: Section;
  /** Shown after the navigation, as the name of what is open. */
  heading?: string;
  /** Controls for this page, placed before the account. */
  tools?: Child;
  /** How wide the content runs: a column of text, a grid, or the whole window. */
  width?: "narrow" | "wide" | "full";
}

/** A page with the site's header. Its children are the page's content. */
export function Layout({
  title,
  viewer,
  path = "/",
  section,
  heading,
  tools,
  width = "narrow",
  children,
  scripts = [],
  ...document
}: LayoutProps) {
  return (
    <Document title={title ? `${title} · Switchyard` : "Switchyard"} scripts={[menus, ...scripts]} {...document}>
      <header class="header">
        <a class="header-brand" href="/">
          Switchyard
        </a>
        <OrganizationFilter scope={viewer.scope} returnTo={path} />
        <nav class="header-nav">
          {SECTIONS.map((entry) => (
            <a href={entry.path} aria-current={entry.name === section ? "page" : undefined}>
              <Icon name={entry.icon} />
              {entry.name}
            </a>
          ))}
        </nav>
        {heading ? <h1 class="header-crumb">{heading}</h1> : null}
        <span class="header-tools">
          {tools}
          <Account viewer={viewer} />
        </span>
      </header>
      <div id="notice" class="notice" role="alert" />
      <main class={`content content-${width}`}>
        <div class="inner">{children}</div>
      </main>
    </Document>
  );
}
