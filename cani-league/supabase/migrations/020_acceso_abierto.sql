-- 020 · Acceso abierto
--
-- Cualquier móvil o PC puede entrar en cualquier club, sin bloqueo y sin admin.
-- Una misma persona puede tener varios dispositivos dentro a la vez.
-- Pégalo entero en Supabase → SQL Editor → Run.

create or replace function public.entry_clubs_status()
 returns table(team_id uuid, owner_name text, locked boolean)
 language sql stable security definer set search_path to 'public'
as $function$
  select m.team_id, m.display_name, false
    from public.members m
   where m.team_id is not null;
$function$;

create or replace function public.join_club(p_team uuid, p_name text, p_code text default null::text)
 returns members
 language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_uid  uuid := auth.uid();
  v_name text := nullif(trim(p_name), '');
  v_me   public.members;
  v_first boolean;
begin
  if v_uid is null then
    raise exception 'No se ha podido abrir la sesión en este móvil. Vuelve a intentarlo.';
  end if;
  if not exists (select 1 from public.teams where id = p_team) or public.is_system_team(p_team) then
    raise exception 'Ese club no existe.';
  end if;
  if v_name is not null and length(v_name) > 40 then
    raise exception 'El nombre es demasiado largo.';
  end if;

  select * into v_me from public.members where team_id = p_team;

  if v_me.id is null then
    if v_name is null then
      raise exception 'Escribe tu nombre.';
    end if;

    v_first := not exists (select 1 from public.member_devices);
    if v_first then
      update public.members
         set display_name = v_name, team_id = p_team, onboarded_at = now(), last_seen_at = now()
       where id = (select id from public.members
                    where is_admin and team_id is null
                      and not exists (select 1 from public.member_devices d where d.member_id = members.id)
                    order by created_at limit 1)
      returning * into v_me;
    end if;

    if v_me.id is null then
      insert into public.members (email, display_name, team_id, is_admin, onboarded_at, last_seen_at)
      values ('club-' || p_team || '@cani-league.local', v_name, p_team, v_first, now(), now())
      returning * into v_me;
    end if;
  else
    -- Sin bloqueo: cualquier dispositivo entra como el dueño del club.
    update public.members
       set last_seen_at = now(), display_name = coalesce(v_name, display_name)
     where id = v_me.id
    returning * into v_me;
  end if;

  insert into public.member_devices (user_id, member_id) values (v_uid, v_me.id)
  on conflict (user_id) do update set member_id = excluded.member_id, last_seen_at = now();

  return v_me;
end $function$;
