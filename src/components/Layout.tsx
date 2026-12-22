import type { Child } from "hono/jsx";
import type { Scope } from "../app";
import { stylesheet } from "../styles";
import { Avatar } from "./Avatar";
import { Filter, Menu } from "./Controls";

export interface Viewer {
  /** Whether this deployment has GitHub sign-in set up. */
  signInOffered: boolean;
  person?: { login: string; avatarUrl: string };
  scope?: Scope;
}

/** The sections of the site, in the order the navigation lists them. */
const SECTIONS = [{ name: "Projects", path: "/projects" }] as const;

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
  const [only, ...others] = scope.available;
  if (!only) return null;
  if (others.length === 0) return <span class="header-crumb">{only.login}</span>;
  const selected = new Set(scope.selected);
  const label =
    scope.selected.length === scope.available.length
      ? "All organizations"
      : scope.selected.length === 1
        ? scope.selected[0]
        : `${scope.selected.length} organizations`;
  return (
    <span class="header-crumb">
      <Menu label={label} align="left">
        <form class="menu-form" method="post" action="/organizations">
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
              {organization.login}
            </label>
          ))}
          <button class="button" type="submit">
            Show these
          </button>
        </form>
      </Menu>
    </span>
  );
}

function Account({ viewer }: { viewer: Viewer }) {
  if (!viewer.signInOffered) return <a href="/session">Status</a>;
  if (!viewer.person) return <a href="/auth/github/login">Sign in with GitHub</a>;
  return (
    <Menu
      label={
        <>
          <Avatar src={viewer.person.avatarUrl} /> {viewer.person.login}
        </>
      }
    >
      <a href="/session">Session and status</a>
      <form method="post" action="/auth/logout">
        <button class="button" type="submit">
          Sign out
        </button>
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
  ...document
}: LayoutProps) {
  return (
    <Document title={title ? `${title} · Switchyard` : "Switchyard"} {...document}>
      <header class="header">
        <a class="header-brand" href="/">
          Switchyard
        </a>
        {viewer.scope ? <OrganizationFilter scope={viewer.scope} returnTo={path} /> : null}
        <nav class="header-nav">
          {SECTIONS.map((entry) => (
            <a href={entry.path} aria-current={entry.name === section ? "page" : undefined}>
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
