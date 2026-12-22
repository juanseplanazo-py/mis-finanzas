import { supabase } from "./supabase";
import type {
  Periodo,
  NuevoPeriodo,
  Movimiento,
  NuevoMovimiento,
  MovimientoDetalle,
  NuevoMovimientoDetalle,
  DeudaAFavor,
  NuevaDeudaAFavor,
  DeudaMia,
  NuevaDeudaMia,
  FondoMovimiento,
  NuevoFondoMovimiento,
  MetaAhorro,
  NuevaMetaAhorro,
  Suscripcion,
  NuevaSuscripcion,
  SuscripcionCobro,
  Ahorro,
  NuevoAhorro,
  TarjetaCredito,
  NuevaTarjeta,
  TarjetaMovimiento,
  NuevoTarjetaMovimiento,
} from "./types";

// ===== Períodos ============================================================

export async function fetchPeriodos(): Promise<Periodo[]> {
  const { data, error } = await supabase
    .from("periodos")
    .select("*")
    .order("fecha_inicio", { ascending: false });
  if (error) throw error;
  return (data as Periodo[]) ?? [];
}

export async function updateIngreso(
  periodoId: string,
  ingreso: number,
): Promise<void> {
  const { error } = await supabase
    .from("periodos")
    .update({ ingreso })
    .eq("id", periodoId);
  if (error) throw error;
}

export async function updateAhorroReservado(
  periodoId: string,
  ahorro_reservado: number,
): Promise<void> {
  const { error } = await supabase
    .from("periodos")
    .update({ ahorro_reservado })
    .eq("id", periodoId);
  if (error) throw error;
}

export async function insertPeriodo(p: NuevoPeriodo): Promise<Periodo> {
  const { data, error } = await supabase
    .from("periodos")
    .insert(p)
    .select()
    .single();
  if (error) throw error;
  return data as Periodo;
}

/**
 * Elimina el período. Los movimientos asociados NO se borran (la FK es
 * `on delete set null`): quedan con `periodo_id = null`, es decir, dejan
 * de aparecer en cualquier período pero no se pierden en la base.
 */
export async function deletePeriodo(id: string): Promise<void> {
  const { error } = await supabase.from("periodos").delete().eq("id", id);
  if (error) throw error;
}

/**
 * Crea un período nuevo y clona los movimientos de `periodoAnteriorId`:
 * mismo razon/concepto/categoría/subcategoría/inicial/método de pago,
 * pero pagado en 0 y fecha en null (son gastos previstos de este período,
 * todavía no pagados). No modifica el período anterior.
 */
export async function duplicarPeriodo(
  nuevo: NuevoPeriodo,
  periodoAnteriorId: string,
): Promise<{ periodo: Periodo; cantidad: number }> {
  const periodo = await insertPeriodo(nuevo);
  const anteriores = await fetchMovimientos(periodoAnteriorId);
  if (anteriores.length === 0) return { periodo, cantidad: 0 };

  const clones: NuevoMovimiento[] = anteriores.map((m) => ({
    periodo_id: periodo.id,
    razon: m.razon,
    concepto: m.concepto,
    categoria: m.categoria,
    subcategoria: m.subcategoria,
    inicial: m.inicial,
    pagado: 0,
    sobrante: m.inicial,
    metodo_pago: m.metodo_pago,
    fecha: null,
  }));

  const { error } = await supabase.from("movimientos").insert(clones);
  if (error) throw error;

  return { periodo, cantidad: clones.length };
}

// ===== Movimientos ========================================================

export async function fetchMovimientos(periodoId: string): Promise<Movimiento[]> {
  const { data, error } = await supabase
    .from("movimientos")
    .select("*")
    .eq("periodo_id", periodoId)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true }); // desempate estable
  if (error) throw error;
  return (data as Movimiento[]) ?? [];
}

export async function fetchMovimiento(id: string): Promise<Movimiento | null> {
  const { data, error } = await supabase
    .from("movimientos")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return (data as Movimiento) ?? null;
}

/** Campos editables de un movimiento (los 8 del formulario + el sobrante calculado). */
export type CamposMovimiento = Pick<
  Movimiento,
  | "razon"
  | "concepto"
  | "categoria"
  | "subcategoria"
  | "inicial"
  | "pagado"
  | "sobrante"
  | "metodo_pago"
  | "fecha"
>;

export async function insertMovimiento(
  mov: NuevoMovimiento,
): Promise<Movimiento> {
  const { data, error } = await supabase
    .from("movimientos")
    .insert(mov)
    .select()
    .single();
  if (error) throw error;
  return data as Movimiento;
}

/** Actualiza la MISMA fila. No crea una nueva. No toca periodo_id. */
export async function updateMovimiento(
  id: string,
  campos: CamposMovimiento,
): Promise<void> {
  const { error } = await supabase
    .from("movimientos")
    .update(campos)
    .eq("id", id);
  if (error) throw error;
}

export async function deleteMovimiento(id: string): Promise<void> {
  const { error } = await supabase.from("movimientos").delete().eq("id", id);
  if (error) throw error;
}

// ===== Detalle de gastos (movimiento_detalles) ===========================

export async function fetchDetalles(
  movimientoId: string,
): Promise<MovimientoDetalle[]> {
  const { data, error } = await supabase
    .from("movimiento_detalles")
    .select("*")
    .eq("movimiento_id", movimientoId)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });
  if (error) throw error;
  return (data as MovimientoDetalle[]) ?? [];
}

export async function insertDetalle(d: NuevoMovimientoDetalle): Promise<void> {
  const { error } = await supabase.from("movimiento_detalles").insert(d);
  if (error) throw error;
}

export type CamposDetalle = Pick<
  MovimientoDetalle,
  "concepto" | "monto" | "fecha"
>;

export async function updateDetalle(
  id: string,
  campos: CamposDetalle,
): Promise<void> {
  const { error } = await supabase
    .from("movimiento_detalles")
    .update(campos)
    .eq("id", id);
  if (error) throw error;
}

export async function deleteDetalle(id: string): Promise<void> {
  const { error } = await supabase
    .from("movimiento_detalles")
    .delete()
    .eq("id", id);
  if (error) throw error;
}

/**
 * Activa/desactiva el modo detallado de un movimiento.
 * Al activar, `pagado` pasa a `nuevoPagado` (= suma de detalles) — decisión explícita.
 * Al desactivar, `pagado` queda como está (se pasa el valor actual).
 */
export async function setUsarDetalles(
  movimientoId: string,
  usar: boolean,
  pagado: number,
  sobrante: number,
): Promise<void> {
  const { error } = await supabase
    .from("movimientos")
    .update({ usar_detalles: usar, pagado, sobrante })
    .eq("id", movimientoId);
  if (error) throw error;
}

/** Escribe pagado/sobrante derivados (para movimientos con usar_detalles=true). */
export async function guardarPagadoDerivado(
  movimientoId: string,
  pagado: number,
  sobrante: number,
): Promise<void> {
  const { error } = await supabase
    .from("movimientos")
    .update({ pagado, sobrante })
    .eq("id", movimientoId);
  if (error) throw error;
}

// ===== Ahorros ============================================================

export async function fetchAhorros(): Promise<Ahorro[]> {
  const { data, error } = await supabase
    .from("ahorros")
    .select("*")
    .order("nombre", { ascending: true });
  if (error) throw error;
  return (data as Ahorro[]) ?? [];
}

export async function insertAhorro(a: NuevoAhorro): Promise<void> {
  const { error } = await supabase.from("ahorros").insert(a);
  if (error) throw error;
}

export async function updateAhorro(id: string, a: NuevoAhorro): Promise<void> {
  const { error } = await supabase.from("ahorros").update(a).eq("id", id);
  if (error) throw error;
}

export async function deleteAhorro(id: string): Promise<void> {
  const { error } = await supabase.from("ahorros").delete().eq("id", id);
  if (error) throw error;
}

// ===== Tarjetas de crédito ===============================================

export async function fetchTarjetas(): Promise<TarjetaCredito[]> {
  const { data, error } = await supabase
    .from("tarjetas_credito")
    .select("*")
    .order("nombre", { ascending: true });
  if (error) throw error;
  return (data as TarjetaCredito[]) ?? [];
}

export async function insertTarjeta(t: NuevaTarjeta): Promise<void> {
  const { error } = await supabase.from("tarjetas_credito").insert(t);
  if (error) throw error;
}

export async function updateTarjeta(id: string, t: NuevaTarjeta): Promise<void> {
  const { error } = await supabase
    .from("tarjetas_credito")
    .update(t)
    .eq("id", id);
  if (error) throw error;
}

export async function deleteTarjeta(id: string): Promise<void> {
  // Los conceptos asociados se borran por FK (on delete cascade).
  const { error } = await supabase
    .from("tarjetas_credito")
    .delete()
    .eq("id", id);
  if (error) throw error;
}

// ===== Conceptos de tarjeta =============================================

export async function fetchTarjetaMovimientos(): Promise<TarjetaMovimiento[]> {
  const { data, error } = await supabase
    .from("tarjeta_movimientos")
    .select("*")
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data as TarjetaMovimiento[]) ?? [];
}

export async function insertTarjetaMovimiento(
  m: NuevoTarjetaMovimiento,
): Promise<void> {
  const { error } = await supabase.from("tarjeta_movimientos").insert(m);
  if (error) throw error;
}

export type CamposTarjetaMovimiento = Pick<
  TarjetaMovimiento,
  "concepto" | "monto" | "tipo"
>;

export async function updateTarjetaMovimiento(
  id: string,
  m: CamposTarjetaMovimiento,
): Promise<void> {
  const { error } = await supabase
    .from("tarjeta_movimientos")
    .update(m)
    .eq("id", id);
  if (error) throw error;
}

export async function deleteTarjetaMovimiento(id: string): Promise<void> {
  const { error } = await supabase
    .from("tarjeta_movimientos")
    .delete()
    .eq("id", id);
  if (error) throw error;
}

// ===== Me deben (deudas a favor) =========================================

export async function fetchDeudas(): Promise<DeudaAFavor[]> {
  const { data, error } = await supabase
    .from("deudas_a_favor")
    .select("*")
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data as DeudaAFavor[]) ?? [];
}

export async function insertDeuda(d: NuevaDeudaAFavor): Promise<void> {
  const { error } = await supabase.from("deudas_a_favor").insert(d);
  if (error) throw error;
}

export async function updateDeuda(
  id: string,
  d: NuevaDeudaAFavor,
): Promise<void> {
  const { error } = await supabase.from("deudas_a_favor").update(d).eq("id", id);
  if (error) throw error;
}

export async function deleteDeuda(id: string): Promise<void> {
  const { error } = await supabase.from("deudas_a_favor").delete().eq("id", id);
  if (error) throw error;
}

// ===== Yo debo =============================================================

export async function fetchDeudasMias(): Promise<DeudaMia[]> {
  const { data, error } = await supabase
    .from("deudas_mias")
    .select("*")
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data as DeudaMia[]) ?? [];
}

export async function insertDeudaMia(d: NuevaDeudaMia): Promise<void> {
  const { error } = await supabase.from("deudas_mias").insert(d);
  if (error) throw error;
}

export async function updateDeudaMia(
  id: string,
  d: NuevaDeudaMia,
): Promise<void> {
  const { error } = await supabase.from("deudas_mias").update(d).eq("id", id);
  if (error) throw error;
}

export async function deleteDeudaMia(id: string): Promise<void> {
  const { error } = await supabase.from("deudas_mias").delete().eq("id", id);
  if (error) throw error;
}

// ===== Suscripciones =======================================================

export async function fetchSuscripciones(): Promise<Suscripcion[]> {
  const { data, error } = await supabase
    .from("suscripciones")
    .select("*")
    .order("dia_cobro", { ascending: true });
  if (error) throw error;
  return (data as Suscripcion[]) ?? [];
}

export async function insertSuscripcion(s: NuevaSuscripcion): Promise<void> {
  const { error } = await supabase.from("suscripciones").insert(s);
  if (error) throw error;
}

export async function updateSuscripcion(
  id: string,
  s: NuevaSuscripcion,
): Promise<void> {
  const { error } = await supabase.from("suscripciones").update(s).eq("id", id);
  if (error) throw error;
}

export async function deleteSuscripcion(id: string): Promise<void> {
  const { error } = await supabase.from("suscripciones").delete().eq("id", id);
  if (error) throw error;
}

export async function fetchCobros(): Promise<SuscripcionCobro[]> {
  const { data, error } = await supabase
    .from("suscripcion_cobros")
    .select("*")
    .order("mes", { ascending: true });
  if (error) throw error;
  return (data as SuscripcionCobro[]) ?? [];
}

/** Confirma un cobro; si `movimientoId` viene, lo suma a ese gasto (atómico). */
export async function confirmarCobro(p: {
  suscripcionId: string;
  mes: string;
  fecha: string;
  monto: number;
  movimientoId: string | null;
}): Promise<void> {
  const { error } = await supabase.rpc("confirmar_cobro", {
    p_suscripcion: p.suscripcionId,
    p_mes: p.mes,
    p_fecha: p.fecha,
    p_monto: p.monto,
    p_movimiento: p.movimientoId,
  });
  if (error) throw error;
}

export async function deshacerCobro(cobroId: string): Promise<void> {
  const { error } = await supabase.rpc("deshacer_cobro", { p_cobro: cobroId });
  if (error) throw error;
}

// ===== Metas de ahorro =====================================================

export async function fetchMetas(): Promise<MetaAhorro[]> {
  const { data, error } = await supabase
    .from("metas_ahorro")
    .select("*")
    .eq("archivada", false)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data as MetaAhorro[]) ?? [];
}

export async function insertMeta(m: NuevaMetaAhorro): Promise<void> {
  const { error } = await supabase.from("metas_ahorro").insert(m);
  if (error) throw error;
}

export async function updateMeta(
  id: string,
  m: NuevaMetaAhorro,
): Promise<void> {
  const { error } = await supabase.from("metas_ahorro").update(m).eq("id", id);
  if (error) throw error;
}

export async function deleteMeta(id: string): Promise<void> {
  const { error } = await supabase.from("metas_ahorro").delete().eq("id", id);
  if (error) throw error;
}

// ===== Fondo de emergencia =================================================

export async function fetchFondoMovimientos(): Promise<FondoMovimiento[]> {
  const { data, error } = await supabase
    .from("fondo_movimientos")
    .select("*")
    .order("fecha", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data as FondoMovimiento[]) ?? [];
}

export async function insertFondoMovimiento(
  m: NuevoFondoMovimiento,
): Promise<void> {
  const { error } = await supabase.from("fondo_movimientos").insert(m);
  if (error) throw error;
}

export async function updateFondoMovimiento(
  id: string,
  m: NuevoFondoMovimiento,
): Promise<void> {
  const { error } = await supabase
    .from("fondo_movimientos")
    .update(m)
    .eq("id", id);
  if (error) throw error;
}

export async function deleteFondoMovimiento(id: string): Promise<void> {
  const { error } = await supabase
    .from("fondo_movimientos")
    .delete()
    .eq("id", id);
  if (error) throw error;
}
