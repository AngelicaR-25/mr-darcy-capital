-- Cuentas Claras: condiciones de los créditos para mostrar intereses, seguro y desglose de cada pago.
-- Solo agrega columnas: es seguro sobre una base con datos y no necesita revisión previa.
--   rate_type          'EA' (efectiva anual) o 'NMV' (nominal mes vencido). annual_rate guarda la tasa tal como la dice el banco.
--   insurance          seguro mensual en pesos (0 si no tiene).
--   last_payment_date  desde cuándo corren los intereses; null = desde la fecha del saldo registrado.
-- Los créditos existentes quedan en EA, con seguro 0 y sin fecha de último pago.
begin;

alter table public.debts
  add column rate_type text not null default 'EA' check (rate_type in ('EA', 'NMV')),
  add column insurance bigint not null default 0 check (insurance >= 0 and insurance <= 1000000000000),
  add column last_payment_date date;

-- Son datos de créditos: una tarjeta conserva los valores por defecto.
alter table public.debts add constraint debts_loan_only_terms
  check (kind = 'loan' or (rate_type = 'EA' and insurance = 0 and last_payment_date is null));

-- Los permisos son por columna: sin estos grants el cliente no podría escribirlas.
grant insert (rate_type, insurance, last_payment_date) on public.debts to authenticated;
grant update (rate_type, insurance, last_payment_date) on public.debts to authenticated;

commit;
