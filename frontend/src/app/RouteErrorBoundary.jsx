export function RouteErrorBoundary() {
  return (
    <main aria-labelledby="route-error-title" role="alert">
      <h1 id="route-error-title">The route could not be displayed.</h1>
      <p>Return to the archive and try again.</p>
    </main>
  );
}
