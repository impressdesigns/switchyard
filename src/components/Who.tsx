interface WhoProps {
  /** The person or organization. Someone whose account is gone is "ghost". */
  who?: { login: string; name?: string | null } | null;
  /** Whether the login follows the name, where there is room for both. */
  both?: boolean;
}

// A commit's author can be a bare name with no account behind it, which has no page.
const LOGIN = /^[A-Za-z0-9-]+$/;

/** A person or organization by the name on their profile, opening their profile here. */
export function Who({ who, both }: WhoProps) {
  if (!who) return <span class="who">ghost</span>;
  if (!LOGIN.test(who.login)) return <span class="who">{who.name || who.login}</span>;
  return (
    <a class="who" href={`/${who.login}`} title={who.login}>
      {who.name || who.login}
      {both && who.name ? <span class="who-login">{who.login}</span> : null}
    </a>
  );
}
