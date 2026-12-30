begin;
-- Histórico de metas por vigência diária, sem alterar as metas ou bipagens existentes.
create table if not exists public.metas_setores_historico (
  setor_id integer not null references public.metas_setores(setor_id),
  vigencia date not null,
  meta_diaria integer not null check (meta_diaria >= 0),
  registrado_em timestamptz not null default now(),
  primary key(setor_id,vigencia)
);
alter table public.metas_setores_historico enable row level security;
revoke all on public.metas_setores_historico from public, anon, authenticated;
grant select on public.metas_setores_historico to authenticated;
drop policy if exists "metas_historico_leitura" on public.metas_setores_historico;
create policy "metas_historico_leitura" on public.metas_setores_historico
  for select to authenticated using ((select public.usuario_e_admin()));

-- Mantém a leitura das metas atuais pelos colaboradores; restringe alterações a administradores ativos.
revoke all on public.metas_setores from public, anon, authenticated;
grant select, insert, update on public.metas_setores to authenticated;
drop policy if exists "Usuarios autenticados podem alterar metas" on public.metas_setores;
drop policy if exists "Usuarios autenticados podem inserir metas" on public.metas_setores;
drop policy if exists "metas_setores_insert_admin" on public.metas_setores;
drop policy if exists "metas_setores_update_admin" on public.metas_setores;
create policy "metas_setores_insert_admin" on public.metas_setores for insert to authenticated
  with check ((select public.usuario_e_admin()));
create policy "metas_setores_update_admin" on public.metas_setores for update to authenticated
  using ((select public.usuario_e_admin())) with check ((select public.usuario_e_admin()));

-- Função interna: somente a alteração autorizada da tabela de metas grava o histórico.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create or replace function private.registrar_historico_meta_setor()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.usuario_e_admin() then
    raise exception 'Somente administradores ativos podem alterar as metas' using errcode = '42501';
  end if;
  insert into public.metas_setores_historico(setor_id,vigencia,meta_diaria)
  values (new.setor_id,(now() at time zone 'America/Sao_Paulo')::date,new.meta_diaria)
  on conflict(setor_id,vigencia) do update
    set meta_diaria=excluded.meta_diaria, registrado_em=now();
  return new;
end;
$$;
revoke all on function private.registrar_historico_meta_setor() from public, anon, authenticated;
drop trigger if exists registrar_historico_meta_setor on public.metas_setores;
create trigger registrar_historico_meta_setor after insert or update of meta_diaria
  on public.metas_setores for each row execute function private.registrar_historico_meta_setor();

-- A configuração anterior não contém histórico confiável. Inicia na data da instalação.
insert into public.metas_setores_historico(setor_id,vigencia,meta_diaria)
select setor_id,(now() at time zone 'America/Sao_Paulo')::date,meta_diaria
from public.metas_setores
on conflict(setor_id,vigencia) do nothing;
commit;
