/** Shown when apps/web/.env is missing or invalid (developer-facing). */
export function SetupError({ issues }: { issues: string[] }) {
  return (
    <div className="mx-auto max-w-lg px-6 py-16">
      <h1 className="text-xl font-bold">FitCircle AI isn't configured yet</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Fix these values in <code>apps/web/.env</code> and restart the dev server:
      </p>
      <ul className="mt-4 list-disc space-y-1 pl-5 font-mono text-sm text-destructive">
        {issues.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    </div>
  );
}
