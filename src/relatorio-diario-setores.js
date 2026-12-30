import {supabase} from './supabase.js';
import {SETORES,diaSP,somarDias,resumir,percentual,csvRelatorio} from './metas-relatorio-core.js';
import {consultarRelatorio,salvarMetas,lerMetas} from './metas-relatorio-dados.js';

const num=n=>n==null?'—':Number(n).toLocaleString('pt-BR',{maximumFractionDigits:1});
const dataBR=d=>d.split('-').reverse().join('/');
const pct=n=>n==null?'—':num(n)+'%';
let overlay=null,timer=null;
function estilo(){
  if(document.getElementById('rds-style'))return;
  const s=document.createElement('style');s.id='rds-style';s.textContent=`
  .rds{position:fixed;inset:0;z-index:100000;background:#eef3f9;color:#172033;overflow:auto;padding:24px;font-family:Inter,Arial,sans-serif}.rds *{box-sizing:border-box}.rds-shell{max-width:1500px;margin:auto;display:grid;gap:16px}.rds-head,.rds-panel,.rds-card{background:#fff;border:1px solid #dfe7f1;border-radius:18px;padding:20px;box-shadow:0 4px 18px #0f172a08}.rds-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.rds h1{font-size:clamp(23px,2.4vw,34px);margin:0 0 6px}.rds h2{font-size:19px;margin:0 0 12px}.rds p{color:#64748b;margin:4px 0 10px;font-size:13px}.rds button{width:auto;margin:0;padding:10px 15px;border-radius:9px}.rds .rds-secondary{background:#e2e8f0;color:#172033}.rds-controls{display:flex;gap:10px;flex-wrap:wrap;align-items:end}.rds-controls label{min-width:142px;flex:1;font-size:12px;font-weight:700;margin:0}.rds-controls input,.rds-controls select,.rds-goals input{margin-top:5px;padding:10px;width:100%}.rds-quick{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}.rds-quick button{background:#e2e8f0;color:#172033}.rds-quick button[aria-pressed=true]{background:#2563eb;color:white}.rds-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.rds-card h3{font-size:16px;margin:0 0 14px}.rds-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.rds-stats span{display:block;font-size:11px;color:#64748b;font-weight:700}.rds-stats b{display:block;font-size:clamp(18px,2vw,29px);margin-top:4px;font-variant-numeric:tabular-nums}.rds-track{height:9px;background:#e2e8f0;border-radius:20px;overflow:hidden;margin:13px 0 6px}.rds-track i{display:block;height:100%;background:#d97706;border-radius:20px}.rds-track i.ok{background:#16a34a}.rds-good{color:#15803d}.rds-bad{color:#a16207}.rds-muted{color:#64748b}.rds-info{background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe;border-radius:10px;padding:12px;font-size:13px}.rds-info[data-kind=erro]{background:#fff1f2;color:#9f1239;border-color:#fecdd3}.rds-table-wrap{overflow-x:auto}.rds table{width:100%;border-collapse:collapse;font-size:13px;min-width:650px}.rds th,.rds td{padding:12px 10px;text-align:right;border-bottom:1px solid #e2e8f0;white-space:nowrap}.rds th:first-child,.rds td:first-child{text-align:left}.rds th{background:#f1f5f9;color:#334155;font-size:12px}.rds td b{font-size:15px}.rds td small{display:block;color:#64748b;margin-top:4px}.rds tfoot{background:#f8fafc;font-weight:700}.rds-goals{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:12px 0}.rds-goals label{display:block;font-size:13px;font-weight:700;margin:0}.rds-edit-actions{display:flex;gap:8px;flex-wrap:wrap}.rds [hidden]{display:none!important}.rds-status{font-size:12px;color:#64748b}.rds button:disabled{opacity:.6;cursor:not-allowed}.rds :focus-visible{outline:3px solid #93c5fd;outline-offset:2px}
  @media(max-width:1000px){.rds-cards,.rds-goals{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:650px){.rds{padding:10px}.rds-head,.rds-panel,.rds-card{padding:14px}.rds-cards,.rds-goals{grid-template-columns:1fr}.rds-controls label{min-width:120px}.rds-controls button{flex:1}.rds-head button{width:100%}}
  `;document.head.appendChild(s);
}
function fechar(){clearInterval(timer);timer=null;overlay?.remove();overlay=null;}
function mensagem(o,txt,kind='info'){const e=o.querySelector('[data-msg]');e.hidden=!txt;e.textContent=txt;e.dataset.kind=kind;}
function render(o,resultado){
  const filtro=o.querySelector('[data-setor]').value;
  const linhas=resultado.linhas,selecionados=SETORES.filter(s=>filtro==='todos'||String(s.id)===filtro),soma=resumir(linhas);
  o.querySelector('[data-cards]').innerHTML=soma.filter(s=>selecionados.some(x=>x.id===s.id)).map(s=>{
    const p=s.pct,classe=p==null?'rds-muted':p>=100?'rds-good':'rds-bad';
    return `<article class="rds-card"><h3>${s.nome}</h3><div class="rds-stats"><div><span>Meta no período</span><b>${num(s.meta)}</b></div><div><span>Produzidas</span><b>${num(s.feito)}</b></div><div><span>Faltam (por dia)</span><b class="${classe}">${num(s.falta)}</b></div></div><div class="rds-track" role="progressbar" aria-label="Atingimento da meta" aria-valuemin="0" aria-valuemax="100" ${p==null?'':'aria-valuenow="'+Math.min(100,Math.round(p))+'"'}><i class="${p>=100?'ok':''}" style="width:${p==null?0:Math.min(100,p)}%"></i></div><div class="${classe}"><b>${pct(p)}</b> · ${s.meta===null?'Histórico de meta incompleto':s.meta===0?'Sem meta definida':p>=100?'Meta atingida':'Abaixo da meta'}</div><p>Média: ${num(s.media)} peças por dia</p></article>`;
  }).join('');
  const linha=(x)=>{const p=percentual(x.feito,x.meta);return `<td><b>${num(x.feito)}</b><small>${x.meta===null?'Meta desconhecida':x.meta===0?'Sem meta':num(x.meta)+' meta · '+pct(p)}</small></td>`};
  o.querySelector('[data-table]').innerHTML=`<thead><tr><th>Data</th>${selecionados.map(s=>'<th>'+s.nome+'</th>').join('')}</tr></thead><tbody>${linhas.map(l=>'<tr><td>'+dataBR(l.dia)+'</td>'+selecionados.map(s=>linha(l.setores[s.id-1])).join('')+'</tr>').join('')}</tbody><tfoot><tr><td>Total</td>${selecionados.map(s=>'<td>'+num(soma[s.id-1].feito)+'<small>Meta: '+num(soma[s.id-1].meta)+'</small></td>').join('')}</tr><tr><td>Média diária</td>${selecionados.map(s=>'<td>'+num(soma[s.id-1].media)+'</td>').join('')}</tr></tfoot>`;
  o.querySelector('[data-range]').textContent=dataBR(linhas[0].dia)+' a '+dataBR(linhas.at(-1).dia)+' · '+linhas.length+' dia(s)';
  o.querySelector('[data-status]').textContent='Atualizado às '+new Date().toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo'});
  o.querySelector('[data-export]').disabled=false;
  o.querySelector('[data-historico]').hidden=resultado.historicoAtivo;
}
export async function abrirRelatorioSetores(editar=false){
  if(overlay){if(editar)overlay.querySelector('[data-edit]').click();return;}
  const {data:{user}}=await supabase.auth.getUser();
  if(!user)return;
  const {data:perfil}=await supabase.from('perfis').select('papel,ativo').eq('usuario_id',user.id).maybeSingle();
  if(perfil?.papel!=='admin'||!perfil.ativo)return;
  if(overlay)return;
  estilo();
  const o=document.createElement('section');o.className='rds';o.setAttribute('aria-label','Relatório diário e metas por setor');overlay=o;
  const hoje=diaSP();let resultado=null,ocupado=false;
  o.innerHTML=`<div class="rds-shell"><header class="rds-head"><div><h1>Relatório diário por setor</h1><p>Produção real a partir das bipagens. Metas independentes para os seis processos.</p></div><button type="button" data-close class="rds-secondary">← Voltar</button></header>
  <section class="rds-panel"><div class="rds-quick"><button type="button" data-quick="1" aria-pressed="true">Hoje</button><button type="button" data-quick="7" aria-pressed="false">7 dias</button><button type="button" data-quick="30" aria-pressed="false">30 dias</button></div><div class="rds-controls"><label>Data inicial<input type="date" data-de max="${hoje}" value="${hoje}"></label><label>Data final<input type="date" data-ate max="${hoje}" value="${hoje}"></label><label>Setor<select data-setor><option value="todos">Todos os setores</option>${SETORES.map(s=>'<option value="'+s.id+'">'+s.nome+'</option>').join('')}</select></label><button type="button" data-fetch>Consultar</button><button type="button" data-edit class="rds-secondary">Definir metas</button><button type="button" data-export class="rds-secondary" disabled>Exportar CSV (Excel)</button></div><p data-status role="status">Carregando...</p><div class="rds-info" data-msg hidden role="status"></div><div class="rds-info" data-historico hidden>O relatório de produção funciona normalmente. O histórico de metas precisa ser ativado no banco; as metas de datas anteriores não serão presumidas.</div></section>
  <section class="rds-panel" data-editor hidden><h2>Metas diárias por setor</h2><p>As alterações valem de hoje em diante. Informe 0 para um setor sem meta. Cada meta é usada também na TV da fábrica.</p><form data-form><div class="rds-goals">${SETORES.map(s=>'<label>'+s.nome+'<input data-goal="'+s.id+'" type="number" min="0" max="2147483647" step="1" required inputmode="numeric"></label>').join('')}</div><div class="rds-edit-actions"><button type="submit" data-save>Salvar metas</button><button type="button" data-cancel class="rds-secondary">Cancelar</button></div><div class="rds-info" data-save-msg hidden role="status"></div></form></section>
  <div class="rds-cards" data-cards></div><section class="rds-panel"><h2>Histórico diário de produção</h2><p data-range></p><p>Peças únicas por setor e data. A média inclui todos os dias do período, inclusive dias sem bipagens. A produção final da fábrica corresponde à embalagem, não à soma dos setores.</p><div class="rds-table-wrap"><table data-table aria-label="Produção diária por setor"></table></div></section></div>`;
  document.body.appendChild(o);
  const editor=o.querySelector('[data-editor]'),save=o.querySelector('[data-save]'),de=o.querySelector('[data-de]'),ate=o.querySelector('[data-ate]'),buscar=o.querySelector('[data-fetch]');
  async function consultar(auto=false){
    if(ocupado||!o.isConnected)return;
    ocupado=true;buscar.disabled=true;o.querySelector('[data-export]').disabled=true;const bloqueados=[de,ate,...o.querySelectorAll('[data-quick]'),o.querySelector('[data-edit]')];bloqueados.forEach(x=>x.disabled=true);
    if(!auto){resultado=null;o.querySelector('[data-cards]').replaceChildren();o.querySelector('[data-table]').replaceChildren();o.querySelector('[data-range]').textContent='';mensagem(o,'');o.querySelector('[data-status]').textContent='Consultando bipagens...';}
    try{const res=await consultarRelatorio(de.value,ate.value);if(!o.isConnected)return;resultado=res;render(o,res);mensagem(o,'');}
    catch(e){if(o.isConnected){mensagem(o,e.message||'Não foi possível consultar os dados.','erro');o.querySelector('[data-status]').textContent='Falha na atualização. Consulte novamente.';}}
    finally{ocupado=false;buscar.disabled=false;bloqueados.forEach(x=>x.disabled=false);}
  }
  function invalidar(){if(ocupado)return;resultado=null;o.querySelector('[data-export]').disabled=true;o.querySelector('[data-cards]').replaceChildren();o.querySelector('[data-table]').replaceChildren();o.querySelector('[data-range]').textContent='';o.querySelector('[data-status]').textContent='Clique em Consultar para aplicar as datas.';}
  o.querySelector('[data-close]').onclick=fechar;
  buscar.onclick=()=>consultar();
  [de,ate].forEach(el=>el.onchange=()=>{o.querySelectorAll('[data-quick]').forEach(b=>b.setAttribute('aria-pressed','false'));invalidar();});
  o.querySelectorAll('[data-quick]').forEach(b=>b.onclick=()=>{if(ocupado)return;const d=diaSP();de.max=ate.max=d;ate.value=d;de.value=somarDias(d,1-Number(b.dataset.quick));o.querySelectorAll('[data-quick]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));consultar();});
  o.querySelector('[data-setor]').onchange=()=>{if(resultado)render(o,resultado);};
  o.querySelector('[data-export]').onclick=()=>{if(!resultado)return;const blob=new Blob([csvRelatorio(resultado.linhas,o.querySelector('[data-setor]').value)],{type:'text/csv;charset=utf-8;'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='producao-setores-'+resultado.linhas[0].dia+'-'+resultado.linhas.at(-1).dia+'.csv';o.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  o.querySelector('[data-edit]').onclick=async()=>{if(!editor.hidden)return;editor.hidden=false;save.disabled=true;const msg=o.querySelector('[data-save-msg]');msg.hidden=false;msg.dataset.kind='info';msg.textContent='Carregando metas atuais...';try{const {atuais}=await lerMetas();for(const s of SETORES){const m=atuais.find(x=>Number(x.setor_id)===s.id);editor.querySelector('[data-goal="'+s.id+'"]').value=m?.meta_diaria??'';}msg.hidden=true;save.disabled=false;}catch(e){msg.dataset.kind='erro';msg.textContent='Não foi possível carregar as metas atuais: '+(e.message||'erro de conexão');}};
  o.querySelector('[data-cancel]').onclick=()=>{editor.hidden=true;};
  o.querySelector('[data-form]').onsubmit=async e=>{e.preventDefault();const msg=o.querySelector('[data-save-msg]');save.disabled=true;msg.hidden=false;msg.dataset.kind='info';msg.textContent='Salvando metas...';try{await salvarMetas(SETORES.map(s=>({setor_id:s.id,meta_diaria:editor.querySelector('[data-goal="'+s.id+'"]').valueAsNumber})));msg.textContent='Metas salvas com sucesso. Válidas a partir de hoje.';await consultar();}catch(err){msg.dataset.kind='erro';msg.textContent=err.message||'Falha ao salvar metas.';}finally{save.disabled=false;}};
  timer=setInterval(()=>{if(!document.hidden&&editor.hidden&&resultado&&ate.value===diaSP())consultar(true);},30000);
  await consultar();
  if(editar&&o.isConnected)o.querySelector('[data-edit]').click();
}
function instalar(){
  const nav=document.querySelector('.appNav');
  if(!nav){if(overlay)fechar();return;}
  if(nav.querySelector('[data-rds-button]'))return;
  const b=document.createElement('button');b.type='button';b.dataset.rdsButton='true';b.textContent='Relatório diário por setor';b.onclick=()=>abrirRelatorioSetores();nav.appendChild(b);
}
instalar();new MutationObserver(instalar).observe(document.body,{childList:true,subtree:true});
