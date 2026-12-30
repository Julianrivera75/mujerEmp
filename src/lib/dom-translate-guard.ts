/**
 * Red de seguridad contra traductores automáticos (Google Translate de Chrome, extensiones, Edge, Safari).
 *
 * El traductor reemplaza los nodos de texto que React administra por elementos `<font>` con el texto traducido. Cuando
 * React después quiere quitar o mover ese texto (al escribir en un buscador, elegir una persona o cambiar un estado),
 * el nodo ya no es hijo de su padre y el navegador lanza `NotFoundError`: la página entera cae en "Algo salió mal".
 * Ver https://github.com/facebook/react/issues/11538.
 *
 * La plataforma ya pide no ser traducida (`translate="no"` y `<meta name="google" content="notranslate">`); este
 * parche cubre a los traductores que ignoran esas marcas: si el nodo ya no es hijo, se omite la operación en vez de
 * romper la página.
 *
 * Costo aceptado: en ese caso un texto puede quedar sin actualizar hasta el siguiente render, y el parche es global
 * (también silencia el mismo error si lo provocara otro código). Se registra en el servidor la primera vez por pestaña.
 * Se instala desde src/instrumentation-client.ts, antes de la hidratación.
 */

interface NodeLike {
  parentNode: unknown;
}

interface PatchableNodePrototype {
  removeChild: (child: never) => unknown;
  insertBefore: (node: never, reference: never) => unknown;
}

const PATCHED = Symbol.for('empoderas.domTranslateGuard');

/**
 * Parchea `removeChild` e `insertBefore` del prototipo indicado. `onMismatch` se llama cada vez que se evita un error,
 * para poder registrarlo. Es idempotente: instalarlo dos veces no anida los parches.
 */
export function installDomTranslateGuard(
  proto: PatchableNodePrototype,
  onMismatch: (operation: 'removeChild' | 'insertBefore') => void = () => undefined,
): void {
  const marked = proto as PatchableNodePrototype & { [PATCHED]?: boolean };
  if (marked[PATCHED]) return;
  marked[PATCHED] = true;

  const originalRemoveChild = proto.removeChild;
  proto.removeChild = function patchedRemoveChild(this: unknown, child: NodeLike) {
    if (child.parentNode !== this) {
      onMismatch('removeChild');
      return child;
    }
    return originalRemoveChild.call(this, child as never);
  } as PatchableNodePrototype['removeChild'];

  const originalInsertBefore = proto.insertBefore;
  proto.insertBefore = function patchedInsertBefore(this: unknown, node: NodeLike, reference: NodeLike | null) {
    if (reference && reference.parentNode !== this) {
      onMismatch('insertBefore');
      return node;
    }
    return originalInsertBefore.call(this, node as never, reference as never);
  } as PatchableNodePrototype['insertBefore'];
}
