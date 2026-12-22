"use client";

import { useEffect, useState } from "react";
import type { Movimiento, Suscripcion, NuevaSuscripcion } from "@/lib/types";
import { fetchMovimientos } from "@/lib/queries";
import { usePeriodo } from "@/lib/periodo-context";
import { parseMonto } from "@/lib/format";
import MontoInput from "./MontoInput";
import Money from "./Money";

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600";

const labelClass = "mb-1 block text-sm font-medium text-slate-700";

const claveGasto = (razon: string, concepto: string) =>
  JSON.stringify([razon, concepto]);

function Botones({
  guardando,
  texto,
  onCancelar,
  deshabilitado = false,
}: {
  guardando: boolean;
  texto: string;
  onCancelar: () => void;
  deshabilitado?: boolean;
}) {
  return (
    <div className="flex gap-2 pt-1">
      <button
        type="submit"
        disabled={guardando || deshabilitado}
        className="flex-1 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white active:bg-blue-700 disabled:opacity-60"
      >
        {guardando ? "Guardando…" : texto}
      </button>
      <button
        type="button"
        onClick={onCancelar}
        className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-medium text-slate-600"
      >
        Cancelar
      </button>
    </div>
  );
}

export function SuscripcionForm({
  inicial,
  onGuardar,
  onCancelar,
}: {
  inicial?: Suscripcion;
  onGuardar: (d: NuevaSuscripcion) => Promise<void>;
  onCancelar: () => void;
}) {
  const { movimientos } = usePeriodo();
  const [nombre, setNombre] = useState(inicial?.nombre ?? "");
  const [monto, setMonto] = useState(
    inicial ? String(inicial.monto_estimado) : "",
  );
  const [dia, setDia] = useState(inicial ? String(inicial.dia_cobro) : "");
  const actual =
    inicial?.gasto_razon != null
      ? claveGasto(inicial.gasto_razon, inicial.gasto_concepto ?? "")
      : "";
  const [gasto, setGasto] = useState(actual);
  const [g, setG] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const opciones = new Map(
    movimientos.map((m) => [
      claveGasto(m.razon, m.concepto),
      m.concepto ? `${m.razon} · ${m.concepto}` : m.razon,
    ]),
  );
  // El vínculo guardado puede no existir en el período que se está mirando.
  if (actual && !opciones.has(actual)) {
    opciones.set(actual, `${inicial!.gasto_razon} · ${inicial!.gasto_concepto}`);
  }

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const d = Number(dia);
        if (!nombre.trim()) return setErr("El nombre es obligatorio.");
        if (parseMonto(monto) <= 0) return setErr("Ingresá un monto mayor a 0.");
        if (!Number.isInteger(d) || d < 1 || d > 31)
          return setErr("El día de cobro va del 1 al 31.");
        const [razon, concepto] = gasto
          ? (JSON.parse(gasto) as [string, string])
          : [null, null];
        setG(true);
        try {
          await onGuardar({
            nombre: nombre.trim(),
            monto_estimado: parseMonto(monto),
            dia_cobro: d,
            gasto_razon: razon,
            gasto_concepto: concepto,
          });
        } catch {
          setErr("No se pudo guardar.");
          setG(false);
        }
      }}
      className="space-y-3"
    >
      <div>
        <label className={labelClass}>Nombre</label>
        <input
          className={inputClass}
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          placeholder="Spotify"
        />
      </div>
      <div>
        <label className={labelClass}>Cuánto te cobran (con impuestos)</label>
        <MontoInput value={monto} onChange={setMonto} placeholder="0" />
      </div>
      <div>
        <label className={labelClass}>Día de cobro</label>
        <input
          className={inputClass}
          inputMode="numeric"
          value={dia}
          onChange={(e) => setDia(e.target.value.replace(/\D/g, "").slice(0, 2))}
          placeholder="26"
        />
      </div>
      <div>
        <label className={labelClass}>Ítem de Gastos vinculado</label>
        <select
          className={inputClass}
          value={gasto}
          onChange={(e) => setGasto(e.target.value)}
        >
          <option value="">Ninguno</option>
          {[...opciones].map(([valor, texto]) => (
            <option key={valor} value={valor}>
              {texto}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-slate-400">
          Al confirmar un cobro se puede sumar a ese ítem.
        </p>
      </div>
      {err && <p className="text-sm text-red-600">{err}</p>}
      <Botones guardando={g} texto="Guardar" onCancelar={onCancelar} />
    </form>
  );
}

export function CobroForm({
  suscripcion,
  estimado,
  fechaSugerida,
  onConfirmar,
  onCancelar,
}: {
  suscripcion: Suscripcion;
  estimado: number;
  fechaSugerida: string;
  onConfirmar: (d: {
    fecha: string;
    monto: number;
    movimientoId: string | null;
  }) => Promise<void>;
  onCancelar: () => void;
}) {
  const { periodos } = usePeriodo();
  const [monto, setMonto] = useState(String(estimado));
  const [fecha, setFecha] = useState(fechaSugerida);
  const [gasto, setGasto] = useState<Movimiento | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [sumar, setSumar] = useState(false);
  const [g, setG] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const periodoId = periodos.find(
    (p) => p.fecha_inicio <= fecha && fecha <= p.fecha_fin,
  )?.id;
  const vinculado = suscripcion.gasto_razon != null;

  useEffect(() => {
    let activo = true;
    setGasto(null);
    setSumar(false);
    if (!vinculado || !periodoId) return;
    setBuscando(true);
    fetchMovimientos(periodoId)
      .then((movs) => {
        if (!activo) return;
        const m =
          movs.find(
            (x) =>
              x.razon === suscripcion.gasto_razon &&
              x.concepto === (suscripcion.gasto_concepto ?? ""),
          ) ?? null;
        setGasto(m);
        // Si ya tiene algo pagado, no se marca solo: evita contarlo dos veces.
        setSumar(m !== null && m.pagado === 0);
      })
      .catch(() => activo && setErr("No se pudo revisar Gastos."))
      .finally(() => activo && setBuscando(false));
    return () => {
      activo = false;
    };
  }, [
    periodoId,
    vinculado,
    suscripcion.gasto_razon,
    suscripcion.gasto_concepto,
  ]);

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (parseMonto(monto) <= 0) return setErr("Ingresá un monto mayor a 0.");
        if (!fecha) return setErr("La fecha es obligatoria.");
        setG(true);
        try {
          await onConfirmar({
            fecha,
            monto: parseMonto(monto),
            movimientoId: sumar && gasto ? gasto.id : null,
          });
        } catch {
          setErr("No se pudo confirmar. Revisá si ese mes ya estaba confirmado.");
          setG(false);
        }
      }}
      className="space-y-3"
    >
      <div>
        <label className={labelClass}>Lo que te cobraron</label>
        <MontoInput value={monto} onChange={setMonto} />
      </div>
      <div>
        <label className={labelClass}>Fecha</label>
        <input
          type="date"
          className={inputClass}
          value={fecha}
          onChange={(e) => setFecha(e.target.value)}
        />
      </div>

      {!vinculado ? (
        <p className="text-xs text-slate-500">
          Sin ítem de Gastos vinculado: solo se registra el cobro.
        </p>
      ) : buscando ? (
        <p className="text-xs text-slate-400">Buscando en Gastos…</p>
      ) : !gasto ? (
        <p className="text-xs text-amber-700">
          No encontré el ítem vinculado en el período de esa fecha: solo se
          registra el cobro.
        </p>
      ) : (
        <label className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
          <input
            type="checkbox"
            className="mt-1"
            checked={sumar}
            onChange={(e) => setSumar(e.target.checked)}
          />
          <span>
            Sumar a <strong>{gasto.concepto || gasto.razon}</strong> en Gastos
            <span className="block text-xs text-slate-500">
              Hoy tiene pagado <Money value={gasto.pagado} className="text-xs" />.
              {gasto.pagado > 0
                ? " Si ya anotaste este cobro ahí, dejalo sin marcar."
                : ""}
            </span>
          </span>
        </label>
      )}

      {err && <p className="text-sm text-red-600">{err}</p>}
      <Botones
        guardando={g}
        texto="Confirmar cobro"
        onCancelar={onCancelar}
        deshabilitado={buscando}
      />
    </form>
  );
}
