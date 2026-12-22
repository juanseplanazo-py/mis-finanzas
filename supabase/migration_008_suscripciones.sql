-- ============================================================================
-- Migración 008 — Suscripciones y cobros confirmados
-- ============================================================================
-- INCREMENTAL · NO DESTRUCTIVA · IDEMPOTENTE.
-- Crea dos tablas nuevas y dos funciones. NO modifica ningún dato existente.
-- Las funciones solo tocan un gasto cuando confirmás (o deshacés) un cobro
-- desde la app, y lo hacen en una sola transacción.
--
-- Ejecutar: Supabase Dashboard → SQL Editor → New query → pegar TODO → Run.
-- ============================================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1) Suscripciones ---------------------------------------------------------
create table if not exists public.suscripciones (
  id             uuid        primary key default gen_random_uuid(),
  nombre         text        not null,
  monto_estimado integer     not null default 0,   -- Gs, con impuestos
  dia_cobro      smallint    not null check (dia_cobro between 1 and 31),
  -- Gasto vinculado: se busca por razón + concepto en el período del cobro.
  gasto_razon    text,
  gasto_concepto text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

drop trigger if exists suscripciones_set_updated_at on public.suscripciones;
create trigger suscripciones_set_updated_at
  before update on public.suscripciones
  for each row execute function public.set_updated_at();

-- 2) Cobros confirmados (uno por suscripción y por mes) --------------------
create table if not exists public.suscripcion_cobros (
  id             uuid        primary key default gen_random_uuid(),
  suscripcion_id uuid        not null references public.suscripciones(id) on delete cascade,
  mes            date        not null,             -- primer día del mes
  fecha          date        not null,
  monto          integer     not null check (monto > 0),
  movimiento_id  uuid        references public.movimientos(id) on delete set null,
  detalle_id     uuid,
  puso_fecha     boolean     not null default false,
  created_at     timestamptz not null default now(),
  unique (suscripcion_id, mes)
);

alter table public.suscripciones enable row level security;
drop policy if exists "acceso_autenticado" on public.suscripciones;
create policy "acceso_autenticado" on public.suscripciones
  for all to authenticated using (true) with check (true);

alter table public.suscripcion_cobros enable row level security;
drop policy if exists "acceso_autenticado" on public.suscripcion_cobros;
create policy "acceso_autenticado" on public.suscripcion_cobros
  for all to authenticated using (true) with check (true);

-- 3) Confirmar un cobro (y, si se pide, sumarlo al gasto) ------------------
create or replace function public.confirmar_cobro(
  p_suscripcion uuid,
  p_mes         date,
  p_fecha       date,
  p_monto       integer,
  p_movimiento  uuid default null
) returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_nombre  text;
  v_cobro   uuid;
  v_mov     public.movimientos%rowtype;
  v_detalle uuid;
  v_pagado  bigint;
begin
  select nombre into v_nombre from public.suscripciones where id = p_suscripcion;
  if v_nombre is null then
    raise exception 'La suscripción no existe';
  end if;

  -- Si ese mes ya está confirmado, falla acá y no se toca nada.
  insert into public.suscripcion_cobros (suscripcion_id, mes, fecha, monto)
  values (p_suscripcion, date_trunc('month', p_mes)::date, p_fecha, p_monto)
  returning id into v_cobro;

  if p_movimiento is not null then
    select * into v_mov from public.movimientos where id = p_movimiento for update;
    if not found then
      raise exception 'El gasto no existe';
    end if;

    if v_mov.usar_detalles then
      insert into public.movimiento_detalles (movimiento_id, concepto, monto, fecha)
      values (p_movimiento, v_nombre, p_monto, p_fecha)
      returning id into v_detalle;
      select coalesce(sum(monto), 0) into v_pagado
        from public.movimiento_detalles where movimiento_id = p_movimiento;
    else
      v_pagado := v_mov.pagado + p_monto;
    end if;

    update public.movimientos
       set pagado = v_pagado,
           sobrante = inicial - v_pagado,
           fecha = coalesce(fecha, p_fecha)
     where id = p_movimiento;

    update public.suscripcion_cobros
       set movimiento_id = p_movimiento,
           detalle_id = v_detalle,
           puso_fecha = (v_mov.fecha is null)
     where id = v_cobro;
  end if;

  return v_cobro;
end;
$$;

-- 4) Deshacer un cobro (revierte lo que sumó) ------------------------------
create or replace function public.deshacer_cobro(p_cobro uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_c      public.suscripcion_cobros%rowtype;
  v_mov    public.movimientos%rowtype;
  v_pagado bigint;
begin
  select * into v_c from public.suscripcion_cobros where id = p_cobro for update;
  if not found then
    return;
  end if;

  if v_c.movimiento_id is not null then
    select * into v_mov from public.movimientos where id = v_c.movimiento_id for update;
    if found then
      v_pagado := null;
      if v_mov.usar_detalles then
        if v_c.detalle_id is not null then
          delete from public.movimiento_detalles where id = v_c.detalle_id;
          select coalesce(sum(monto), 0) into v_pagado
            from public.movimiento_detalles where movimiento_id = v_mov.id;
        end if;
      else
        v_pagado := greatest(v_mov.pagado - v_c.monto, 0);
      end if;

      if v_pagado is not null then
        update public.movimientos
           set pagado = v_pagado,
               sobrante = inicial - v_pagado,
               fecha = case when v_c.puso_fecha then null else fecha end
         where id = v_mov.id;
      end if;
    end if;
  end if;

  delete from public.suscripcion_cobros where id = p_cobro;
end;
$$;

revoke execute on function public.confirmar_cobro(uuid, date, date, integer, uuid) from public, anon;
revoke execute on function public.deshacer_cobro(uuid) from public, anon;
grant execute on function public.confirmar_cobro(uuid, date, date, integer, uuid) to authenticated;
grant execute on function public.deshacer_cobro(uuid) to authenticated;
