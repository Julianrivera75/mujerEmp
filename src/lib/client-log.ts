/**
 * Único punto de registro de errores en el navegador (sin datos de la persona usuaria). Además de la consola, se
 * envía al servidor (`POST /api/client-errors`) para que quede en los registros de Railway: sin esto, los errores
 * que solo ocurren en el navegador de la usuaria son invisibles.
 */
export function logClientError(context: string, error?: unknown) {
  const detail = error instanceof Error ? error.message : typeof error === 'string' ? error : undefined;
  console.error(context, detail ?? '');
  reportToServer(context, detail);
}

function reportToServer(context: string, detail: string | undefined) {
  if (typeof window === 'undefined') return;
  try {
    const body = JSON.stringify({
      context: context.slice(0, 120),
      message: (detail ?? '').slice(0, 300),
      path: window.location.pathname.slice(0, 200),
    });
    const blob = new Blob([body], { type: 'application/json' });
    // sendBeacon sobrevive a que la página se cierre o recargue justo después del error.
    if (navigator.sendBeacon?.('/api/client-errors', blob)) return;
    void fetch('/api/client-errors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // El registro nunca debe provocar otro error.
  }
}
