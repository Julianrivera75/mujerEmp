import { describe, expect, it } from 'vitest';
import { clientErrorSchema } from '@/lib/schemas';

describe('clientErrorSchema', () => {
  it('quita correos, números largos y los parámetros de la ruta', () => {
    const parsed = clientErrorSchema.parse({
      context: 'Error de la página',
      message: 'No se encontró a maria@correo.com con documento 1234567890',
      path: '/admin/usuarios?buscar=maria#tabla',
    });
    expect(parsed.message).toBe('No se encontró a [correo] con documento [número]');
    expect(parsed.path).toBe('/admin/usuarios');
  });

  it('exige un contexto y limita los largos', () => {
    expect(clientErrorSchema.safeParse({ context: '' }).success).toBe(false);
    expect(clientErrorSchema.safeParse({ context: 'x', message: 'a'.repeat(301) }).success).toBe(false);
    expect(clientErrorSchema.parse({ context: 'x' })).toEqual({ context: 'x', message: '', path: '' });
  });
});
