'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { rankMatches } from '@/lib/text-search';
import { CheckCircle2, CheckCheck, Clock, Search, Award, Download } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Field';
import { ResponsiveTable } from '@/components/ui/Table';
import { StatusPill } from '@/components/ui/Badge';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonRow } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { formatDateTimeSeconds, formatDayMonthShort, formatTimeSeconds, formatWeekdayDate } from '@/lib/format';
import { logClientError } from '@/lib/client-log';
import { CERTIFICATE_MODULES } from '@/lib/modules';

interface ClassOption {
  id: string;
  title: string;
  dateStart: string;
}

interface DayRow {
  studentId: string;
  name: string;
  email: string;
  memberNumber: string | null;
  day: string;
  firstJoinedAt: string | null;
  classesAttended: number;
  classesInDay: number;
  classTitles: string[];
}

interface StudentSummary {
  id: string;
  name: string;
  email: string;
  status: string;
  totalDays: number;
  attendedDays: number;
  percentage: number;
}

interface ModuleInfo {
  number: number;
  title: string;
  monthKey: string;
  totalDays: number;
  firstDay: string | null;
  lastDay: string | null;
}

/** El día viene como AAAA-MM-DD en hora de Colombia; se muestra a mediodía para que ninguna zona lo mueva de fecha. */
const dayDate = (day: string) => new Date(`${day}T12:00:00-05:00`);

export default function AdminAttendancePage() {
  const [days, setDays] = useState<DayRow[]>([]);
  const [studentSummary, setStudentSummary] = useState<StudentSummary[]>([]);
  const [inactiveStudentSummary, setInactiveStudentSummary] = useState<StudentSummary[]>([]);
  const [moduleInfo, setModuleInfo] = useState<ModuleInfo | null>(null);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [includeTest, setIncludeTest] = useState(false);
  const [showInactive, setShowInactive] = useState(false);
  const [manualStudentId, setManualStudentId] = useState('');
  const [manualClassId, setManualClassId] = useState('');
  const [marking, setMarking] = useState(false);
  const { show } = useToast();

  const loadAttendances = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (moduleFilter) params.set('moduleNumber', moduleFilter);
      if (includeTest) params.set('includeTest', 'true');
      setLoadError('');
      const res = await fetch(`/api/admin/attendances?${params}`);
      const data = await res.json().catch(() => ({}));
      // Un fallo no puede verse como "sin registros": se avisa y se ofrece reintentar.
      if (!res.ok) {
        logClientError('Error cargando asistencias:', `HTTP ${res.status}`);
        setLoadError(data.error || 'No se pudieron cargar las asistencias.');
        return;
      }
      setDays(data.days || []);
      setStudentSummary(data.studentSummary || []);
      setInactiveStudentSummary(data.inactiveStudentSummary || []);
      setModuleInfo(data.module ?? null);
    } catch (err) {
      logClientError('Error cargando asistencias:', err);
      setLoadError('Error de conexión al cargar las asistencias.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAttendances();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moduleFilter, includeTest]);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/classes');
        const data = await res.json();
        const options: ClassOption[] = (data.classes || [])
          .map((c: { id: string; title: string; dateStart: string }) => ({
            id: c.id,
            title: c.title,
            dateStart: c.dateStart,
          }))
          .sort((a: ClassOption, b: ClassOption) => b.dateStart.localeCompare(a.dateStart));
        setClasses(options);
      } catch (err) {
        logClientError('Error cargando clases:', err);
      }
    })();
  }, []);

  const markPresent = async () => {
    if (!manualStudentId || !manualClassId) return;
    setMarking(true);
    try {
      const res = await fetch('/api/admin/attendances', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ classId: manualClassId, studentId: manualStudentId }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        show('error', body.error || 'No se pudo marcar la asistencia.');
        return;
      }
      show('success', 'Asistencia marcada manualmente.');
      setManualStudentId('');
      setManualClassId('');
      await loadAttendances();
    } catch (err) {
      logClientError('Error marcando asistencia manual:', err);
      show('error', 'No se pudo marcar la asistencia.');
    } finally {
      setMarking(false);
    }
  };

  // La misma búsqueda filtra las tarjetas de porcentaje y la tabla, con lo más parecido arriba.
  const filteredDays = useMemo(
    () => rankMatches(days, search, (d) => [d.name, d.email, ...d.classTitles]).map((r) => r.item),
    [days, search],
  );
  const filteredSummary = useMemo(
    () => rankMatches(studentSummary, search, (st) => [st.name, st.email]).map((r) => r.item),
    [studentSummary, search],
  );
  const filteredInactiveSummary = useMemo(
    () => rankMatches(inactiveStudentSummary, search, (st) => [st.name, st.email]).map((r) => r.item),
    [inactiveStudentSummary, search],
  );

  /** Título del bloque de porcentajes: deja claro a qué periodo corresponde. */
  const periodLabel = moduleInfo
    ? `Módulo ${moduleInfo.number}: ${moduleInfo.title}${
        moduleInfo.firstDay && moduleInfo.lastDay
          ? ` (${formatDayMonthShort(dayDate(moduleInfo.firstDay))} – ${formatDayMonthShort(dayDate(moduleInfo.lastDay))}, ${moduleInfo.totalDays} día${moduleInfo.totalDays === 1 ? '' : 's'} con charla)`
          : ' (sin días con charla aún)'
      }`
    : 'Todos los módulos (acumulado de todo el programa)';

  const exportToCsv = () => {
    if (filteredDays.length === 0) {
      show('info', 'No hay datos para exportar con el filtro actual.');
      return;
    }

    const quote = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const headers = [
      'Estudiante',
      'Número de estudiante',
      'Correo',
      'Día',
      'Primer ingreso',
      'Charlas a las que entró',
      'Charlas del día',
      'Estado',
    ];
    const rows = filteredDays.map((d) =>
      [
        quote(d.name),
        quote(d.memberNumber || 'N/A'),
        quote(d.email),
        quote(d.day),
        quote(d.firstJoinedAt ? formatTimeSeconds(new Date(d.firstJoinedAt)) : ''),
        d.classesAttended,
        d.classesInDay,
        '"PRESENTE"',
      ].join(','),
    );

    const csvContent = '﻿' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `reporte_asistencia_por_dia_empoderas_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    show('success', 'Reporte exportado.');
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        eyebrow="Reportes"
        title="Control y reporte de asistencias"
        description="La asistencia se mide por día: una estudiante está presente un día si entró al menos a una de las charlas de ese día."
        actions={
          <Button variant="secondary" leftIcon={<Download className="h-4 w-4" />} onClick={exportToCsv}>
            Exportar CSV
          </Button>
        }
      />

      {loadError && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{loadError} Los datos de abajo pueden estar incompletos.</span>
          <Button variant="secondary" size="sm" onClick={() => void loadAttendances()}>
            Reintentar
          </Button>
        </div>
      )}

      <Card variant="glass" className="p-4 sm:p-6">
        <h2 className="mb-1 flex items-center gap-2 font-display text-lg font-bold text-slate-800">
          <CheckCheck className="h-5 w-5 text-role-ink" />
          <span>Marcar asistencia manual</span>
        </h2>
        <p className="mb-4 text-xs text-slate-500">
          Para cuando una estudiante tuvo problemas técnicos para ingresar pero sí participó. Queda registrado como
          marcado a mano, no como clic real.
        </p>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Select label="Estudiante" value={manualStudentId} onChange={(e) => setManualStudentId(e.target.value)}>
              <option value="">Selecciona una estudiante...</option>
              {studentSummary.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.email})
                </option>
              ))}
            </Select>
          </div>
          <div className="flex-1">
            <Select label="Clase" value={manualClassId} onChange={(e) => setManualClassId(e.target.value)}>
              <option value="">Selecciona una clase...</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {formatWeekdayDate(new Date(c.dateStart))} — {c.title}
                </option>
              ))}
            </Select>
          </div>
          <Button
            loading={marking}
            disabled={!manualStudentId || !manualClassId}
            leftIcon={<CheckCheck className="h-4 w-4" />}
            onClick={markPresent}
          >
            Marcar presente
          </Button>
        </div>
      </Card>

      <div>
        <h2 className="mb-1 flex items-center gap-2 font-display text-lg font-bold text-slate-800">
          <Award className="h-5 w-5 text-role-ink" />
          <span>Porcentaje de asistencia por estudiante</span>
        </h2>
        <p className="mb-4 text-xs font-semibold text-slate-500">{periodLabel}</p>

        <div className="mb-4 flex flex-wrap items-end gap-3">
          <div className="w-full sm:w-80">
            <Input
              placeholder="Escribe el nombre de una estudiante..."
              aria-label="Buscar estudiante"
              autoComplete="off"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              leftIcon={<Search className="h-4 w-4" />}
            />
          </div>
          <div className="w-48">
            <Select label="Módulo" value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)}>
              <option value="">Todos los módulos</option>
              {CERTIFICATE_MODULES.map((m) => (
                <option key={m.number} value={m.number}>
                  Módulo {m.number}: {m.title}
                </option>
              ))}
            </Select>
          </div>
          <label className="flex items-center gap-2 pb-2 text-xs font-semibold text-slate-600">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300"
              checked={includeTest}
              onChange={(e) => setIncludeTest(e.target.checked)}
            />
            Incluir cuentas de prueba (@empoderas.org)
          </label>
        </div>

        {!loading && search.trim() && filteredSummary.length === 0 && (
          <p className="mb-4 text-xs text-slate-500" aria-live="polite">
            Nadie se parece a «{search.trim()}».
          </p>
        )}

        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Card key={i} variant="glass" className="h-32 animate-pulse p-5" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredSummary.map((st) => (
              <SummaryCard key={st.id} student={st} />
            ))}
          </div>
        )}
      </div>

      {inactiveStudentSummary.length > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setShowInactive((v) => !v)}
            className="mb-4 flex items-center gap-2 font-display text-sm font-bold text-slate-500 hover:text-slate-700"
          >
            <span>
              {showInactive ? 'Ocultar' : 'Mostrar'} estudiantes inactivas ({inactiveStudentSummary.length})
            </span>
          </button>
          {showInactive && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredInactiveSummary.map((st) => (
                <SummaryCard key={st.id} student={st} />
              ))}
            </div>
          )}
        </div>
      )}

      <Card variant="glass" className="p-4 sm:p-6">
        <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-800">Historial de asistencia por día</h2>
            <p className="text-xs text-slate-500">
              Un registro por estudiante y día, con el primer ingreso y a cuántas charlas del día entró.
            </p>
          </div>
          <div className="w-full sm:w-72">
            <Input
              placeholder="Escribe una alumna o charla..."
              aria-label="Buscar alumna o charla"
              autoComplete="off"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              leftIcon={<Search className="h-4 w-4" />}
            />
          </div>
        </div>

        {loading ? (
          <div className="divide-y divide-slate-100">
            {Array.from({ length: 4 }).map((_, i) => (
              <SkeletonRow key={i} />
            ))}
          </div>
        ) : loadError ? null : filteredDays.length === 0 ? (
          <EmptyState icon={CheckCircle2} title="No se encontraron registros de asistencia" />
        ) : (
          <ResponsiveTable
            caption="Asistencia por día"
            rows={filteredDays}
            rowKey={(d) => `${d.studentId}-${d.day}`}
            columns={[
              {
                header: 'Estudiante',
                primary: true,
                cell: (d) => (
                  <>
                    <p className="font-bold text-slate-800">{d.name}</p>
                    <p className="text-[11px] font-normal text-slate-500">{d.email}</p>
                  </>
                ),
              },
              {
                header: 'Día',
                cell: (d) => (
                  <span className="font-semibold text-slate-700 first-letter:uppercase">
                    {formatWeekdayDate(dayDate(d.day))}
                  </span>
                ),
              },
              {
                header: 'Charlas a las que entró',
                cell: (d) => (
                  <span className="font-medium text-slate-600">
                    {d.classesAttended} de {d.classesInDay}
                  </span>
                ),
              },
              {
                header: 'Primer ingreso',
                cell: (d) => (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                    <Clock className="h-3.5 w-3.5 text-emerald-600" />
                    {d.firstJoinedAt ? formatDateTimeSeconds(new Date(d.firstJoinedAt)) : '—'}
                  </span>
                ),
              },
              { header: 'Estado', align: 'center', cell: () => <StatusPill label="Presente" tone="success" /> },
            ]}
          />
        )}
      </Card>
    </div>
  );
}

/** Tarjeta de porcentaje de una estudiante; "Sin días" en vez de "0 de 0 días" cuando el módulo no tiene charlas para ella. */
function SummaryCard({ student: st }: { student: StudentSummary }) {
  return (
    <Card variant="glass" className="flex flex-col justify-between p-5">
      <div>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-bold text-slate-800">{st.name}</span>
          <StatusPill
            label={st.status === 'ACTIVO' ? 'Activo' : 'Inactivo'}
            tone={st.status === 'ACTIVO' ? 'success' : 'danger'}
          />
        </div>
        <p className="mb-3 text-xs text-slate-500">{st.email}</p>
        <ProgressBar value={st.percentage} label={`Asistencia de ${st.name}`} className="mb-2" />
      </div>
      <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-xs text-slate-600">
        {st.totalDays === 0 ? (
          <span>Sin días con charla en este periodo</span>
        ) : (
          <>
            <span>
              Presente <strong>{st.attendedDays}</strong> de {st.totalDays} días
            </span>
            <span className="text-sm font-black text-role-ink">{st.percentage}%</span>
          </>
        )}
      </div>
    </Card>
  );
}
