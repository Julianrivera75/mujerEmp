import { describe, expect, it } from 'vitest';
import { CERTIFICATE_MODULES, attendancePercentage } from '@/lib/modules';

describe('attendancePercentage', () => {
  it('redondea y evita dividir entre cero', () => {
    expect(attendancePercentage(2, 3)).toBe(67);
    expect(attendancePercentage(0, 0)).toBe(0);
  });
});

describe('CERTIFICATE_MODULES', () => {
  it('son cinco módulos mensuales consecutivos, de octubre de 2026 a febrero de 2027', () => {
    expect(CERTIFICATE_MODULES.map((m) => m.monthKey)).toEqual(['2026-10', '2026-11', '2026-12', '2027-01', '2027-02']);
    expect(CERTIFICATE_MODULES.map((m) => m.number)).toEqual([1, 2, 3, 4, 5]);
  });

  it('cada módulo tiene su arte y líneas válidas', () => {
    for (const m of CERTIFICATE_MODULES) {
      expect(m.art).toBe(`/certificados/modulo-${m.number}.jpg`);
      expect(m.name.x2).toBeGreaterThan(m.name.x1);
      expect(m.studentNumber.x2).toBeGreaterThan(m.studentNumber.x1);
      expect(m.studentNumber.y).toBeGreaterThan(m.name.y);
    }
  });
});
