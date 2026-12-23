import { Document } from "../components/Layout";

interface ProblemPageProps {
  /** What went wrong, in a few words. */
  title: string;
  /** The reason, as GitHub or the site gave it. */
  detail?: string;
  /** The page the person came from, when it was one of this site's. */
  back?: string;
}

/** The page shown in place of one that could not be made, or after a change that was not. */
export function ProblemPage({ title, detail, back }: ProblemPageProps) {
  return (
    <Document title={`${title} · Switchyard`}>
      <header class="header">
        <a class="header-brand" href="/">
          Switchyard
        </a>
      </header>
      <main class="content content-narrow">
        <div class="inner problem">
          <h1 class="problem-title">{title}</h1>
          {detail ? <p class="problem-detail">{detail}</p> : null}
          <p class="problem-ways">
            {back ? (
              <a class="button" href={back}>
                Go back
              </a>
            ) : null}
            <a class="button" href="/">
              Dashboard
            </a>
          </p>
        </div>
      </main>
    </Document>
  );
}
