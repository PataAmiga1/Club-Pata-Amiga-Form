import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { revisarPlazosDeReintegro, revisarRespuestasDe72Horas } from "@/lib/plazos-reintegro";
import { pedirTestimoniosAutomaticos } from "@/lib/testimonios";

/**
 * Cron diario: reintegros del $599 que pasaron de 5 días hábiles sin
 * depositarse (sección 3, 17-sep-2026). Marca y avisa; el mes gratis lo
 * aplica el equipo (sección 6).
 *
 * ⚠ AGENDARLO EN `vercel.json` DE `main`, dentro del merge — nunca en
 * `staging` (ver memoria «La trampa del merge a main»). Entrada sugerida:
 * `{"path": "/api/cron/plazos-reintegro", "schedule": "0 16 * * 1-5"}`
 * (10:00 hora de México, días hábiles).
 *
 * También avisa de los reintegros del $159 sin resolución después de 72 horas
 * (30-nov-2026). Solo avisa: en el $159 no hay mes gratis.
 *
 * También pide los testimonios de reintegros pagados (casos de éxito,
 * 13-oct-2026, `src/lib/testimonios.ts`). Va aquí y no en un cron propio para
 * no sumar entradas a `vercel.json`. Cada paso falla por su cuenta: si uno
 * truena, el otro corre igual.
 *
 * Protección: header "authorization: Bearer <CRON_SECRET>" o ?secret=, o el
 * propio cron de Vercel.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const url = new URL(request.url);
  const provided =
    request.headers.get("authorization")?.replace("Bearer ", "") ??
    url.searchParams.get("secret");
  const isVercelCron = request.headers.get("x-vercel-cron") !== null;
  if (secret) {
    if (provided !== secret && !isVercelCron)
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  } else if (!isVercelCron) {
    return NextResponse.json({ error: "CRON_SECRET no configurado" }, { status: 401 });
  }

  const admin = createAdminClient();
  const [plazos, respuestas, testimonios] = await Promise.allSettled([
    revisarPlazosDeReintegro(admin),
    revisarRespuestasDe72Horas(admin),
    pedirTestimoniosAutomaticos(admin),
  ]);
  const valor = <T,>(r: PromiseSettledResult<T>) =>
    r.status === "fulfilled" ? r.value : { error: String(r.reason) };
  return NextResponse.json({
    ok: [plazos, respuestas, testimonios].every((r) => r.status === "fulfilled"),
    ...valor(plazos),
    respuestas72h: valor(respuestas),
    testimonios: valor(testimonios),
  });
}
