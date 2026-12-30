import { type ModuleStatus } from './modules';
import { bogotaDayRangeUtc } from './schedule-overlap';
import type { CERTIFICATE_RULE_TYPES } from './validators';

/**
 * Regla de elegibilidad de un módulo: porcentaje mínimo de días con asistencia, o una cantidad
 * mínima de días (la excepción del Módulo 1: basta con 1). Editable por módulo desde admin.
 */
export interface CertificateRule {
  ruleType: (typeof CERTIFICATE_RULE_TYPES)[number];
  threshold: number;
}

/** ¿La asistencia de la estudiante en el módulo cumple la regla configurada? */
export function meetsRule(rule: CertificateRule, attended: number, total: number): boolean {
  if (rule.ruleType === 'MIN_ATTENDED_DAYS') return attended >= rule.threshold;
  // Comparación entera, sin redondear: con el 100 % vigente, 199 de 200 días (99,5 %) no puede contar como 100 %.
  return total > 0 && attended * 100 >= rule.threshold * total;
}

/** Autorización o bloqueo manual del certificado de este módulo para esta estudiante, si existe una activa. */
export type CertificateOverrideAction = 'AUTHORIZED' | 'BLOCKED';

/**
 * Momento en que se habilita el certificado de un módulo: el inicio (00:00 en Colombia) del día siguiente a su
 * último día con clase. `classDays` son los días (AAAA-MM-DD, hora de Colombia) con clase del módulo, incluidas las
 * que aún no ocurren: así no se abre a mitad de módulo. Sin clases programadas no hay fecha (null).
 */
export function moduleOpensAt(classDays: readonly string[]): Date | null {
  if (classDays.length === 0) return null;
  const lastDay = [...classDays].sort().at(-1) as string;
  return bogotaDayRangeUtc(lastDay)[1];
}

/**
 * Estado del certificado de un módulo: se habilita al terminar el módulo (`opensAt`, ver `moduleOpensAt`) y exige
 * que la asistencia cumpla la regla configurada para ese módulo.
 *
 * `exempt` ("Madrina", ya pagó su cupo) tiene los 5 certificados disponibles desde el día uno,
 * sin importar la fecha, el módulo ni la asistencia — bypass total y permanente. La única
 * excepción es un `override` `BLOCKED` puntual de admin, que bloquea igual a una estudiante exenta.
 *
 * Para una estudiante NO exenta, `override` manda sobre la regla de asistencia (`AUTHORIZED` la
 * salta, `BLOCKED` bloquea aunque cumpla la regla) pero nunca adelanta la fecha: mientras el módulo
 * no termine (o no tenga clases programadas) sigue `locked` sin importar el override.
 *
 * `issued`: la estudiante ya descargó este certificado. Lo conserva aunque la regla se haya endurecido después
 * (por ejemplo, el paso al 100 %): un certificado emitido no se retira, salvo bloqueo manual de admin.
 */
export function moduleStatus(
  opensAt: Date | null,
  now: Date,
  attended: number,
  total: number,
  rule: CertificateRule,
  exempt = false,
  override?: CertificateOverrideAction,
  issued = false,
): ModuleStatus {
  if (exempt || issued) return override === 'BLOCKED' ? 'blocked' : 'available';
  if (!opensAt || now < opensAt) return 'locked';
  if (override === 'BLOCKED') return 'blocked';
  if (override === 'AUTHORIZED') return 'available';
  if (total === 0) return 'no-classes';
  if (!meetsRule(rule, attended, total)) return 'low-attendance';
  return 'available';
}
