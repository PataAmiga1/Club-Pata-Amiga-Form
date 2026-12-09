import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { headers } from "next/headers";
import { Poppins } from "next/font/google";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isStaff, type Role } from "@/lib/permissions";
import { MEMBERSHIP_FEATURES_599 } from "@/lib/constants";
import { ALTAS_SON_599 } from "@/lib/plans/planes";
import { ofertaPublica599, type Oferta599 } from "@/lib/plans/oferta";
import { pesosDeOferta } from "@/lib/plans/oferta-texto";
import { registroAbierto } from "@/lib/registro";
import { vistaForzada, type EstadoCampana } from "@/lib/campanas/buen-fin";
import {
  CIFRAS_DE_PAUTA_NAVIDAD,
  NAVIDAD,
  cuadraConLaPautaNavidad,
  cuentasNavidad,
  enlaceNavidad,
  estadoNavidad,
} from "@/lib/campanas/navidad";
import { VistaNavidad } from "./VistaNavidad";
import { CuentaRegresivaNavidad } from "./CuentaRegresivaNavidad";
import { VideoCampana } from "./VideoCampana";
import { CodigoNavidad } from "./CodigoNavidad";
import { Mascota } from "./Mascota";
import { BotonFijo } from "./BotonFijo";
import { Esfera, Luces, Nieve } from "./Adornos";

/**
 * PATA NAVIDAD 2026 (9–25 dic). La abren los anuncios de Meta (META 5 y 6).
 * Su única tarea: que la persona llegue a /registro con PATANAVIDAD puesto.
 *
 * Dirección aprobada por Pablo el 8-dic (moodboard en navidad-2026/landing/):
 * A «video primero, una sola pantalla» + de C la barra de cuenta regresiva y el
 * botón fijo en móvil. Orden: barra → video + oferta → tarjeta del código →
 * tres cifras → cierre en verde petróleo con la letra chica.
 *
 * Técnica sacada de /buenfin: precios de la versión publicada (lo que cobra el
 * checkout) comparados contra la pauta, `?vista=antes|activa|terminada` solo
 * fuera de pataamiga.mx o con sesión del equipo, ViewContent con
 * consentimiento, Poppins cargada aquí y Fraiche (`font-display`) del layout.
 *
 * Después del 25-dic 23:59 (México) la página no promete el descuento: sin
 * barra, sin código, sin video (el video muestra el código) y el botón lleva
 * al registro sin promoción.
 */

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-poppins",
});

const C = {
  crema: "#EDE6D5",
  petroleo: "#015659",
  turquesa: "#00BFB3",
  turquesaClaro: "#64BCB6",
  rojo: "#C62B33",
};

const ASSETS = "/campanas/navidad-2026";

export const metadata: Metadata = {
  title: "Pata Navidad 2026 · Pata Amiga",
  // Sin precios: salen de la versión publicada; van en la página.
  description:
    "Del 9 al 25 de diciembre, usa el código PATANAVIDAD en tu membresía de salud para mascotas. Registra a tu peludo en pataamiga.mx.",
  alternates: { canonical: NAVIDAD.ruta },
  openGraph: {
    title: "Pata Navidad 2026 · Pata Amiga",
    description:
      "Una membresía. Beneficios para la salud de tu mascota. Código PATANAVIDAD, del 9 al 25 de diciembre.",
    url: NAVIDAD.ruta,
    siteName: "Pata Amiga",
    locale: "es_MX",
    type: "website",
  },
};

type Busqueda = Record<string, string | string[] | undefined>;

async function fueraDeProduccion(): Promise<boolean> {
  const host = ((await headers()).get("host") ?? "").toLowerCase();
  return !host.endsWith("pataamiga.mx");
}

/** `?vista=` solo para QA: fuera de producción o con sesión del equipo. */
async function vistaPermitida(): Promise<boolean> {
  if (await fueraDeProduccion()) return true;
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return false;
    const { data } = await supabase.from("profiles").select("role").eq("id", user.id).single();
    return isStaff((data?.role ?? null) as Role | null);
  } catch {
    return false;
  }
}

export default async function NavidadPage({
  searchParams,
}: {
  searchParams: Promise<Busqueda>;
}) {
  const busqueda = await searchParams;
  const forzada = vistaForzada(busqueda.vista);
  const qa = forzada !== null && (await vistaPermitida());
  const estado: EstadoCampana = qa && forzada ? forzada : estadoNavidad();

  // Precios y montos reales: los mismos que cobra el checkout.
  const admin = createAdminClient();
  const [oferta, abierto] = await Promise.all([
    ALTAS_SON_599 ? ofertaPublica599(admin) : Promise.resolve(null),
    registroAbierto(),
  ]);
  const principal: Oferta599 | null = oferta?.principal ?? null;
  const c = cuentasNavidad(
    principal
      ? { mensualPesos: principal.mensualPesos, anualPesos: principal.anualPesos }
      : {
          mensualPesos: CIFRAS_DE_PAUTA_NAVIDAD.mensualPesos,
          anualPesos: CIFRAS_DE_PAUTA_NAVIDAD.anualRegularPesos,
        },
  );
  const cuadra = principal !== null && cuadraConLaPautaNavidad(c);
  if (principal && !cuadra)
    console.warn("[navidad] los precios publicados no dan las cifras de la pauta", c);
  // Sin precio publicado o con el registro cerrado no se vende: el botón
  // llevaría a un checkout que se niega.
  const sePuedeContratar = principal !== null && abierto;
  const vende = estado === "activa" && sePuedeContratar;
  const terminada = estado === "terminada";
  const $ = pesosDeOferta;

  const enlace = enlaceNavidad(busqueda);
  const avisoQA = qa || (!cuadra && (await fueraDeProduccion()));

  return (
    <div
      className={`${poppins.variable} flex min-h-dvh flex-col ${vende ? "pb-[96px] md:pb-0" : ""}`}
      style={{
        backgroundColor: C.crema,
        color: C.petroleo,
        fontFamily: "var(--font-poppins), sans-serif",
      }}
    >
      <VistaNavidad estado={estado} />

      {avisoQA && (
        <div className="bg-[#1e1e1e] px-4 py-2 text-center text-[12px] leading-snug text-white">
          Solo para el equipo · vista «{estado}».{" "}
          {principal ? "" : "Sin precio publicado del plan $599: se muestran las cifras de la pauta. "}
          {principal && !cuadra
            ? `Los precios publicados (${$(c.mensual)}/mes, ${$(c.anualRegular)}/año) no dan las cifras de la pauta (${$(CIFRAS_DE_PAUTA_NAVIDAD.mensualPesos)}/mes, ${$(CIFRAS_DE_PAUTA_NAVIDAD.anualRegularPesos)}/año → ${$(CIFRAS_DE_PAUTA_NAVIDAD.anualNavidadPesos)}). `
            : ""}
          {!abierto ? "Registro cerrado en Ajustes del sitio. " : ""}
        </div>
      )}

      {/* ============ Barra de cuenta regresiva (de la dirección C) ============ */}
      {!terminada && (
        <div
          className="px-4 py-2 text-center text-[13px] font-medium leading-snug text-white sm:text-[14px]"
          style={{ background: C.rojo }}
        >
          <span className="font-semibold">{NAVIDAD.nombre}</span>
          <span aria-hidden> · </span>
          {estado === "antes" ? (
            <span>Arranca el {NAVIDAD.inicioEnTexto}</span>
          ) : (
            <CuentaRegresivaNavidad />
          )}
        </div>
      )}

      <header className="mx-auto flex w-full max-w-[1080px] items-center justify-between px-4 pt-4 sm:px-6 sm:pt-5">
        <Link href="/" aria-label="Pata Amiga — inicio">
          <Image src="/brand/logo-light-bg.svg" alt="Pata Amiga" width={104} height={35} priority />
        </Link>
        {!terminada && (
          <span className="rounded-full bg-white px-3 py-1.5 text-[12px] font-semibold">
            Código <strong className="font-mono tracking-[.08em]">{NAVIDAD.codigo}</strong>
          </span>
        )}
      </header>

      <main className="mx-auto flex w-full max-w-[1080px] flex-col gap-12 px-4 pb-10 pt-4 sm:gap-16 sm:px-6 sm:pt-8">
        {/* ============ Video + oferta + código: una sola pantalla ============ */}
        <section className="grid grid-cols-1 gap-x-12 gap-y-5 md:grid-cols-[minmax(0,420px)_1fr] md:grid-rows-[auto_auto]">
          <div className="flex flex-col gap-2.5 md:col-start-2 md:row-start-1 md:self-end">
            <p className="text-[12px] font-semibold uppercase tracking-[.14em]" style={{ color: C.turquesa }}>
              {terminada ? `${NAVIDAD.nombre} · terminó el 25 de diciembre` : `${NAVIDAD.nombre} · ${NAVIDAD.fechasEnTexto}`}
            </p>
            {terminada ? (
              <h1 className="font-display text-[38px] leading-[1.02] sm:text-[56px]">
                Una membresía. Beneficios para la salud de tu mascota.
              </h1>
            ) : (
              <>
                <h1 className="font-display text-[34px] leading-[1.02] sm:text-[52px]">
                  Tu primer mes de membresía:{" "}
                  <span className="whitespace-nowrap text-[52px] leading-none sm:text-[88px]">{$(c.primerMes)}</span>
                </h1>
                <p className="text-[15px] leading-snug sm:text-[17px]">
                  <strong>Después, {$(c.mensual)} al mes.</strong> O 12 meses por{" "}
                  <strong>{$(c.anualNavidad)}</strong> (antes <s>{$(c.anualRegular)}</s>).
                  <br />
                  <span className="text-[13px] opacity-80">Una mascota · IVA incluido</span>
                </p>
              </>
            )}
          </div>

          <div className="md:col-start-1 md:row-span-2 md:row-start-1 md:self-center">
            {terminada ? (
              // El video enseña el código: cerrada la promoción, solo la portada.
              <div className="relative mx-auto aspect-[4/5] w-full max-w-[min(100%,calc(56svh*0.8))] overflow-hidden rounded-[28px] md:max-w-[min(100%,calc(80svh*0.8))]">
                <Image
                  src={`${ASSETS}/pata-navidad-beneficios-4x5.webp`}
                  alt="Lorenzo y Canela: una membresía, beneficios para la salud de tu mascota"
                  fill
                  sizes="(min-width: 768px) 420px, 100vw"
                  className="object-cover"
                  priority
                />
              </div>
            ) : (
              <VideoCampana
                src={`${ASSETS}/pata-navidad-beneficios-4x5.mp4`}
                poster={`${ASSETS}/pata-navidad-beneficios-4x5.webp`}
                etiqueta="Video de Pata Navidad: los beneficios de la membresía Pata Amiga, con Lorenzo y Canela"
              />
            )}
          </div>

          <div
            id="codigo"
            className="relative flex flex-col gap-3 rounded-[22px] bg-white p-5 shadow-[0_2px_14px_rgba(1,86,89,.06)] md:col-start-2 md:row-start-2 md:self-start sm:p-6"
          >
            {!terminada && <Luces />}
            {terminada ? (
              <>
                <p className="text-[15px] font-semibold">
                  La promoción {NAVIDAD.nombre} terminó el 25 de diciembre.
                </p>
                <Boton href="/registro">Contrata tu membresía</Boton>
              </>
            ) : (
              <>
                <span className="text-[12px] font-semibold uppercase tracking-[.1em]" style={{ color: C.turquesaClaro }}>
                  Tu código
                </span>
                <CodigoNavidad codigo={NAVIDAD.codigo} />
                <p className="-mt-1 text-[13.5px] leading-snug">
                  {$(NAVIDAD.descuentoPesos)} de descuento en tu primer cobro.
                  Desde esta página el código ya va puesto; también puedes escribirlo en
                  «¿Tienes un código?» al elegir tu plan.
                </p>
                {vende ? (
                  <Boton href={enlace}>Registrar a mi peludo</Boton>
                ) : (
                  <span
                    aria-disabled
                    className="grid h-[54px] place-items-center rounded-full border-2 px-4 text-center text-[15px] font-semibold"
                    style={{ borderColor: C.turquesaClaro }}
                  >
                    {estado === "antes"
                      ? `Muy pronto: arranca el ${NAVIDAD.inicioEnTexto}`
                      : "La contratación no está disponible en este momento"}
                  </span>
                )}
              </>
            )}
          </div>
        </section>

        {/* ============ Tres cifras ============ */}
        <section aria-labelledby="cifras-t" className="flex flex-col gap-5">
          <h2 id="cifras-t" className="font-display text-[30px] leading-tight sm:text-[40px]">
            {/* Cerrada la promoción, esa frase ya es el titular de arriba. */}
            {terminada ? "Qué incluye" : "Una membresía. Beneficios para la salud de tu mascota."}
          </h2>
          <ol className="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-3">
            <Cifra
              adornada={!terminada}
              n={1}
              titulo="Emergencias graves"
              cifra={principal ? `${$(principal.emergencia.inicial)} → ${$(principal.emergencia.tope)}` : null}
              texto={
                principal
                  ? `Al año. Desde el mes ${principal.emergencia.aperturaMes}; crece cada mes pagado. Hospital, cirugía, estudios y medicinas.`
                  : "Hospital, cirugía, estudios y medicinas. Montos en el Reglamento de reintegros."
              }
            />
            <Cifra
              adornada={!terminada}
              n={2}
              titulo="Cuidados cotidianos"
              cifra={principal ? `${$(principal.cuidados.inicial)} → ${$(principal.cuidados.tope)}` : null}
              texto={
                principal
                  ? `Al año. Desde el día ${principal.cuidados.aperturaDia}; crece cada mes pagado. Consultas, vacunas, desparasitación y dental.`
                  : "Consultas, vacunas, desparasitación y dental. Montos en el Reglamento de reintegros."
              }
            />
            <Cifra
              adornada={!terminada}
              n={3}
              titulo={MEMBERSHIP_FEATURES_599[3].replace(/ 24\/7$/, "")}
              cifra="24/7"
              texto="Desde el primer día."
            />
          </ol>
          <p className="text-[13.5px] leading-relaxed">
            Montos por peludo y por año. Los tiempos de espera cuentan desde que el
            comité aprueba a tu peludo.
          </p>
        </section>

        {/* ============ Cierre en verde petróleo, con Lorenzo y Canela encima ============ */}
        <section
          id="cierre"
          aria-labelledby="cierre-t"
          className="relative mt-[80px] rounded-[28px] px-5 pb-7 pt-9 text-center text-white sm:mt-[100px] sm:px-10 sm:pb-9 sm:pt-11"
          style={{ background: C.petroleo }}
        >
          {!terminada && <Nieve />}
          <Mascota
            src={`${ASSETS}/lorenzo-sentado.mp4`}
            poster={`${ASSETS}/lorenzo-sentado.webp`}
            ancho={360}
            alto={398}
            className="pointer-events-none absolute bottom-full left-6 h-auto w-[104px] sm:left-12 sm:w-[140px]"
          />
          <Mascota
            src={`${ASSETS}/canela-mira-arriba.mp4`}
            poster={`${ASSETS}/canela-mira-arriba.webp`}
            ancho={360}
            alto={330}
            className="pointer-events-none absolute bottom-full right-6 h-auto w-[118px] sm:right-12 sm:w-[160px]"
          />
          <div className="relative mx-auto flex max-w-[620px] flex-col items-center gap-4">
            <h2 id="cierre-t" className="font-display text-[34px] leading-tight sm:text-[46px]">
              {terminada ? "Conoce la membresía" : "¡Así de fácil!"}
            </h2>
            <p className="text-[15px] leading-relaxed sm:text-[16px]">
              {terminada
                ? "Registra a tu mascota y elige la modalidad que prefieras, mes a mes o anual."
                : `Registra a tu mascota, elige mes a mes o anual y usa el código ${NAVIDAD.codigo}. Hasta el ${NAVIDAD.cierreEnTexto}.`}
            </p>
            {terminada ? (
              <Boton href="/registro" claro>
                Contrata tu membresía
              </Boton>
            ) : vende ? (
              <Boton href={enlace} claro>
                Registrar a mi peludo
              </Boton>
            ) : null}
          </div>

          <p className="relative mx-auto mt-7 max-w-[760px] text-left text-[12px] leading-relaxed text-white/85">
            {!terminada && (
              <>
                Promoción válida del 9 al 25 de diciembre de 2026, hasta las 23:59 h
                del centro de México, con el código {NAVIDAD.codigo}:{" "}
                {$(NAVIDAD.descuentoPesos)} de descuento en el primer cobro. Mes a
                mes: el primer mes cuesta {$(c.primerMes)} y desde el segundo,{" "}
                {$(c.mensual)} al mes por peludo. Anual: {$(c.anualNavidad)} por 12
                meses (precio regular {$(c.anualRegular)}); al renovar aplica el
                precio regular vigente. Precios en pesos mexicanos, IVA incluido.
                Meses sin intereses solo en anual, con tarjetas de crédito
                participantes y según las condiciones de tu banco. No acumulable con
                otros códigos de promoción.{" "}
              </>
            )}
            Los reintegros aplican después de los tiempos de espera y conforme al{" "}
            <Link href="/legales/reglamento-de-reintegros" className="underline">
              Reglamento de reintegros
            </Link>{" "}
            y los{" "}
            <Link href="/legales/terminos-y-condiciones" className="underline">
              Términos y condiciones
            </Link>
            . Pata Amiga es una membresía de salud para mascotas.
          </p>
        </section>
      </main>

      {/* ============ Botón fijo en móvil (de la dirección C), solo mientras se vende ============ */}
      {vende && (
        <BotonFijo
          href={enlace}
          texto="Registrar a mi peludo"
          nota={`Con ${NAVIDAD.codigo}: tu primer mes, ${$(c.primerMes)}`}
          vigilar="codigo cierre"
        />
      )}
    </div>
  );
}

/* --------------------------------------------------------------- piezas --- */

function Boton({
  href,
  claro = false,
  children,
}: {
  href: string;
  claro?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="grid h-[54px] w-full place-items-center rounded-full px-6 text-[16px] font-semibold shadow-[0_6px_18px_rgba(1,86,89,.25)] transition-opacity hover:opacity-90 sm:max-w-[360px]"
      style={claro ? { background: "#FFFFFF", color: C.petroleo } : { background: C.petroleo, color: "#FFFFFF" }}
    >
      {children}
    </Link>
  );
}

function Cifra({
  adornada,
  n,
  titulo,
  cifra,
  texto,
}: {
  adornada: boolean;
  n: number;
  titulo: string;
  cifra: string | null;
  texto: string;
}) {
  return (
    <li className="relative flex flex-col gap-2 rounded-[22px] bg-white p-5 sm:p-6">
      {adornada && <Luces />}
      <span className="flex items-center gap-3">
        {adornada ? (
          <Esfera n={n} />
        ) : (
          <span
            aria-hidden
            className="font-display grid size-9 flex-none place-items-center rounded-full border-2 text-[17px]"
            style={{ borderColor: C.turquesaClaro, color: C.turquesaClaro }}
          >
            {n}
          </span>
        )}
        <span className="text-[13px] font-semibold uppercase tracking-[.08em]" style={{ color: C.turquesaClaro }}>
          {titulo}
        </span>
      </span>
      {cifra && <span className="font-display text-[34px] leading-none sm:text-[38px]">{cifra}</span>}
      <span className="text-[14px] leading-snug">{texto}</span>
    </li>
  );
}
