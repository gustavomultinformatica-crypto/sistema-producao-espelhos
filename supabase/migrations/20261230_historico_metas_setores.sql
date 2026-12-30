-- Histórico por vigência diária. Instalar após 20260825_metas_setores.sql.
-- Não altera bipagens, produtos, perfis ou metas atuais.
begin;
create table if not exists public.metas_setores_historico (
  setor_id integer not null references public.metas_setores(setor_id),
  vigencia date not null,
  meta_diaria integer not null check (meta_diaria >= 0),
  registrado_em timestamptz not null default now(),
  primary key(setor_id,vigencia)
);
alter table public.metas_setores_historico enable row level security;
revoke all on public.metas_setores_historico from anon, authenticated;
grant select on public.metas_setores_historico to authenticated;
drop policy if exists "metas_historico_leitura" on public.metas_setores_historico;
create policy "metas_historico_leitura" on public.metas_setores_historico
  for select to authenticated using (true);

create or replace function public.registrar_historico_meta_setor()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.metas_setores_historico(setor_id,vigencia,meta_diaria)
  values (new.setor_id,(now() at time zone 'America/Sao_Paulo')::date,new.meta_diaria)
  on conflict(setor_id,vigencia) do update
    set meta_diaria=excluded.meta_diaria, registrado_em=now();
  return new;
end;
$$;
revoke all on function public.registrar_historico_meta_setor() from public, anon, authenticated;
drop trigger if exists registrar_historico_meta_setor on public.metas_setores;
create trigger registrar_historico_meta_setor after insert or update of meta_diaria
  on public.metas_setores for each row execute function public.registrar_historico_meta_setor();

-- A configuração anterior não contém histórico confiável. Inicia na data da instalação.
insert into public.metas_setores_historico(setor_id,vigencia,meta_diaria)
select setor_id,(now() at time zone 'America/Sao_Paulo')::date,meta_diaria
from public.metas_setores
on conflict(setor_id,vigencia) do nothing;
commit;
