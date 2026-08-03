export function RouteErrorBoundary() {
  return (
    <main aria-labelledby="route-error-title" role="alert">
      <h1 id="route-error-title">화면을 표시하지 못했습니다.</h1>
      <p>기록실로 돌아가 다시 시도해 주세요.</p>
    </main>
  );
}
