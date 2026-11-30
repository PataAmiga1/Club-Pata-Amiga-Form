import { REIMBURSEMENT_SLA_HOURS } from "./constants.ts";

/**
 * Compromiso de respuesta del $159: 72 horas corridas desde que entra la
 * solicitud. El $599 trae `due_business_date` y se rige por sus 5 días hábiles
 * (`plazos-reintegro.ts`). Solo depende de las constantes, para probarse suelto.
 */

/** Estados que siguen esperando la resolución del comité. */
export const ESTADOS_SIN_RESOLVER = ["pending", "in_review"] as const;

export function vencidasDe72Horas<
  T extends { status: string; created_at: string; due_business_date: string | null },
>(filas: T[], ahora: Date): T[] {
  const limite = ahora.getTime() - REIMBURSEMENT_SLA_HOURS * 3_600_000;
  return filas.filter(
    (f) =>
      f.due_business_date === null &&
      (ESTADOS_SIN_RESOLVER as readonly string[]).includes(f.status) &&
      new Date(f.created_at).getTime() < limite,
  );
}
