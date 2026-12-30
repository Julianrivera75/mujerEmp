'use client';

import { installDomTranslateGuard } from '@/lib/dom-translate-guard';
import { logClientError } from '@/lib/client-log';

// Se instala al cargar el módulo, antes de que React hidrate y empiece a mover nodos.
if (typeof window !== 'undefined' && typeof Node !== 'undefined') {
  let reported = false;
  installDomTranslateGuard(Node.prototype as never, (operation) => {
    // Se registra una sola vez por pestaña: basta para saber que hay un traductor activo.
    if (reported) return;
    reported = true;
    logClientError('Traductor del navegador modificó la página', operation);
  });
}

/** Monta la red de seguridad contra traductores automáticos (ver src/lib/dom-translate-guard.ts). */
export default function DomTranslateGuard() {
  return null;
}
