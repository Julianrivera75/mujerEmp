'use client';

import React, { useRef, useState } from 'react';
import { AlertTriangle, Video, CheckCircle, ExternalLink } from 'lucide-react';
import confetti from 'canvas-confetti';
import { Button } from '@/components/ui/Button';
import { safeHref } from '@/lib/validators';
import { StatusPill } from '@/components/ui/Badge';
import { Tip } from '@/components/ui/Tip';
import { useToast } from '@/components/ui/Toast';
import { formatTime } from '@/lib/format';
import { logClientError } from '@/lib/client-log';

const RETRY_DELAY_MS = 1500;
const NOT_REGISTERED =
  'Tu asistencia no quedó registrada. Vuelve a pulsar el botón; si sigue fallando, avisa a la coordinación.';

interface JoinMeetButtonProps {
  classId: string;
  meetLink: string | null | undefined;
  alreadyAttended: boolean;
  attendedAt?: string | null;
  onAttendanceSuccess?: () => void;
}

export default function JoinMeetButton({
  classId,
  meetLink,
  alreadyAttended: initialAttended,
  attendedAt: initialAttendedAt,
  onAttendanceSuccess,
}: JoinMeetButtonProps) {
  const { show } = useToast();
  const [attended, setAttended] = useState(initialAttended);
  const [attendedTime, setAttendedTime] = useState<string | null>(
    initialAttendedAt ? formatTime(initialAttendedAt) : null,
  );
  // Aviso persistente (no un toast que se pierde mientras la persona está en Meet): con la regla del 100 %, una
  // asistencia que no quedó registrada deja sin certificado.
  const [markError, setMarkError] = useState('');
  const inFlightRef = useRef(false);
  const safeMeetLink = safeHref(meetLink);

  // La asistencia se registra en segundo plano: abrir Meet no puede esperar a la red, porque en iPhone el navegador
  // bloquea las ventanas que no se abren en el mismo instante del toque.
  const sendMark = () =>
    fetch('/api/attendance/mark', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ classId }),
      // Sigue enviándose aunque la pestaña pase a segundo plano al abrir Meet.
      keepalive: true,
    });

  const registerAttendance = async () => {
    // Toques repetidos durante el reintento no disparan más registros (el servidor es idempotente, pero sobra).
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      await registerAttendanceOnce();
    } finally {
      inFlightRef.current = false;
    }
  };

  const registerAttendanceOnce = async () => {
    setMarkError('');
    let res: Response;
    try {
      res = await sendMark();
    } catch (firstError) {
      // Un corte de red momentáneo (muy común en el celular al cambiar a la app de Meet): un reintento.
      try {
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
        res = await sendMark();
      } catch (err) {
        logClientError('Error al marcar asistencia:', err ?? firstError);
        setMarkError(NOT_REGISTERED);
        return;
      }
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      logClientError('Registro de asistencia:', `HTTP ${res.status} ${data.error ?? ''}`);
      setMarkError(
        res.status === 401
          ? 'Tu sesión se cerró y la asistencia no quedó registrada. Vuelve a ingresar y pulsa de nuevo el botón.'
          : data.error || NOT_REGISTERED,
      );
      return;
    }

    setAttended(true);
    const target = data.attendedClass as { id: string; title: string } | null;
    // Varias clases pueden compartir sala: si el clic se contó en otra charla, se aclara en cuál quedó.
    if (target && target.id !== classId) show('success', `Quedaste presente en «${target.title}».`);
    setAttendedTime(formatTime(new Date()));

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduceMotion) {
      try {
        confetti({
          particleCount: 80,
          spread: 60,
          origin: { y: 0.7 },
          colors: ['#D946EF', '#9333EA', '#6366F1', '#14B8A6'],
        });
      } catch {
        // la animación es opcional
      }
    }

    onAttendanceSuccess?.();
  };

  if (!safeMeetLink) {
    return <StatusPill label="Enlace de Meet pendiente de publicación" tone="warning" pulse />;
  }

  return (
    <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
      {/* Enlace nativo: el navegador abre Meet en el mismo toque, sin depender de la respuesta del servidor. */}
      <Button
        href={safeMeetLink}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => void registerAttendance()}
        size="lg"
        className="!bg-gradient-to-r !from-emerald-500 !via-teal-600 !to-cyan-600 !shadow-teal-500/25"
        leftIcon={<Video className="h-5 w-5" />}
        rightIcon={<ExternalLink className="h-4 w-4 opacity-75" />}
      >
        Unirme a clase en Google Meet
      </Button>

      {markError && !attended ? (
        <p
          role="alert"
          className="flex items-start gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900"
        >
          <AlertTriangle className="mt-px h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          <span>{markError}</span>
        </p>
      ) : attended ? (
        <div className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-700">
          <CheckCircle className="h-4 w-4 text-emerald-600" />
          <span>¡Asistencia registrada{attendedTime ? ` (${attendedTime})` : ''}!</span>
        </div>
      ) : (
        <Tip className="border-none bg-transparent p-0">Dar clic registrará tu asistencia automáticamente.</Tip>
      )}
    </div>
  );
}
