"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";
import type { Suscripcion, SuscripcionCobro } from "@/lib/types";
import {
  fetchSuscripciones,
  fetchCobros,
  insertSuscripcion,
  updateSuscripcion,
  deleteSuscripcion,
  confirmarCobro,
  deshacerCobro,
} from "@/lib/queries";
import { celdasMes, fechaCobro, moverMes } from "@/lib/suscripciones";
import { usePeriodo } from "@/lib/periodo-context";
import { formatFecha, hoyISO } from "@/lib/format";
import PageHeader from "./PageHeader";
import Money from "./Money";
import BottomSheet from "./BottomSheet";
import ConfirmDialog from "./ConfirmDialog";
import EmptyState from "./EmptyState";
import { SuscripcionForm, CobroForm } from "./SuscripcionForms";

const COLORES = [
  "bg-blue-600",
  "bg-emerald-600",
  "bg-violet-600",
  "bg-rose-600",
  "bg-amber-600",
  "bg-cyan-600",
];

function color(nombre: string): string {
  let h = 0;
  for (const c of nombre) h = (h * 31 + c.charCodeAt(0)) % 9973;
  return COLORES[h % COLORES.length];
}

function Inicial({ nombre, chica = false }: { nombre: string; chica?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full font-bold text-white ${color(nombre)} ${
        chica ? "h-4 w-4 text-[9px]" : "h-9 w-9 text-sm"
      }`}
    >
      {nombre.slice(0, 1).toUpperCase()}
    </span>
  );
}

export default function SuscripcionesVista() {
  const { recargarMovimientos } = usePeriodo();
  const hoy = hoyISO();
  const [mes, setMes] = useState(`${hoy.slice(0, 8)}01`);
  const [subs, setSubs] = useState<Suscripcion[]>([]);
  const [cobros, setCobros] = useState<SuscripcionCobro[]>([]);
  const [estado, setEstado] = useState<"cargando" | "listo" | "error">(
    "cargando",
  );
  const [editar, setEditar] = useState<
    { modo: "nueva" } | { modo: "editar"; s: Suscripcion } | null
  >(null);
  const [aConfirmar, setAConfirmar] = useState<Suscripcion | null>(null);
  const [aDeshacer, setADeshacer] = useState<SuscripcionCobro | null>(null);
  const [aBorrar, setABorrar] = useState<Suscripcion | null>(null);
  const [proc, setProc] = useState(false);
  const [errAccion, setErrAccion] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [s, c] = await Promise.all([fetchSuscripciones(), fetchCobros()]);
      setSubs(s);
      setCobros(c);
      setEstado("listo");
    } catch {
      setEstado("error");
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const cobroDe = (id: string) =>
    cobros.find((c) => c.suscripcion_id === id && c.mes === mes);
  // El estimado sale del último cobro confirmado antes de este mes.
  const anterior = (id: string) =>
    cobros.filter((c) => c.suscripcion_id === id && c.mes < mes).at(-1)?.monto;
  const estimado = (s: Suscripcion) => anterior(s.id) ?? s.monto_estimado;

  const falta = subs.reduce(
    (acc, s) => acc + (cobroDe(s.id) ? 0 : estimado(s)),
    0,
  );
  const cobrado = subs.reduce((acc, s) => acc + (cobroDe(s.id)?.monto ?? 0), 0);

  const porDia = (dia: number) =>
    subs.filter(
      (s) => Number(fechaCobro(mes, s.dia_cobro).slice(8)) === dia,
    );

  const nombreMes = new Date(mes + "T00:00:00").toLocaleDateString("es-PY", {
    month: "long",
    year: "numeric",
  });

  return (
    <div>
      <PageHeader
        title="Suscripciones"
        right={
          <button
            type="button"
            onClick={() => setEditar({ modo: "nueva" })}
            className="flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-medium text-blue-600"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Agregar
          </button>
        }
      />

      {estado === "error" && (
        <p className="text-sm text-red-600">
          No se pudieron cargar las suscripciones.
        </p>
      )}

      {estado === "listo" && (
        <>
          <div className="mb-3 rounded-2xl border border-slate-200 bg-white p-4 text-center">
            <Money value={falta} className="block text-3xl font-bold" />
            <p className="mt-1 text-xs text-slate-500">
              Falta que te cobren en {nombreMes}
            </p>
            {cobrado > 0 && (
              <p className="mt-1 text-xs text-slate-500">
                Ya cobrado:{" "}
                <Money value={cobrado} tono="tenue" className="text-xs" />
              </p>
            )}
          </div>

          <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="px-1 text-sm font-semibold text-slate-900 first-letter:uppercase">
                {nombreMes}
              </p>
              <div className="flex gap-1">
                <button
                  type="button"
                  aria-label="Mes anterior"
                  onClick={() => setMes(moverMes(mes, -1))}
                  className="rounded-lg p-2 text-slate-500 active:bg-slate-100"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Mes siguiente"
                  onClick={() => setMes(moverMes(mes, 1))}
                  className="rounded-lg p-2 text-slate-500 active:bg-slate-100"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-y-1 text-center">
              {["L", "M", "M", "J", "V", "S", "D"].map((d, i) => (
                <span key={i} className="text-[11px] font-medium text-slate-400">
                  {d}
                </span>
              ))}
              {celdasMes(mes).map((dia, i) => {
                const delDia = dia ? porDia(dia) : [];
                const esHoy = dia !== null && fechaCobro(mes, dia) === hoy;
                return (
                  <div key={i} className="flex h-11 flex-col items-center">
                    {dia !== null && (
                      <>
                        <span
                          className={`flex h-6 w-6 items-center justify-center rounded-full text-xs ${
                            esHoy
                              ? "bg-slate-900 font-bold text-white"
                              : "text-slate-700"
                          }`}
                        >
                          {dia}
                        </span>
                        <span className="mt-0.5 flex gap-0.5">
                          {delDia.slice(0, 3).map((s) =>
                            cobroDe(s.id) ? (
                              <Check
                                key={s.id}
                                className="h-4 w-4 text-green-600"
                                aria-label={`${s.nombre} cobrado`}
                              />
                            ) : (
                              <Inicial key={s.id} nombre={s.nombre} chica />
                            ),
                          )}
                        </span>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {subs.length === 0 ? (
            <EmptyState
              title="Todavía no cargaste suscripciones"
              hint="Tocá Agregar para registrar la primera."
            />
          ) : (
            <ul className="space-y-2">
              {subs.map((s) => {
                const c = cobroDe(s.id);
                const previo = anterior(s.id);
                const dif = c && previo !== undefined ? c.monto - previo : 0;
                return (
                  <li
                    key={s.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4"
                  >
                    <div className="flex items-center gap-3">
                      <Inicial nombre={s.nombre} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {s.nombre}
                        </p>
                        <p className="text-xs text-slate-500">
                          {c
                            ? `Cobrado el ${formatFecha(c.fecha)}`
                            : formatFecha(fechaCobro(mes, s.dia_cobro))}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <Money
                          value={c ? c.monto : estimado(s)}
                          className="block text-sm font-semibold"
                        />
                        <span className="text-xs text-slate-400">
                          {c ? "confirmado" : "aprox."}
                        </span>
                      </div>
                    </div>

                    {dif !== 0 && (
                      <p
                        className={`mt-2 text-xs ${
                          dif > 0 ? "text-red-600" : "text-green-600"
                        }`}
                      >
                        {dif > 0 ? "Subió " : "Bajó "}
                        <Money
                          value={Math.abs(dif)}
                          tono={dif > 0 ? "negativo" : "positivo"}
                          className="text-xs"
                        />{" "}
                        respecto del cobro anterior.
                      </p>
                    )}

                    <div className="mt-3 flex items-center justify-between">
                      {c ? (
                        <button
                          type="button"
                          onClick={() => {
                            setErrAccion(null);
                            setADeshacer(c);
                          }}
                          className="text-sm font-medium text-slate-500"
                        >
                          Deshacer
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setAConfirmar(s)}
                          className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white active:bg-blue-700"
                        >
                          Confirmar cobro
                        </button>
                      )}
                      <div className="flex gap-1">
                        <button
                          type="button"
                          aria-label={`Editar ${s.nombre}`}
                          onClick={() => setEditar({ modo: "editar", s })}
                          className="rounded-lg p-2 text-slate-400 active:bg-slate-100"
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Eliminar ${s.nombre}`}
                          onClick={() => {
                            setErrAccion(null);
                            setABorrar(s);
                          }}
                          className="rounded-lg p-2 text-slate-400 active:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      <BottomSheet
        open={editar !== null}
        onClose={() => setEditar(null)}
        title={editar?.modo === "editar" ? "Editar suscripción" : "Nueva suscripción"}
      >
        {editar && (
          <SuscripcionForm
            inicial={editar.modo === "editar" ? editar.s : undefined}
            onCancelar={() => setEditar(null)}
            onGuardar={async (datos) => {
              if (editar.modo === "editar") {
                await updateSuscripcion(editar.s.id, datos);
              } else {
                await insertSuscripcion(datos);
              }
              setEditar(null);
              await cargar();
            }}
          />
        )}
      </BottomSheet>

      <BottomSheet
        open={aConfirmar !== null}
        onClose={() => setAConfirmar(null)}
        title={`Cobro de ${aConfirmar?.nombre ?? ""}`}
      >
        {aConfirmar && (
          <CobroForm
            suscripcion={aConfirmar}
            estimado={estimado(aConfirmar)}
            fechaSugerida={fechaCobro(mes, aConfirmar.dia_cobro)}
            onCancelar={() => setAConfirmar(null)}
            onConfirmar={async (d) => {
              await confirmarCobro({
                suscripcionId: aConfirmar.id,
                mes,
                ...d,
              });
              setAConfirmar(null);
              await Promise.all([cargar(), recargarMovimientos()]);
            }}
          />
        )}
      </BottomSheet>

      <ConfirmDialog
        open={aDeshacer !== null}
        title="¿Deshacer este cobro?"
        description={
          errAccion ??
          (aDeshacer?.movimiento_id
            ? "También se resta del ítem de Gastos al que se había sumado."
            : "Solo se borra la confirmación.")
        }
        confirmLabel="Deshacer"
        loading={proc}
        onCancel={() => setADeshacer(null)}
        onConfirm={async () => {
          if (!aDeshacer) return;
          setProc(true);
          try {
            await deshacerCobro(aDeshacer.id);
            setADeshacer(null);
            await Promise.all([cargar(), recargarMovimientos()]);
          } catch {
            setErrAccion("No se pudo deshacer.");
          } finally {
            setProc(false);
          }
        }}
      />

      <ConfirmDialog
        open={aBorrar !== null}
        title="¿Eliminar esta suscripción?"
        description={
          errAccion ??
          `${aBorrar?.nombre} — se borra su historial de cobros. Lo que ya se sumó en Gastos queda como está.`
        }
        confirmLabel="Eliminar"
        loading={proc}
        onCancel={() => setABorrar(null)}
        onConfirm={async () => {
          if (!aBorrar) return;
          setProc(true);
          try {
            await deleteSuscripcion(aBorrar.id);
            setABorrar(null);
            await cargar();
          } catch {
            setErrAccion("No se pudo eliminar.");
          } finally {
            setProc(false);
          }
        }}
      />
    </div>
  );
}
