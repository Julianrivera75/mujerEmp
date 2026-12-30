# Registro de decisiones

## ADR-001: Certificados al terminar el módulo y con 100 % de asistencia (30-dic-2026)

**Estado:** vigente. Reemplaza la regla anterior de certificados por módulo.

### Contexto

- Antes, el certificado de cada módulo se habilitaba en los **últimos 5 días del mes calendario**, sin importar cuándo terminaban sus clases. El Módulo 3 terminó el 12 de diciembre y su certificado no se pudo descargar hasta el 27: la clienta lo reportó como "no se puede descargar".
- Las reglas de asistencia eran distintas por módulo: el Módulo 1 pedía un solo día y los módulos 2 a 5 pedían el 80 %.

### Decisión (pedida por la coordinación)

1. El certificado de un módulo se habilita **al terminar el módulo**: desde las 00:00 (hora de Colombia) del día siguiente a su última clase programada (no cancelada y con enlace de Meet). Se cuentan también las clases futuras, para no abrirlo a mitad de módulo. Sin clases programadas, el módulo sigue bloqueado.
2. Todos los módulos, 1 a 5, exigen el **100 % de asistencia por día** (migración `20261230120000_certificate_rules_100`).
3. Las madrinas (`certificateExempt`) tienen los certificados **desde el día cero**. Esto no cambia.
4. No se agrega una ventana de tiempo para marcar asistencia. Los clics anticipados ya registrados no se modifican.

### Guardrails

- **Un certificado ya emitido no se retira.** Si existe `CertificateIssuance` para la estudiante y el módulo, el certificado sigue disponible aunque no cumpla la regla nueva, salvo un bloqueo manual de admin.
- Las autorizaciones y bloqueos manuales (`CertificateOverride`) siguen mandando sobre la regla de asistencia. Ninguno adelanta la fecha de apertura.
- La descarga de soporte de admin sigue sin restricciones.
- La regla se puede volver a editar por módulo desde Certificados. `FALLBACK_RULE` es 100 % por si falta una fila.

### Impacto medido en producción (conteos de solo lectura, 30-dic-2026, estudiantes activas)

| Módulo | Se mantienen disponibles | Pasan de disponible a asistencia insuficiente | Ya descargados (se conservan) |
| ------ | ------------------------ | --------------------------------------------- | ----------------------------- |
| 1      | 6                        | 2                                             | 30                            |
| 2      | 24                       | 0                                             | 18                            |
| 3      | 24                       | 2                                             | 7                             |

Los módulos 4 y 5 aún no tienen clases y siguen bloqueados, salvo para las madrinas. Las 4 estudiantes afectadas se pueden corregir con la marca manual de asistencia, si sí asistieron, o con una autorización manual.

### Consecuencia operativa

Con el 100 %, una asistencia que no quedó registrada deja a la estudiante sin certificado. Esto pasa, por ejemplo, si entró a Meet con un enlace externo y no con «Entrar a la clase». La coordinación debe corregirla con **Asistencias → Marcar asistencia manual**.
