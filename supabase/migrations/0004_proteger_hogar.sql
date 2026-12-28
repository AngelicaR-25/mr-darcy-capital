-- Cuentas Claras: la última persona de un hogar ya no puede salir.
-- Antes, al salir la última persona se borraban el hogar y todos sus movimientos.
-- Ahora leave_household() se rechaza en ese caso y no borra nada.
-- Se conserva todo lo demás: security definer, search_path vacío, el bloqueo del hogar
-- contra salidas simultáneas, el traspaso de administración a la persona más antigua
-- y los permisos (solo authenticated puede ejecutarla).
-- No toca datos: es seguro sobre una base con datos y no necesita revisión previa.
begin;

create or replace function public.leave_household() returns void
language plpgsql security definer set search_path = '' as $$
declare h uuid := public.my_household();
begin
  if h is null then return; end if;
  perform 1 from public.households where id = h for update;
  if (select count(*) from public.members where household_id = h) <= 1 then
    raise exception 'Eres la única persona del hogar; no puedes salir';
  end if;
  delete from public.members where user_id = auth.uid();
  if not exists (select 1 from public.members where household_id = h and role = 'owner') then
    update public.members set role = 'owner'
      where user_id = (select user_id from public.members where household_id = h order by created_at limit 1);
  end if;
end $$;

-- create or replace conserva los permisos; se repiten para que el archivo no dependa de eso.
revoke execute on function public.leave_household() from public, anon, authenticated;
grant execute on function public.leave_household() to authenticated;

commit;
