import { installDomTranslateGuard } from '@/lib/dom-translate-guard';
import { logClientError } from '@/lib/client-log';

// Next ejecuta este archivo en el navegador antes de hidratar: la red de seguridad contra traductores automáticos
// queda instalada antes de que React empiece a mover nodos (ver src/lib/dom-translate-guard.ts).
let reported = false;
installDomTranslateGuard(Node.prototype as never, (operation) => {
  // Se registra una sola vez por pestaña: basta para saber que hay un traductor activo.
  if (reported) return;
  reported = true;
  logClientError('Traductor del navegador modificó la página', operation);
});
