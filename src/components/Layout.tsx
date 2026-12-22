import type { Child } from "hono/jsx";
import { stylesheet } from "../styles";
import { Avatar } from "./Avatar";

export interface Viewer {
  /** Whether this deployment has GitHub sign-in set up. */
  signInOffered: boolean;
  person?: { login: string; avatarUrl: string };
}

/** The sections every organization has, in the order the navigation lists them. */
const SECTIONS = [{ name: "Projects", path: "/projects" }] as const;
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

function Account({ viewer }: { viewer: Viewer }) {
  if (!viewer.signInOffered) return null;
  if (!viewer.person) {
    return (
      <a class="account" href="/auth/github/login">
        Sign in with GitHub
      </a>
    );
  }
  return (
    <form class="account" method="post" action="/auth/logout">
      <a class="account" href="/session" title="Your session">
        <Avatar src={viewer.person.avatarUrl} />
        {viewer.person.login}
      </a>
      <button class="button" type="submit">
        Sign out
      </button>
    </form>
  );
}

export interface LayoutProps extends Omit<DocumentProps, "title"> {
  /** What the page is, for the browser's tab. */
  title?: string;
  viewer: Viewer;
  /** The organization the page is about. Without one, the page has no navigation. */
  organization?: string;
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
  organization,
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
        {organization ? (
          <>
            <a class="header-crumb" href="/orgs" title="Switch organization">
              {organization}
            </a>
            <nav class="header-nav">
              {SECTIONS.map((entry) => (
                <a
                  href={`/orgs/${organization}${entry.path}`}
                  aria-current={entry.name === section ? "page" : undefined}
                >
                  {entry.name}
                </a>
              ))}
            </nav>
          </>
        ) : null}
        {heading ? <h1 class="header-crumb">{heading}</h1> : null}
        <span class="header-tools">
          {tools}
          <a href="/status">Status</a>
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
