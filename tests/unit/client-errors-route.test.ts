import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/client-errors/route';
import { resetRateLimit } from '@/lib/rate-limit';
import { request } from '../helpers/http';

// No usa la base de datos: se prueba como unitaria para que corra también sin Docker.
const send = (body: unknown, ip = '10.0.0.1', headers: Record<string, string> = {}) =>
  POST(request('/api/client-errors', { method: 'POST', body, headers: { 'x-real-ip': ip, ...headers } }));

afterEach(() => {
  vi.restoreAllMocks();
  for (const ip of ['10.0.0.1', '10.0.0.2', '10.0.0.3', '10.0.0.4']) resetRateLimit(`client-errors:${ip}`);
});

describe('POST /api/client-errors', () => {
  it('registra el reporte sin datos personales ni saltos de línea y responde 204', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const res = await send({
      context: 'Error de la página',
      message: 'Falló para ana@correo.com\n[client-errors] línea falsa',
      path: '/admin/usuarios/300 123 4567?q=ana',
    });
    expect(res.status).toBe(204);
    const logged = warn.mock.calls.map((c) => c.join(' ')).join('\n');
    expect(logged).toContain('/admin/usuarios/[número]');
    expect(logged).toContain('[correo]');
    expect(logged).not.toContain('ana@correo.com');
    expect(logged).not.toContain('q=ana');
    expect(logged.split('\n')).toHaveLength(1);
  });

  it('rechaza un cuerpo inválido con 400', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect((await send({ context: '' }, '10.0.0.2')).status).toBe(400);
  });

  it('rechaza un cuerpo demasiado grande con 413', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const res = await send({ context: 'x' }, '10.0.0.3', { 'content-length': '5000' });
    expect(res.status).toBe(413);
  });

  it('limita los reportes por IP (429 después de 30 en 10 minutos)', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    for (let i = 0; i < 30; i++) expect((await send({ context: 'x' }, '10.0.0.4')).status).toBe(204);
    expect((await send({ context: 'x' }, '10.0.0.4')).status).toBe(429);
  });
});
