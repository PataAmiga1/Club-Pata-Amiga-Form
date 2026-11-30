import type { createAdminClient } from "@/lib/supabase/admin";
import { notifyTeam } from "@/lib/alerts";
import { diaEnMexico, hoyEnMexico } from "@/lib/zona-horaria";
import { formatDateEs } from "@/lib/dates";
import { RUBRO_LABEL, esRubro599 } from "@/lib/reintegros-599";
import { ESTADOS_SIN_RESOLVER, vencidasDe72Horas } from "@/lib/plazos-72h";

type Admin = ReturnType<typeof createAdminClient>;

/**
 * «TE DEPOSITAMOS EN 5 DÍAS HÁBILES; SI NOS TARDAMOS MÁS, TU MES ES GRATIS».
 * Sección 3 del $599 (17-sep-2026).
 *
 * Decisión del equipo: el sistema DETECTA y AVISA; el mes gratis lo aplica el
 * equipo con un botón (sección 6). Aquí solo se marca `sla_breached_at` y se
 * avisa una vez por solicitud.
 *
 * Vencida = pasó su último día hábil (`due_business_date`) sin pagarse, o se
 * pagó DESPUÉS de ese día. Una denegada no genera mes gratis: no había
 * depósito que hacer.
 *
 * Sección 9: antes solo miraba las que seguían sin pagar. Una que vencía el
 * viernes y se pagaba el lunes antes de que corriera el cron se escapaba, y el
 * mes gratis prometido nunca se marcaba.
 */
export async function revisarPlazosDeReintegro(
  admin: Admin,
  hoy: string = hoyEnMexico(),
): Promise<{ vencidas: number }> {
  const { data } = await admin
    .from("reimbursements")
    .select("id, folio, category, amount_requested, due_business_date, status, paid_at, pets(name)")
    .not("due_business_date", "is", null)
    .lt("due_business_date", hoy)
    .is("sla_breached_at", null)
    .neq("status", "rejected");

  const vencidas = (data ?? []).filter(
    (v) =>
      v.status !== "paid" ||
      // Pagada: cuenta si el depósito cayó después de su último día hábil.
      (v.paid_at !== null && diaEnMexico(new Date(v.paid_at)) > v.due_business_date!),
  );
  if (vencidas.length === 0) return { vencidas: 0 };

  await admin
    .from("reimbursements")
    .update({ sla_breached_at: new Date().toISOString() })
    .in(
      "id",
      vencidas.map((v) => v.id),
    );

  const filas = vencidas
    .map((v) => {
      const pet = (Array.isArray(v.pets) ? v.pets[0] : v.pets) as { name?: string } | null;
      return `<li><strong>${v.folio}</strong> · ${pet?.name ?? "peludo"} · ${esRubro599(v.category) ? RUBRO_LABEL[v.category] : v.category} · $${Number(v.amount_requested).toLocaleString("es-MX")} · venció el ${formatDateEs(v.due_business_date!)}</li>`;
    })
    .join("");

  await notifyTeam(
    "notify_reimbursements",
    `⏰ ${vencidas.length} reintegro(s) pasaron de 5 días hábiles — corresponde mes gratis`,
    `<h2 style="color:#C22A56">Se venció el plazo de depósito</h2>
     <ul>${filas}</ul>
     <p>La promesa es: si nos tardamos más de 5 días hábiles, el mes de ese peludo es gratis. Aplícalo desde el panel → Reintegros → la solicitud.</p>`,
  );

  return { vencidas: vencidas.length };
}

/**
 * Reintegros del $159 sin resolución después de 72 horas (R-0004: nadie se
 * enteró). Avisa en CADA corrida del cron hasta que se resuelvan.
 *
 * ⚠ No marca `sla_breached_at` a propósito: esa marca habilita el botón de mes
 * gratis, que es una promesa solo del $599.
 */
export async function revisarRespuestasDe72Horas(
  admin: Admin,
  ahora: Date = new Date(),
): Promise<{ sinRespuesta: number; avisoEnviado: boolean }> {
  const { data, error } = await admin
    .from("reimbursements")
    .select("folio, amount_requested, status, created_at, due_business_date, pets(name)")
    .is("due_business_date", null)
    .in("status", [...ESTADOS_SIN_RESOLVER])
    .order("created_at", { ascending: true });
  // Sin esto, una consulta fallida se vería igual que «no hay vencidas».
  if (error) throw new Error(error.message);

  const vencidas = vencidasDe72Horas(data ?? [], ahora);
  if (vencidas.length === 0) return { sinRespuesta: 0, avisoEnviado: false };

  const filas = vencidas
    .map((v) => {
      const pet = (Array.isArray(v.pets) ? v.pets[0] : v.pets) as { name?: string } | null;
      return `<li><strong>${v.folio}</strong> · ${pet?.name ?? "peludo"} · $${Number(v.amount_requested).toLocaleString("es-MX")} MXN · entró el ${formatDateEs(diaEnMexico(new Date(v.created_at)))}</li>`;
    })
    .join("");

  const avisoEnviado = await notifyTeam(
    "notify_reimbursements",
    `⏰ ${vencidas.length} reintegro(s) sin respuesta después de 72 horas`,
    `<h2 style="color:#C22A56">Se venció el compromiso de respuesta</h2>
     <ul>${filas}</ul>
     <p>Revísalos en el panel → Reintegros. Este aviso se repite de lunes a viernes hasta que tengan resolución.</p>`,
  );

  return { sinRespuesta: vencidas.length, avisoEnviado };
}
