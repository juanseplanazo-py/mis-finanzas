-- Opcional: carga las 4 suscripciones vistas en los extractos (montos del
-- último cobro, con impuestos). Correr DESPUÉS de la migración 008.
-- Idempotente: no duplica si ya existe una con el mismo nombre.
insert into public.suscripciones (nombre, monto_estimado, dia_cobro)
select v.nombre, v.monto, v.dia
from (values
  ('Disney+',       118814, 25),
  ('Spotify',        65646, 26),
  ('Apple US$2,99',  19979, 30),
  ('Apple US$1,99',  13872, 12)
) as v(nombre, monto, dia)
where not exists (
  select 1 from public.suscripciones s where s.nombre = v.nombre
);
