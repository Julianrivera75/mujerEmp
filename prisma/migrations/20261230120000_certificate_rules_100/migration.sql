-- Regla vigente para todos los módulos (1 a 5): el certificado exige el 100 % de asistencia por día.
-- Reemplaza la excepción del Módulo 1 (un día) y el 80 % de los demás. Ver docs/decisiones.md (ADR-001).
-- No toca autorizaciones manuales (CertificateOverride) ni certificados ya emitidos (CertificateIssuance):
-- quien ya descargó un certificado lo conserva (ver moduleStatus en src/lib/certificate-eligibility.ts).
UPDATE "CertificateModuleRule"
SET "ruleType" = 'MIN_ATTENDANCE_PERCENT', threshold = 100, "updatedAt" = CURRENT_TIMESTAMP
WHERE "moduleNumber" BETWEEN 1 AND 5;

INSERT INTO "CertificateModuleRule" (id, "moduleNumber", "ruleType", threshold, "updatedAt")
SELECT gen_random_uuid()::text, n, 'MIN_ATTENDANCE_PERCENT'::"CertificateRuleType", 100, CURRENT_TIMESTAMP
FROM generate_series(1, 5) AS n
WHERE NOT EXISTS (SELECT 1 FROM "CertificateModuleRule" r WHERE r."moduleNumber" = n);
