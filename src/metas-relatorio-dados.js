import {supabase} from './supabase.js';
import {diaSP,somarDias,inicioSP,diasEntre,montarRelatorio} from './metas-relatorio-core.js';

export async function lerMetas(ate=diaSP()){
  const [{data:atuais,error},{data:historico,error:erroHist}]=await Promise.all([
    supabase.from('metas_setores').select('setor_id,meta_diaria').order('setor_id'),
    supabase.from('metas_setores_historico').select('setor_id,vigencia,meta_diaria').lte('vigencia',ate).order('vigencia',{ascending:false}).order('setor_id')
  ]);
  if(error)throw error;
  // Compatibilidade até a migração de histórico ser instalada. Não atribui metas atuais ao passado.
  if(erroHist&&!['42P01','PGRST205','PGRST204'].includes(erroHist.code))throw erroHist;
  let hist=historico||[];
  if(!erroHist&&hist.length===1000){
    for(let offset=1000;;offset+=1000){
      const {data,error:e}=await supabase.from('metas_setores_historico').select('setor_id,vigencia,meta_diaria').lte('vigencia',ate).order('vigencia',{ascending:false}).order('setor_id').range(offset,offset+999);
      if(e)throw e;hist.push(...(data||[]));if((data||[]).length<1000)break;
    }
  }
  return {atuais:atuais||[],historico:hist,historicoAtivo:!erroHist};
}
export async function lerBipagens(de,ate){
  const todas=[], tamanho=1000;
  const desde=inicioSP(de), fim=inicioSP(somarDias(ate,1));
  for(let offset=0;;offset+=tamanho){
    const {data,error}=await supabase.from('bipagens').select('id,setor_id,produto_id,criado_em').gte('criado_em',desde).lt('criado_em',fim).order('criado_em').order('id').range(offset,offset+tamanho-1);
    if(error)throw error;
    todas.push(...(data||[]));if((data||[]).length<tamanho)break;
  }
  return todas;
}
export async function consultarRelatorio(de,ate){
  const dias=diasEntre(de,ate);
  if(dias.length>90)throw new Error('Selecione até 90 dias por consulta. Você pode consultar qualquer data anterior em intervalos de até 90 dias.');
  if(ate>diaSP())throw new Error('A data final não pode ser futura.');
  const [dados,bips]=await Promise.all([lerMetas(ate),lerBipagens(de,ate)]);
  return {...dados,linhas:montarRelatorio(dias,bips,dados.historico,dados.atuais)};
}
export async function salvarMetas(valores){
  if(valores.length!==6||new Set(valores.map(x=>x.setor_id)).size!==6||valores.some(x=>!Number.isInteger(x.setor_id)||x.setor_id<1||x.setor_id>6||!Number.isInteger(x.meta_diaria)||x.meta_diaria<0||x.meta_diaria>2147483647))throw new Error('Informe seis metas inteiras e não negativas.');
  const {data:{user},error:authError}=await supabase.auth.getUser();
  if(authError||!user)throw new Error('Entre novamente no sistema.');
  const {data:perfil,error:pError}=await supabase.from('perfis').select('papel,ativo').eq('usuario_id',user.id).maybeSingle();
  if(pError||perfil?.papel!=='admin'||!perfil?.ativo)throw new Error('Somente administradores ativos podem alterar as metas.');
  const {error}=await supabase.from('metas_setores').upsert(valores.map(x=>({...x,atualizado_por:user.id,atualizado_em:new Date().toISOString()})),{onConflict:'setor_id'});
  if(error)throw error;
  window.dispatchEvent(new Event('metasSetoresAtualizadas'));
}
