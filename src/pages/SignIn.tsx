import { GitHubMark } from "../components/Controls";
import { Document } from "../components/Layout";

/** The whole page a visitor sees until they have signed in. */
export function SignInPage({ returnTo }: { returnTo: string }) {
  const href = returnTo === "/" ? "/auth/github/login" : `/auth/github/login?return_to=${encodeURIComponent(returnTo)}`;
  return (
    <Document title="Sign in · Switchyard">
      <main class="signin">
        <div class="signin-card">
          <div class="signin-logo">
            <svg
              viewBox="0 0 24 24"
              width="28"
              height="28"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M4 6h5c4 0 4 12 8 12h3M4 18h5c1.500 0 2.400-1.700 3.200-3.700M20 6h-3c-1.200 0-2.100 1.100-2.800 2.600" />
            </svg>
          </div>
          <h1>Switchyard</h1>
          <p>Sign in to see your organizations' work.</p>
          <a class="button button-primary" href={href}>
            <GitHubMark /> Sign in with GitHub
          </a>
          <p class="signin-note">You see and change only what your GitHub account allows.</p>
        </div>
      </main>
    </Document>
  );
}
