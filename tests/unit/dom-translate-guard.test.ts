import { describe, expect, it, vi } from 'vitest';
import { installDomTranslateGuard } from '@/lib/dom-translate-guard';

/** Nodo mínimo que imita el comportamiento del DOM: removeChild e insertBefore fallan si el nodo no es hijo. */
class FakeNode {
  parentNode: FakeNode | null = null;
  children: FakeNode[] = [];

  removeChild(child: FakeNode) {
    if (child.parentNode !== this) throw new Error('NotFoundError: el nodo no es hijo');
    this.children = this.children.filter((c) => c !== child);
    child.parentNode = null;
    return child;
  }

  insertBefore(node: FakeNode, reference: FakeNode | null) {
    if (reference && reference.parentNode !== this) throw new Error('NotFoundError: la referencia no es hija');
    const index = reference ? this.children.indexOf(reference) : this.children.length;
    this.children.splice(index, 0, node);
    node.parentNode = this;
    return node;
  }
}

function freshPrototype() {
  class Patched extends FakeNode {}
  return Patched;
}

describe('installDomTranslateGuard', () => {
  it('no rompe la página cuando el traductor ya movió el nodo que React quiere quitar', () => {
    const Node = freshPrototype();
    const onMismatch = vi.fn();
    installDomTranslateGuard(Node.prototype as never, onMismatch);

    const parent = new Node();
    const translated = new Node(); // el traductor lo sacó de `parent` y lo metió en un <font>
    expect(() => parent.removeChild(translated)).not.toThrow();
    expect(onMismatch).toHaveBeenCalledWith('removeChild');
  });

  it('no rompe la página cuando la referencia de insertBefore ya no es hija', () => {
    const Node = freshPrototype();
    const onMismatch = vi.fn();
    installDomTranslateGuard(Node.prototype as never, onMismatch);

    const parent = new Node();
    const stray = new Node();
    expect(() => parent.insertBefore(new Node(), stray)).not.toThrow();
    expect(onMismatch).toHaveBeenCalledWith('insertBefore');
  });

  it('mantiene el comportamiento normal cuando el nodo sí es hijo', () => {
    const Node = freshPrototype();
    const onMismatch = vi.fn();
    installDomTranslateGuard(Node.prototype as never, onMismatch);

    const parent = new Node();
    const a = parent.insertBefore(new Node(), null);
    const b = parent.insertBefore(new Node(), a);
    expect(parent.children).toEqual([b, a]);
    parent.removeChild(a);
    expect(parent.children).toEqual([b]);
    expect(onMismatch).not.toHaveBeenCalled();
  });

  it('es idempotente: instalarlo dos veces no anida los parches', () => {
    const Node = freshPrototype();
    installDomTranslateGuard(Node.prototype as never);
    const patched = Node.prototype.removeChild;
    installDomTranslateGuard(Node.prototype as never);
    expect(Node.prototype.removeChild).toBe(patched);
  });
});
