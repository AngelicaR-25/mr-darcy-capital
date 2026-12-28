-- Cuentas Claras: integridad de movimientos y topes de monto. Para bases con datos.
--
-- ANTES DE APLICAR: ejecuta esta consulta de solo lectura en el SQL Editor.
-- Lista las filas que incumplen las reglas nuevas. Si devuelve filas, corrígelas
-- primero; de lo contrario el paso de los topes falla y no se aplica nada.
--
-- select 'transactions' as tabla, t.id, 'categoría de otro tipo que el movimiento' as problema
--   from public.transactions t join public.categories c on c.id = t.category_id
--   where c.kind <> t.kind
-- union all
-- select 'transactions', t.id, 'gasto ligado a un crédito (solo se admiten tarjetas)'
--   from public.transactions t join public.debts d on d.id = t.debt_id
--   where t.kind = 'expense' and d.kind <> 'card'
-- union all
-- select 'debts', id, 'saldo o cuota sobre el tope' from public.debts
--   where balance > 1000000000000 or installment > 1000000000000
-- union all
-- select 'goals', id, 'meta o ahorro inicial sobre el tope' from public.goals
--   where target > 1000000000000 or initial > 1000000000000
-- union all
-- select 'categories', id, 'presupuesto sobre el tope' from public.categories
--   where monthly_budget > 1000000000000;
--
-- Los enlaces a elementos archivados que ya existen no cuentan como problema:
-- la regla de archivados solo se aplica a enlaces nuevos o cambiados.
begin;

-- ---------- Enlaces de los movimientos ----------
-- Corre con los permisos de quien guarda (no es security definer): bajo RLS solo
-- ve su hogar. Si no ve el elemento, lo rechaza la llave foránea compuesta.
create function public.check_tx_links() returns trigger language plpgsql set search_path = '' as $$
declare c record; d record; g record;
begin
  if new.category_id is not null then
    select kind, archived into c from public.categories where id = new.category_id;
    if found then
      if c.kind <> new.kind then
        raise exception 'La categoría no corresponde al tipo de movimiento' using errcode = 'check_violation';
      end if;
      if c.archived and (tg_op = 'INSERT' or new.category_id is distinct from old.category_id) then
        raise exception 'La categoría está archivada' using errcode = 'check_violation';
      end if;
    end if;
  end if;
  if new.debt_id is not null then
    select kind, archived into d from public.debts where id = new.debt_id;
    if found then
      if new.kind = 'expense' and d.kind <> 'card' then
        raise exception 'Un gasto solo se puede pagar con una tarjeta' using errcode = 'check_violation';
      end if;
      if d.archived and (tg_op = 'INSERT' or new.debt_id is distinct from old.debt_id) then
        raise exception 'La deuda está archivada' using errcode = 'check_violation';
      end if;
    end if;
  end if;
  if new.goal_id is not null then
    select archived into g from public.goals where id = new.goal_id;
    if found and g.archived and (tg_op = 'INSERT' or new.goal_id is distinct from old.goal_id) then
      raise exception 'La meta está archivada' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;

create trigger transactions_links before insert or update on public.transactions
  for each row execute function public.check_tx_links();

revoke execute on function public.check_tx_links() from public, anon, authenticated;

-- ---------- Topes de monto (transactions.amount ya lo tiene) ----------
-- not valid + validate toma un bloqueo más corto sobre tablas con datos.
alter table public.debts
  add constraint debts_balance_max check (balance <= 1000000000000) not valid,
  add constraint debts_installment_max check (installment <= 1000000000000) not valid;
alter table public.goals
  add constraint goals_target_max check (target <= 1000000000000) not valid,
  add constraint goals_initial_max check (initial <= 1000000000000) not valid;
alter table public.categories
  add constraint categories_monthly_budget_max check (monthly_budget <= 1000000000000) not valid;

alter table public.debts validate constraint debts_balance_max;
alter table public.debts validate constraint debts_installment_max;
alter table public.goals validate constraint goals_target_max;
alter table public.goals validate constraint goals_initial_max;
alter table public.categories validate constraint categories_monthly_budget_max;

commit;
