-- Cuentas Claras: esquema para Supabase.
-- Ejecutar una sola vez en SQL Editor de un proyecto nuevo.
begin;

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  invite_code text not null unique,
  created_at timestamptz not null default now()
);

-- Cada persona pertenece a un solo hogar (user_id es la llave primaria).
create table public.members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  role text not null default 'member' check (role in ('owner','member')),
  created_at timestamptz not null default now()
);
create index on public.members (household_id);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  kind text not null check (kind in ('income','expense')),
  icon text not null default '•' check (char_length(icon) <= 8),
  monthly_budget bigint check (monthly_budget > 0),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, household_id),
  check (kind = 'expense' or monthly_budget is null)
);
create index on public.categories (household_id);

create table public.debts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  kind text not null check (kind in ('card','loan')),
  balance bigint not null check (balance >= 0),
  balance_at timestamptz not null default now(),
  annual_rate numeric(6,3) not null default 0 check (annual_rate >= 0 and annual_rate < 1000),
  installment bigint check (installment > 0),
  due_day int check (due_day between 1 and 31),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, household_id)
);
create index on public.debts (household_id);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  target bigint not null check (target > 0),
  initial bigint not null default 0 check (initial >= 0),
  target_date date,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, household_id)
);
create index on public.goals (household_id);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  kind text not null check (kind in ('income','expense','debt_payment','saving','withdrawal')),
  amount bigint not null check (amount > 0 and amount <= 1000000000000),
  date date not null,
  note text not null default '' check (char_length(note) <= 200),
  category_id uuid,
  debt_id uuid,
  goal_id uuid,
  installments int not null default 1 check (installments between 1 and 60),
  created_at timestamptz not null default now(),
  -- Las llaves compuestas impiden enlazar datos de otro hogar.
  foreign key (category_id, household_id) references public.categories (id, household_id),
  foreign key (debt_id, household_id) references public.debts (id, household_id),
  foreign key (goal_id, household_id) references public.goals (id, household_id),
  check (case kind
    when 'income' then category_id is not null and debt_id is null and goal_id is null
    when 'expense' then category_id is not null and goal_id is null
    when 'debt_payment' then debt_id is not null and category_id is null and goal_id is null
    else goal_id is not null and category_id is null and debt_id is null end),
  check (installments = 1 or (kind = 'expense' and debt_id is not null))
);
create index on public.transactions (household_id, date desc);

-- La fecha del saldo la pone el servidor cada vez que el saldo cambia.
create function public.touch_balance() returns trigger language plpgsql set search_path = '' as $$
begin new.balance_at := now(); return new; end $$;
create trigger debts_balance_at before insert or update of balance on public.debts
  for each row execute function public.touch_balance();

-- ---------- Permisos ----------
create function public.my_household() returns uuid
language sql stable security definer set search_path = '' as $$
  select household_id from public.members where user_id = auth.uid()
$$;

alter table public.households enable row level security;
alter table public.members enable row level security;
alter table public.categories enable row level security;
alter table public.debts enable row level security;
alter table public.goals enable row level security;
alter table public.transactions enable row level security;

create policy ver on public.households for select to authenticated using (id = (select public.my_household()));
create policy ver on public.members for select to authenticated using (household_id = (select public.my_household()));
create policy hogar on public.categories for all to authenticated
  using (household_id = (select public.my_household())) with check (household_id = (select public.my_household()));
create policy hogar on public.debts for all to authenticated
  using (household_id = (select public.my_household())) with check (household_id = (select public.my_household()));
create policy hogar on public.goals for all to authenticated
  using (household_id = (select public.my_household())) with check (household_id = (select public.my_household()));
create policy ver on public.transactions for select to authenticated using (household_id = (select public.my_household()));
create policy crear on public.transactions for insert to authenticated
  with check (household_id = (select public.my_household()) and created_by = (select auth.uid()));
create policy editar on public.transactions for update to authenticated
  using (household_id = (select public.my_household())) with check (household_id = (select public.my_household()));
create policy borrar on public.transactions for delete to authenticated using (household_id = (select public.my_household()));

revoke all on public.households, public.members, public.categories, public.debts, public.goals, public.transactions from anon, authenticated;
grant select on public.households, public.members, public.categories, public.debts, public.goals, public.transactions to authenticated;
grant insert (household_id, name, kind, icon, monthly_budget) on public.categories to authenticated;
grant update (name, icon, monthly_budget, archived) on public.categories to authenticated;
grant insert (household_id, name, kind, balance, annual_rate, installment, due_day) on public.debts to authenticated;
grant update (name, balance, annual_rate, installment, due_day, archived) on public.debts to authenticated;
grant insert (household_id, name, target, initial, target_date) on public.goals to authenticated;
grant update (name, target, initial, target_date, archived) on public.goals to authenticated;
grant insert (household_id, kind, amount, date, note, category_id, debt_id, goal_id, installments) on public.transactions to authenticated;
grant update (kind, amount, date, note, category_id, debt_id, goal_id, installments) on public.transactions to authenticated;
grant delete on public.transactions to authenticated;

-- ---------- Operaciones del hogar ----------
create function public.new_invite_code() returns text language sql volatile set search_path = '' as $$
  select upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))
$$;

create function public.create_household(p_name text, p_member text) returns void
language plpgsql security definer set search_path = '' as $$
declare h uuid;
begin
  if auth.uid() is null then raise exception 'Inicia sesión'; end if;
  if public.my_household() is not null then raise exception 'Ya perteneces a un hogar'; end if;
  insert into public.households (name, invite_code) values (trim(p_name), public.new_invite_code()) returning id into h;
  insert into public.members (user_id, household_id, name, role) values (auth.uid(), h, trim(p_member), 'owner');
  insert into public.categories (household_id, name, kind, icon) values
    (h,'Salario','income','💼'),(h,'Otros ingresos','income','➕'),
    (h,'Mercado','expense','🛒'),(h,'Arriendo y vivienda','expense','🏠'),(h,'Servicios','expense','💡'),
    (h,'Transporte','expense','🚌'),(h,'Restaurantes','expense','🍽️'),(h,'Salud','expense','🩺'),
    (h,'Educación','expense','📚'),(h,'Ocio','expense','🎬'),(h,'Otros gastos','expense','📦');
end $$;

-- El código sirve una sola vez: se renueva cuando alguien entra.
create function public.join_household(p_code text, p_member text) returns void
language plpgsql security definer set search_path = '' as $$
declare h uuid;
begin
  if auth.uid() is null then raise exception 'Inicia sesión'; end if;
  if public.my_household() is not null then raise exception 'Ya perteneces a un hogar'; end if;
  update public.households set invite_code = public.new_invite_code()
    where invite_code = upper(regexp_replace(p_code, '[^0-9A-Za-z]', '', 'g')) returning id into h;
  if h is null then raise exception 'El código no es válido o ya se usó'; end if;
  insert into public.members (user_id, household_id, name) values (auth.uid(), h, trim(p_member));
end $$;

create function public.remove_member(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_user = auth.uid() then raise exception 'Usa la opción de salir del hogar'; end if;
  if not exists (select 1 from public.members where user_id = auth.uid() and role = 'owner') then
    raise exception 'Solo quien administra el hogar puede retirar personas';
  end if;
  delete from public.members where user_id = p_user and household_id = public.my_household();
  update public.households set invite_code = public.new_invite_code() where id = public.my_household();
end $$;

-- Si sale la última persona, el hogar y todos sus datos se eliminan.
create function public.leave_household() returns void
language plpgsql security definer set search_path = '' as $$
declare h uuid := public.my_household();
begin
  if h is null then return; end if;
  perform 1 from public.households where id = h for update;
  delete from public.members where user_id = auth.uid();
  if not exists (select 1 from public.members where household_id = h) then
    delete from public.transactions where household_id = h;
    delete from public.households where id = h;
  elsif not exists (select 1 from public.members where household_id = h and role = 'owner') then
    update public.members set role = 'owner'
      where user_id = (select user_id from public.members where household_id = h order by created_at limit 1);
  end if;
end $$;

revoke execute on function public.my_household(), public.new_invite_code(), public.touch_balance(),
  public.create_household(text,text), public.join_household(text,text),
  public.remove_member(uuid), public.leave_household() from public, anon, authenticated;
grant execute on function public.my_household(), public.create_household(text,text),
  public.join_household(text,text), public.remove_member(uuid), public.leave_household() to authenticated;

commit;
