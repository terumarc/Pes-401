-- 021 · Recargo de la cláusula de rescisión
--
-- Pagar la cláusula de un jugador de otro club cuesta su precio de mercado
-- más este % (30 por defecto). Lo cobra entero el club de origen.
-- Se cambia a mano en Finanzas (solo admins).
alter table public.leagues
  add column if not exists clause_surcharge numeric(5,2) not null default 30
  check (clause_surcharge >= 0 and clause_surcharge <= 500);
