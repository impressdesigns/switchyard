interface WhoProps {
  /** The person or organization. Someone whose account is gone is "ghost". */
  who?: { login: string; name?: string | null; __typename?: string } | null;
  /** Whether the login follows the name, where there is room for both. */
  both?: boolean;
}

const LOGIN = /^[A-Za-z0-9-]+$/;

/** A person or organization by the name on their profile, opening their profile here. */
export function Who({ who, both }: WhoProps) {
  if (!who) return <span class="who">ghost</span>;
  // A bot has no page, and neither has a name that is not a login.
  if (who.__typename === "Bot" || !LOGIN.test(who.login)) return <span class="who">{who.name || who.login}</span>;
  return (
    <a class="who" href={`/${who.login}`} title={who.login}>
      {who.name || who.login}
      {both && who.name ? <span class="who-login">{who.login}</span> : null}
    </a>
  );
}
