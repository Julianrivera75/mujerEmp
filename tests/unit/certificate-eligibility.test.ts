import { describe, expect, it } from 'vitest';
import { meetsRule, moduleOpensAt, moduleStatus } from '@/lib/certificate-eligibility';

describe('meetsRule', () => {
  it('MIN_ATTENDANCE_PERCENT exige el porcentaje mínimo sobre los días con charlas', () => {
    const rule = { ruleType: 'MIN_ATTENDANCE_PERCENT' as const, threshold: 80 };
    expect(meetsRule(rule, 4, 5)).toBe(true); // 80 %
    expect(meetsRule(rule, 3, 5)).toBe(false); // 60 %
  });

  it('con el 100 % vigente, faltar a un solo día deja sin certificado', () => {
    const rule = { ruleType: 'MIN_ATTENDANCE_PERCENT' as const, threshold: 100 };
    expect(meetsRule(rule, 5, 5)).toBe(true);
    expect(meetsRule(rule, 4, 5)).toBe(false); // 80 %
    expect(meetsRule(rule, 6, 7)).toBe(false); // 86 %
    expect(meetsRule(rule, 199, 200)).toBe(false); // 99,5 %: no se redondea a 100
  });

  it('MIN_ATTENDED_DAYS exige una cantidad mínima de días, sin importar el porcentaje', () => {
    const rule = { ruleType: 'MIN_ATTENDED_DAYS' as const, threshold: 1 };
    expect(meetsRule(rule, 1, 10)).toBe(true); // 10 %, pero ya asistió al día mínimo
    expect(meetsRule(rule, 0, 10)).toBe(false);
  });
});

describe('moduleOpensAt', () => {
  it('abre a las 00:00 de Colombia del día siguiente a la última clase del módulo', () => {
    // Módulo 3: clases del 8 al 12 de diciembre → abre el 13 a las 00:00 en Colombia (05:00 UTC).
    const days = ['2026-12-10', '2026-12-08', '2026-12-12', '2026-12-09', '2026-12-11'];
    expect(moduleOpensAt(days)).toEqual(new Date('2026-12-13T05:00:00.000Z'));
  });

  it('cruza correctamente el fin de mes y de año', () => {
    expect(moduleOpensAt(['2026-12-31'])).toEqual(new Date('2027-01-01T05:00:00.000Z'));
  });

  it('sin clases programadas no hay fecha de apertura', () => {
    expect(moduleOpensAt([])).toBeNull();
  });
});

describe('moduleStatus', () => {
  const opensAt = new Date('2026-12-13T05:00:00.000Z');
  const beforeEnd = new Date('2026-12-13T04:59:00.000Z'); // 11:59 p. m. del 12 en Colombia
  const afterEnd = new Date('2026-12-20T15:00:00.000Z');
  const fullRule = { ruleType: 'MIN_ATTENDANCE_PERCENT' as const, threshold: 100 };
  const percentRule = { ruleType: 'MIN_ATTENDANCE_PERCENT' as const, threshold: 80 };
  const oneDayRule = { ruleType: 'MIN_ATTENDED_DAYS' as const, threshold: 1 };

  it('está bloqueado mientras el módulo no termina, aunque tenga asistencia completa', () => {
    expect(moduleStatus(opensAt, beforeEnd, 5, 5, fullRule)).toBe('locked');
    expect(moduleStatus(opensAt, new Date('2026-11-01T00:00:00Z'), 5, 5, fullRule)).toBe('locked');
  });

  it('sin clases programadas el módulo sigue bloqueado', () => {
    expect(moduleStatus(null, afterEnd, 0, 0, fullRule)).toBe('locked');
    expect(moduleStatus(null, afterEnd, 0, 0, fullRule, false, 'AUTHORIZED')).toBe('locked');
  });

  it('se habilita desde el primer instante del día siguiente a la última clase y sigue disponible después', () => {
    expect(moduleStatus(opensAt, opensAt, 5, 5, fullRule)).toBe('available');
    expect(moduleStatus(opensAt, new Date('2027-06-01T00:00:00Z'), 5, 5, fullRule)).toBe('available');
  });

  it('con la regla del 100 %, solo con todos los días presentes', () => {
    expect(moduleStatus(opensAt, afterEnd, 5, 5, fullRule)).toBe('available');
    expect(moduleStatus(opensAt, afterEnd, 4, 5, fullRule)).toBe('low-attendance');
    expect(moduleStatus(opensAt, afterEnd, 0, 5, fullRule)).toBe('low-attendance');
  });

  it('respeta cualquier otra regla configurada desde el panel', () => {
    expect(moduleStatus(opensAt, afterEnd, 4, 5, percentRule)).toBe('available');
    expect(moduleStatus(opensAt, afterEnd, 1, 10, oneDayRule)).toBe('available');
    expect(moduleStatus(opensAt, afterEnd, 0, 10, oneDayRule)).toBe('low-attendance');
  });

  it('sin días con charla para la estudiante no hay certificado, sin importar la regla', () => {
    expect(moduleStatus(opensAt, afterEnd, 0, 0, fullRule)).toBe('no-classes');
  });

  it('una autorización manual vuelve disponible el módulo aunque no cumpla la regla', () => {
    expect(moduleStatus(opensAt, afterEnd, 0, 10, fullRule, false, 'AUTHORIZED')).toBe('available');
    expect(moduleStatus(opensAt, afterEnd, 0, 0, fullRule, false, 'AUTHORIZED')).toBe('available');
  });

  it('un bloqueo manual impide el certificado aunque cumpla la regla o esté exenta', () => {
    expect(moduleStatus(opensAt, afterEnd, 5, 5, fullRule, false, 'BLOCKED')).toBe('blocked');
    expect(moduleStatus(opensAt, afterEnd, 5, 5, fullRule, true, 'BLOCKED')).toBe('blocked');
  });

  it('ni la autorización ni el bloqueo adelantan la fecha: antes del fin del módulo sigue "locked"', () => {
    expect(moduleStatus(opensAt, beforeEnd, 5, 5, fullRule, false, 'AUTHORIZED')).toBe('locked');
    expect(moduleStatus(opensAt, beforeEnd, 5, 5, fullRule, false, 'BLOCKED')).toBe('locked');
  });

  it('una estudiante exenta (Madrina) tiene el certificado desde el día cero, sin clases ni fecha', () => {
    expect(moduleStatus(null, new Date('2026-01-01T00:00:00Z'), 0, 0, fullRule, true)).toBe('available');
    expect(moduleStatus(opensAt, beforeEnd, 0, 0, fullRule, true)).toBe('available');
  });

  it('un bloqueo manual bloquea a una exenta aunque sea antes del fin del módulo', () => {
    expect(moduleStatus(opensAt, beforeEnd, 0, 0, fullRule, true, 'BLOCKED')).toBe('blocked');
  });

  it('un certificado ya emitido se conserva aunque la regla se endurezca después, salvo bloqueo manual', () => {
    expect(moduleStatus(opensAt, afterEnd, 4, 5, fullRule, false, undefined, true)).toBe('available');
    expect(moduleStatus(opensAt, afterEnd, 4, 5, fullRule, false, 'BLOCKED', true)).toBe('blocked');
  });
});
