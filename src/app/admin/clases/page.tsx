'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar as CalendarIcon, PlusCircle, Users, Video, Youtube, Clock, Edit3, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Field';
import { StatusPill } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';
import { formatDateLong, formatTimeRange, formatWeekdayDate } from '@/lib/format';
import { dayKeyOf } from '@/lib/attendance-days';
import { monthKeyOf, monthOptions } from '@/lib/months';
import { groupRooms } from '@/lib/rooms';
import { safeHref } from '@/lib/validators';
import { ClassFormModal } from './_components/ClassFormModal';
import { ClassGroupCard } from './_components/ClassGroupCard';
import { EnrollmentsModal } from './_components/EnrollmentsModal';
import type { ClassItem, ManagedUser, SimpleUser } from './types';
import { logClientError } from '@/lib/client-log';
import { ClassGallery } from '@/components/ClassGallery';

/**
 * Agrupa las clases en "programaciones" de un día: primero por `groupId` cuando existe; las que no
 * lo tienen (programaciones de antes de esta función) se infieren por enlace + día + sin huecos
 * grandes, igual que la sala compartida de la estudiante. Cada grupo queda ordenado por horario, y
 * los grupos entre sí también, para no alterar el orden cronológico de la lista.
 */
function groupClassItems(classes: ClassItem[]): ClassItem[][] {
  const byGroupId = new Map<string, ClassItem[]>();
  const ungrouped: ClassItem[] = [];
  for (const c of classes) {
    if (c.groupId) byGroupId.set(c.groupId, [...(byGroupId.get(c.groupId) ?? []), c]);
    else ungrouped.push(c);
  }

  const groups = [...byGroupId.values()];
  if (ungrouped.length > 0) {
    const dated = ungrouped.map((c) => ({ ...c, dateStart: new Date(c.dateStart), dateEnd: new Date(c.dateEnd) }));
    for (const chain of groupRooms(dated)) {
      groups.push(chain.map((c) => ungrouped.find((o) => o.id === c.id)!));
    }
  }

  for (const g of groups) g.sort((a, b) => new Date(a.dateStart).getTime() - new Date(b.dateStart).getTime());
  groups.sort((a, b) => new Date(a[0].dateStart).getTime() - new Date(b[0].dateStart).getTime());
  return groups;
}

export default function AdminClassesPage() {
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [mentors, setMentors] = useState<SimpleUser[]>([]);
  const [students, setStudents] = useState<SimpleUser[]>([]);
  const [usersReady, setUsersReady] = useState(false);
  const [usersError, setUsersError] = useState('');
  const [loading, setLoading] = useState(true);
  const [classesError, setClassesError] = useState('');
  const [selectedMonth, setSelectedMonth] = useState(() => monthKeyOf(new Date()));
  const months = useMemo(() => monthOptions(), []);
  const classGroups = useMemo(() => groupClassItems(classes), [classes]);
  const { show } = useToast();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [enrollmentsOpen, setEnrollmentsOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [editingClasses, setEditingClasses] = useState<ClassItem[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<ClassItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Las personas se cargan una sola vez; solo las clases cambian con el mes.
  const loadUsers = async () => {
    try {
      // Se pide cada grupo por separado: el listado general corta en 500 personas antes de filtrar por rol.
      const [mentorsRes, studentsRes] = await Promise.all([
        fetch('/api/admin/users?role=MENTOR&status=ACTIVO'),
        fetch('/api/admin/users?role=STUDENT&status=ACTIVO'),
      ]);
      const mentorsData = await mentorsRes.json().catch(() => ({}));
      const studentsData = await studentsRes.json().catch(() => ({}));
      // Sin la lista de mentoras no se puede asignar ninguna: se avisa en vez de abrir un formulario vacío.
      if (!mentorsRes.ok || !studentsRes.ok) {
        logClientError('Error al cargar las personas:', `HTTP ${mentorsRes.status}/${studentsRes.status}`);
        setUsersError('No se pudo cargar la lista de mentoras y estudiantes.');
        return;
      }
      setUsersError('');
      setMentors((mentorsData.users || []) as ManagedUser[]);
      setStudents((studentsData.users || []) as ManagedUser[]);
    } catch (err) {
      logClientError('Error al cargar las personas:', err);
      setUsersError('Error de conexión al cargar la lista de mentoras y estudiantes.');
    } finally {
      setUsersReady(true);
    }
  };

  // Mes pedido más reciente: una respuesta de un mes anterior que llega tarde se descarta.
  const latestMonthRef = useRef('');

  const loadClasses = async (monthKey: string) => {
    latestMonthRef.current = monthKey;
    const isStale = () => latestMonthRef.current !== monthKey;
    try {
      setLoading(true);
      setClassesError('');
      const classesRes = await fetch(`/api/classes?monthKey=${monthKey}`);
      const classesData = await classesRes.json().catch(() => ({}));
      if (isStale()) return;
      if (!classesRes.ok) {
        logClientError('Error al cargar las clases:', `HTTP ${classesRes.status}`);
        setClassesError(classesData.error || 'No se pudieron cargar las clases.');
        return;
      }
      setClasses(classesData.classes || []);
    } catch (err) {
      if (isStale()) return;
      logClientError('Error al cargar las clases:', err);
      setClassesError('Error de conexión al cargar las clases.');
    } finally {
      if (!isStale()) setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  useEffect(() => {
    loadClasses(selectedMonth);
  }, [selectedMonth]);

  const handleOpenCreate = () => {
    setModalMode('create');
    setEditingClasses([]);
    setIsModalOpen(true);
    // Por si se creó una mentora o estudiante nueva después de cargar esta página.
    loadUsers();
  };

  const handleOpenEdit = (cls: ClassItem) => {
    setModalMode('edit');
    // Se edita junto con sus hermanas de la misma programación (ya están cargadas: comparten el
    // mismo mes porque son del mismo día) — mismo agrupamiento que pinta la lista.
    const group = groupClassItems(classes).find((g) => g.some((c) => c.id === cls.id));
    setEditingClasses(group ?? [cls]);
    setIsModalOpen(true);
    loadUsers();
  };

  const handleSaved = (saved?: { monthKey: string; dateStart: string }) => {
    setIsModalOpen(false);
    const when = saved ? ` para el ${formatDateLong(saved.dateStart)}` : '';
    show('success', modalMode === 'create' ? `Clase creada${when}.` : 'Cambios guardados.');
    // Se muestra el mes de la clase guardada para que no parezca que desapareció.
    if (saved && saved.monthKey !== selectedMonth) setSelectedMonth(saved.monthKey);
    else loadClasses(selectedMonth);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/classes?id=${deleteTarget.id}`, { method: 'DELETE' });
      if (res.ok) {
        setClasses((prev) => prev.filter((c) => c.id !== deleteTarget.id));
        show('success', 'Clase eliminada.');
      } else {
        show('error', 'No se pudo eliminar la clase.');
      }
    } catch (err) {
      show('error', 'Error de conexión al eliminar la clase.');
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        eyebrow="Programación"
        title="Programación mensual de clases"
        description="Programa las clases virtuales, vincula Google Meet y carga las grabaciones de YouTube para las estudiantes."
        actions={
          <div className="flex flex-wrap gap-2.5">
            <Button
              variant="secondary"
              leftIcon={<Users className="h-4 w-4" />}
              onClick={() => setEnrollmentsOpen(true)}
            >
              Revisar inscripciones
            </Button>
            <Button
              leftIcon={<PlusCircle className="h-4 w-4" />}
              onClick={handleOpenCreate}
              disabled={!usersReady || Boolean(usersError) || mentors.length === 0}
            >
              Programar nueva clase
            </Button>
          </div>
        }
      />

      {(usersError || classesError) && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{usersError || classesError}</span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              if (usersError) void loadUsers();
              if (classesError) void loadClasses(selectedMonth);
            }}
          >
            Reintentar
          </Button>
        </div>
      )}
      {usersReady && !usersError && mentors.length === 0 && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          No hay mentoras activas. Activa o crea una mentora en Usuarios para poder programar clases.
        </p>
      )}

      <Card variant="glass" className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Filtrar por mes</span>
          <Select value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)} className="w-auto">
            {months.map((month) => (
              <option key={month.value} value={month.value}>
                {month.label}
                {month.current ? ' (actual)' : ''}
              </option>
            ))}
            <option value="ALL">Ver todas las clases</option>
          </Select>
        </div>
        <div className="text-xs font-semibold text-slate-500">
          Total en este periodo: <strong className="text-role-ink">{classes.length} clases</strong>
        </div>
      </Card>

      {loading ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : classesError ? null : classes.length === 0 ? (
        <Card variant="glass" className="p-0">
          <EmptyState
            icon={CalendarIcon}
            title="No hay clases programadas para este mes"
            description='Usa "Programar nueva clase" para crear la primera sesión de capacitación del periodo.'
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {classGroups.map((group) => {
            if (group.length > 1) {
              return (
                <ClassGroupCard
                  key={group.map((c) => c.id).join('-')}
                  classes={group}
                  onEdit={handleOpenEdit}
                  onDelete={setDeleteTarget}
                />
              );
            }
            const cls = group[0];
            const start = new Date(cls.dateStart);
            const end = new Date(cls.dateEnd);
            const formattedDate = formatWeekdayDate(start);
            const formattedTime = formatTimeRange(start, end);
            // Si el fin cae en otro día se muestra la fecha, para que un error al guardar la fecha de fin no pase inadvertido.
            const endsAnotherDay = dayKeyOf(start) !== dayKeyOf(end);

            return (
              <Card key={cls.id} variant="interactive" className="flex cursor-default flex-col justify-between p-6">
                <div>
                  <ClassGallery
                    urls={cls.imageUrls ?? (cls.imageUrl ? [cls.imageUrl] : [])}
                    title={cls.title}
                    className="mb-4"
                  />
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <StatusPill
                      label={cls.status}
                      tone={cls.status === 'FINALIZADA' ? 'neutral' : 'success'}
                      pulse={cls.status !== 'FINALIZADA'}
                    />
                    <span className="inline-block text-xs font-semibold text-role-ink first-letter:uppercase">
                      {formattedDate}
                    </span>
                  </div>

                  <h2 className="mb-1 text-lg font-bold text-slate-800">{cls.title}</h2>
                  {cls.description && <p className="mb-4 line-clamp-2 text-xs text-slate-500">{cls.description}</p>}

                  <div className="mb-4 space-y-2 rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5 text-xs text-slate-600">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Horario:</span>
                      <span className="flex items-center gap-1 font-bold text-slate-700">
                        <Clock className="h-3.5 w-3.5 text-role-ink" />
                        {formattedTime}
                      </span>
                    </div>
                    {endsAnotherDay && (
                      <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 font-semibold text-amber-800">
                        Termina el {formatDateLong(end)}. Revisa que la fecha de fin sea correcta.
                      </p>
                    )}
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Docente asignada:</span>
                      <span className="font-bold text-teal-700">{cls.mentor.name}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Estudiantes citadas:</span>
                      <span className="font-bold text-role-ink">{cls.enrollments.length} alumnas</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Entraron a la charla:</span>
                      <span className="font-bold text-emerald-600">
                        {cls.attendances.length} de {cls.enrollments.length}
                      </span>
                    </div>
                  </div>

                  <div className="mb-5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 font-semibold text-slate-600">
                        <Video className="h-4 w-4 text-teal-600" />
                        Google Meet:
                      </span>
                      {cls.meetLink ? (
                        <a
                          href={safeHref(cls.meetLink)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="max-w-[200px] truncate font-bold text-teal-700 underline hover:text-teal-900"
                        >
                          {cls.meetLink}
                        </a>
                      ) : (
                        <span className="italic text-amber-600">No configurado</span>
                      )}
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 font-semibold text-slate-600">
                        <Youtube className="h-4 w-4 text-red-600" />
                        Grabación YouTube:
                      </span>
                      {cls.youtubeUrl ? (
                        <a
                          href={safeHref(cls.youtubeUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="max-w-[200px] truncate font-bold text-red-600 underline hover:text-red-800"
                        >
                          Ver en YouTube
                        </a>
                      ) : (
                        <span className="italic text-slate-500">Sin grabación cargada</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                    onClick={() => handleOpenEdit(cls)}
                  >
                    Editar
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                    onClick={() => setDeleteTarget(cls)}
                  >
                    Eliminar
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <EnrollmentsModal
        open={enrollmentsOpen}
        onClose={() => setEnrollmentsOpen(false)}
        onUpdated={() => void loadClasses(selectedMonth)}
      />

      <ClassFormModal
        open={isModalOpen}
        mode={modalMode}
        editingClasses={editingClasses}
        mentors={mentors}
        students={students}
        onClose={() => setIsModalOpen(false)}
        onSaved={handleSaved}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="¿Eliminar esta clase?"
        description={
          deleteTarget
            ? `Se eliminará "${deleteTarget.title}" y todos sus registros de asistencia y tareas asociadas.`
            : undefined
        }
        confirmLabel="Eliminar clase"
        loading={deleting}
      />
    </div>
  );
}
