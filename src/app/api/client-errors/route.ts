import { NextResponse } from 'next/server';
import { HttpError, parseBody, withErrors } from '@/lib/api';
import { logWarn } from '@/lib/log';
import { getClientIp, rateLimit } from '@/lib/rate-limit';
import { clientErrorSchema } from '@/lib/schemas';

export const dynamic = 'force-dynamic';

const MAX_REPORTS = 30;
const WINDOW_MS = 10 * 60 * 1000;
/** Un reporte legítimo pesa unos cientos de bytes: lo que pase de esto se rechaza sin leerlo. */
const MAX_BODY_BYTES = 2048;

/**
 * Recibe los errores que ocurren en el navegador (pantalla "Algo salió mal", fallos de carga, traductor automático)
 * y los deja en los registros del servidor, sin datos personales. Es pública porque los errores del ingreso ocurren
 * antes de tener sesión; el límite por IP evita que se use para llenar los registros.
 */
export const POST = withErrors('client-errors', async (req) => {
  const limit = rateLimit(`client-errors:${getClientIp(req)}`, MAX_REPORTS, WINDOW_MS);
  if (!limit.ok) throw new HttpError(429, 'Demasiados reportes.');
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY_BYTES)
    throw new HttpError(413, 'Reporte demasiado grande.');

  const { context, message, path } = await parseBody(req, clientErrorSchema);
  logWarn('client-errors', `${path || '-'} | ${context}${message ? ` | ${message}` : ''}`);
  return new NextResponse(null, { status: 204 });
});
