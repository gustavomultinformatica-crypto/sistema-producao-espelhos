import { supabase } from './supabase.js';
import { diaSP, inicioSP, somarDias, diasEntre, montarRelatorio, resumir } from './metas-relatorio-core.js';
import { lerMetas } from './metas-relatorio-dados.js';

const setores=[
  {id:1,nome:'Corte e destaque'},{id:2,nome:'Cola e EVA'},{id:3,nome:'Colagem do couro'},
  {id:4,nome:'Limpeza'},{id:5,nome:'Finalização e alça'},{id:6,nome:'Embalagem'}
];
const PAGE_SIZE=1000;
let atualizando=false;
let ultimoPeriodo='';
let adminCache={valor:null,expira:0};
let timerDebounce=null;
let periodoForcado=null;
let periodoPersonalizado=null;
const cachePeriodos=new Map();
const CACHE_MS=120000;
let tokenAtualizacao=0;

function garantirEstilo(){
  if(document.getElementById('adminDashboardStyle'))return;
  const s=document.createElement('style');s.id='adminDashboardStyle';s.textContent=`
  .factoryMonitor{margin:18px 0;display:grid;gap:14px}.fmHead{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;background:#0f172a;color:#fff;border-radius:18px;padding:18px 20px}.fmHead h2{margin:0 0 4px;font-size:21px}.fmHead p{margin:0;color:#cbd5e1;font-size:13px}.fmRefresh{border:0;border-radius:10px;background:#fff;color:#0f172a;padding:10px 13px;font-weight:800;cursor:pointer}.fmCards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.fmCard,.fmPanel{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:16px;box-shadow:0 5px 20px rgba(15,23,42,.05)}.fmCard small{display:block;color:#64748b;font-weight:700;margin-bottom:6px}.fmCard strong{font-size:29px;color:#0f172a}.fmCard p{margin:4px 0 0;color:#64748b;font-size:12px}.fmGrid{display:grid;grid-template-columns:1.15fr .85fr;gap:14px}.fmPanel h3{margin:0 0 3px;font-size:17px;color:#0f172a}.fmSub{font-size:12px;color:#64748b;margin-bottom:13px}.fmSector{display:grid;grid-template-columns:28px 1fr auto;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid #f1f5f9}.fmSector:last-child{border-bottom:0}.fmNum{width:28px;height:28px;display:grid;place-items:center;border-radius:9px;background:#eff6ff;color:#2563eb;font-weight:900;font-size:12px}.fmSector b{display:block;font-size:13px}.fmSector span{font-size:11px;color:#64748b}.fmSector strong{font-size:20px}.fmBar{height:6px;background:#e2e8f0;border-radius:99px;overflow:hidden;margin-top:5px}.fmBar i{display:block;height:100%;background:#2563eb;border-radius:99px}.fmListRow{display:grid;grid-template-columns:1fr auto;gap:10px;align-items:center;padding:10px 0;border-bottom:1px solid #f1f5f9}.fmListRow:last-child{border-bottom:0}.fmListRow b{font-size:13px}.fmListRow small{display:block;color:#64748b;margin-top:2px}.fmListRow strong{font-size:18px}.fmWip{display:grid;grid-template-columns:repeat(3,1fr);gap:9px;margin-top:10px}.fmWip div{background:#f8fafc;border-radius:12px;padding:10px;text-align:center}.fmWip b{display:block;font-size:20px}.fmWip span{font-size:10px;color:#64748b}.fmUpdated{text-align:right;color:#94a3b8;font-size:11px}.periodBar{display:flex!important;align-items:center!important;gap:10px!important;flex-wrap:wrap!important}.fmCustom{display:flex;align-items:end;gap:8px;flex-wrap:wrap;margin:0 0 0 8px;padding:0;background:transparent;border:0}.fmCustom label{display:grid;gap:5px;font-size:12px;font-weight:800;color:#475569}.fmCustom input{padding:9px 10px;border:1px solid #cbd5e1;border-radius:9px;font:inherit}.fmCustom button{padding:10px 14px;border:0;border-radius:9px;background:#2563eb;color:#fff;font-weight:900;cursor:pointer}.fmCustomStatus{font-size:11px;color:#475569;align-self:center}.fmCustom label{min-width:130px}.fmCustom input{max-width:145px}@media(max-width:900px){.fmCards{grid-template-columns:repeat(2,1fr)}.fmGrid{grid-template-columns:1fr}}@media(max-width:520px){.fmCards{grid-template-columns:1fr 1fr;gap:8px}.fmCard{padding:13px}.fmCard strong{font-size:25px}.fmWip{grid-template-columns:repeat(2,1fr)}}`;
  document.head.appendChild(s);
}
function periodoPorTexto(txt){txt=String(txt||'').toLowerCase();if(txt.includes('30'))return{chave:'30d',dias:30,label:'30 dias'};if(txt.includes('7'))return{chave:'7d',dias:7,label:'7 dias'};return{chave:'hoje',dias:1,label:'Hoje'};}
function periodoAtual(){if(periodoPersonalizado)return periodoPersonalizado;if(periodoForcado)return periodoForcado;const ativo=[...document.querySelectorAll('.periodBar button.active')][0];return periodoPorTexto(ativo?.textContent||'Hoje');}
function inicio(dias){return new Date(inicioSP(somarDias(diaSP(),1-dias)))}
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot',"'":'&#039;'}[c]))}

function diasInclusivos(a,b){const x=new Date(a);x.setHours(0,0,0,0);const y=new Date(b);y.setHours(0,0,0,0);return Math.max(1,Math.round((y-x)/86400000)+1)}
function garantirPeriodoPersonalizado(barra){
  if(document.getElementById('fmCustomPeriod'))return;
  const box=document.createElement('div');box.id='fmCustomPeriod';box.className='fmCustom';
  const hoje=diaSP(),ini=somarDias(hoje,-29);
  
  box.innerHTML=`<label>Data inicial<input id="fmDataIni" type="date" value="${ini}"></label><label>Data final<input id="fmDataFim" type="date" value="${hoje}"></label><button id="fmAplicarPeriodo" type="button">APLICAR PERÍODO</button><span class="fmCustomStatus">Escolha qualquer intervalo de datas.</span>`;
  barra.appendChild(box);
  box.querySelector('#fmAplicarPeriodo').addEventListener('click',()=>{
    const a=box.querySelector('#fmDataIni').value,b=box.querySelector('#fmDataFim').value;
    if(!a||!b)return;
    const de=new Date(inicioSP(a)),ate=new Date(Date.parse(inicioSP(somarDias(b,1)))-1);
    if(b>diaSP()||a>b){box.querySelector('.fmCustomStatus').textContent='Informe um intervalo válido até hoje.';return;}
    periodoPersonalizado={chave:`custom-${a}-${b}`,dias:diasInclusivos(de,ate),label:`${a.split('-').reverse().join('/')} até ${b.split('-').reverse().join('/')}`,desde:de.toISOString(),ate:ate.toISOString()};
    periodoForcado=null;ultimoPeriodo='';box.querySelector('.fmCustomStatus').textContent='Período personalizado aplicado.';agendarAtualizacao(20);
  });
}
async function buscarTodasBipagens(desde,ate=null){
  const cacheKey=`${desde}|${ate||''}`;
  const salvo=cachePeriodos.get(cacheKey);
  if(salvo&&Date.now()-salvo.ts<CACHE_MS)return salvo.data;
  const todas=[];
  for(let from=0;;from+=PAGE_SIZE){
    const to=from+PAGE_SIZE-1;
    const {data,error}=await supabase.from('bipagens').select('id,criado_em,setor_id,usuario_id,produto_id,produtos(codigo_barras,modelo)').gte('criado_em',desde).lte('criado_em',ate||new Date().toISOString()).order('criado_em',{ascending:false}).range(from,to);
    if(error)throw error;
    const lote=data||[];todas.push(...lote);
    if(lote.length<PAGE_SIZE)break;
  }
  cachePeriodos.set(cacheKey,{ts:Date.now(),data:todas});
  return todas;
}

async function ehAdmin(){
  const agora=Date.now();if(adminCache.expira>agora&&adminCache.valor!==null)return adminCache.valor;
  const{data:{session}}=await supabase.auth.getSession();if(!session){adminCache={valor:false,expira:agora+30000};return false;}
  const{data}=await supabase.from('perfis').select('papel').eq('usuario_id',session.user.id).maybeSingle();
  const valor=data?.papel==='admin';adminCache={valor,expira:agora+60000};return valor;
}
function painelAtivo(){const nav=[...document.querySelectorAll('.appNav button.active')][0];return !nav||(nav.textContent||'').toLowerCase().includes('painel');}
function chavePeca(x){return x.produto_id||x.produtos?.codigo_barras||null;}

async function atualizar(){
  if(atualizando||!painelAtivo())return;const barra=document.querySelector('.periodBar');if(!barra)return;
  atualizando=true;const meuToken=++tokenAtualizacao;
  try{
    if(!(await ehAdmin())){document.querySelector('.factoryMonitor')?.remove();return;}
    garantirEstilo();garantirPeriodoPersonalizado(barra);const per=periodoAtual(),desde=per.desde||inicio(per.dias).toISOString(),ate=per.ate||new Date().toISOString();
    const [r,{data:perfis,error:erroPerfis},metasBanco]=await Promise.all([buscarTodasBipagens(desde,ate),supabase.from('perfis').select('usuario_id,nome,setor_id,ativo'),lerMetas(diaSP(ate)).catch(()=>({atuais:[],historico:[]}))]);
    if(erroPerfis)throw erroPerfis;
    if(meuToken!==tokenAtualizacao)return;
    const porProduto=new Map();for(const x of r){const k=chavePeca(x);if(!k)continue;const item=porProduto.get(k)||{codigo:x.produtos?.codigo_barras||'-',modelo:x.produtos?.modelo||'-',etapas:new Set(),max:0};item.etapas.add(Number(x.setor_id));item.max=Math.max(item.max,Number(x.setor_id)||0);porProduto.set(k,item)}
    const pecas=[...porProduto.values()];
    const totais=setores.map(s=>{const unicos=new Set();for(const x of r){if(Number(x.setor_id)!==s.id)continue;const k=chavePeca(x);if(k)unicos.add(k)}return {...s,total:unicos.size,bipagens:r.filter(x=>Number(x.setor_id)===s.id).length};});
    const concluidas=totais.find(s=>s.id===6)?.total||0,iniciadas=totais.find(s=>s.id===1)?.total||0;
    let metasResumo=[];try{metasResumo=resumir(montarRelatorio(diasEntre(diaSP(desde),diaSP(ate)),r,metasBanco.historico,metasBanco.atuais));}catch(e){console.warn('Metas do período:',e);}
    const metaEmb=metasResumo.find(s=>s.id===6),meta=metaEmb?.meta??null,progresso=metaEmb?.pct??null;
    const modelos=new Map();pecas.forEach(p=>modelos.set(p.modelo,(modelos.get(p.modelo)||0)+1));const topModelos=[...modelos.entries()].sort((a,b)=>b[1]-a[1]).slice(0,8),nomes=new Map((perfis||[]).map(p=>[p.usuario_id,p])),pessoas=new Map(),primeiras=new Map();for(const x of r){const setor=Number(x.setor_id),peca=chavePeca(x);if(!peca||!setores.some(s=>s.id===setor))continue;const chave=JSON.stringify([setor,peca]),anterior=primeiras.get(chave);if(!anterior||Date.parse(x.criado_em)<Date.parse(anterior.criado_em)||(Date.parse(x.criado_em)===Date.parse(anterior.criado_em)&&String(x.id)<String(anterior.id)))primeiras.set(chave,x);}for(const x of primeiras.values()){const setor=Number(x.setor_id),id=x.usuario_id??null,chave=JSON.stringify([id,setor]);const p=pessoas.get(chave)||{id,setor,total:0,nome:id===null?'Sem funcionário identificado':nomes.get(id)?.nome||'Usuário'};p.total++;pessoas.set(chave,p);}const ranking=[...pessoas.values()].sort((a,b)=>b.total-a.total||a.nome.localeCompare(b.nome)||a.setor-b.setor),wip=setores.slice(0,5).map(s=>({nome:s.nome,total:pecas.filter(p=>p.max===s.id&&!p.etapas.has(6)).length}));
    let root=document.querySelector('.factoryMonitor');if(!root){root=document.createElement('section');root.className='factoryMonitor';barra.insertAdjacentElement('afterend',root)}
    root.innerHTML=`<div class="fmHead"><div><h2>Monitor de Produção</h2><p>PERÍODO SELECIONADO: <b>${per.label.toUpperCase()}</b> • bipagens sem limite</p></div><button class="fmRefresh" type="button">↻ ATUALIZAR</button></div><div class="fmCards"><div class="fmCard"><small>Peças únicas movimentadas</small><strong>${pecas.length}</strong><p>cada código é contado uma única vez</p></div><div class="fmCard"><small>Peças iniciadas no corte</small><strong>${iniciadas}</strong><p>códigos únicos no setor 1</p></div><div class="fmCard"><small>Peças concluídas</small><strong>${concluidas}</strong><p>códigos únicos no setor 6</p></div><div class="fmCard"><small>Total de bipagens</small><strong>${r.length}</strong><p>passagens no período selecionado</p></div></div><div class="fmPanel"><h3>Meta da embalagem</h3><div class="fmSub">${concluidas} peças concluídas • ${meta===null?"histórico de meta indisponível":meta===0?"sem meta":meta+" peças de meta · "+Math.round(progresso??0)+"%"}</div><div class="fmBar"><i style="width:${Math.min(100,progresso??0)}%;background:${progresso>=100?"#16a34a":"#2563eb"}"></i></div></div><div class="fmGrid"><div class="fmPanel"><h3>Quantidade bipada por setor</h3>${totais.map((s,i)=>{const m=metasResumo.find(x=>x.id===s.id),pct=m?.pct??null;return`<div class="fmSector"><div class="fmNum">${i+1}</div><div><b>${esc(s.nome)}</b><span>${s.total} peças únicas • ${s.bipagens} registros • ${m?.meta==null?"meta indisponível":m.meta===0?"sem meta":"meta: "+m.meta+" · "+Math.round(pct??0)+"%"}</span><div class="fmBar"><i style="width:${Math.min(100,pct??0)}%;background:${pct>=100?"#16a34a":"#2563eb"}"></i></div></div><strong>${s.total}</strong></div>`}).join('')}</div><div class="fmPanel"><h3>Peças paradas/em andamento</h3><div class="fmWip">${wip.map(x=>`<div><b>${x.total}</b><span>${esc(x.nome)}</span></div>`).join('')}</div></div></div><div class="fmGrid"><div class="fmPanel"><h3>Produção por modelo</h3>${topModelos.length?topModelos.map(([nome,total])=>`<div class="fmListRow"><div><b>${esc(nome)}</b><small>modelo</small></div><strong>${total}</strong></div>`).join(''):'<div class="fmSub">Nenhuma peça no período.</div>'}</div><div class="fmPanel"><h3>Produtividade por funcionário</h3><div class="fmSub">6 processos • peças únicas atribuídas à primeira bipagem válida.</div>${totais.map((s,i)=>{const equipe=ranking.filter(p=>p.setor===s.id);return `<div class="fmSector" style="align-items:start"><div class="fmNum">${i+1}</div><div><b>${esc(s.nome)}</b>${equipe.length?equipe.map(p=>`<div style="display:flex;justify-content:space-between;gap:8px;margin-top:6px"><span>${esc(p.nome)}</span><span>${p.total} peças</span></div>`).join(''):'<span>Sem produção no período</span>'}</div><strong>${s.total}</strong></div>`}).join('')}<div class="fmListRow"><b>Total dos seis processos</b><strong>${totais.reduce((a,s)=>a+s.total,0)}</strong></div></div></div><div class="fmUpdated">${r.length.toLocaleString('pt-BR')} registros • ${per.label} • Atualizado às ${new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',second:'2-digit'})}</div>`;
    root.querySelector('.fmRefresh')?.addEventListener('click',()=>{ultimoPeriodo='';agendarAtualizacao(20)});ultimoPeriodo=per.chave;
  }catch(e){console.error('Monitor de produção:',e)}finally{atualizando=false}
}
function agendarAtualizacao(ms=0){clearTimeout(timerDebounce);timerDebounce=setTimeout(async()=>{if(atualizando){tokenAtualizacao++;atualizando=false;}await atualizar();},ms)}

// Atualiza explicitamente ao clicar em Hoje, 7 dias ou 30 dias.
document.addEventListener('click',e=>{
  const bot=e.target?.closest?.('.periodBar button');
  if(!bot||bot.id==='fmAplicarPeriodo')return;
  periodoPersonalizado=null;
  const st=document.querySelector('.fmCustomStatus');if(st)st.textContent='Escolha qualquer intervalo de datas.';
  // No clique, usa diretamente o botão escolhido. Não depende do React
  // terminar de trocar a classe "active" antes de recalcular o painel.
  periodoForcado=periodoPorTexto(bot.textContent);
  ultimoPeriodo='';
  // Troca visual imediatamente e dispara a consulta sem atraso perceptível.
  document.querySelectorAll('.periodBar button').forEach(b=>b.classList.toggle('active',b===bot));
  const titulo=document.querySelector('.factoryMonitor .fmHead p');if(titulo)titulo.innerHTML=`PERÍODO SELECIONADO: <b>${periodoForcado.label.toUpperCase()}</b> • atualizando...`;
  agendarAtualizacao(0);
},true);

function observar(){
  const obs=new MutationObserver(()=>{
    const ativo=[...document.querySelectorAll('.periodBar button.active')][0];
    const per=periodoPorTexto(ativo?.textContent||'Hoje');
    if(!periodoForcado||per.chave===periodoForcado.chave)periodoForcado=per;
    if(periodoAtual().chave!==ultimoPeriodo)agendarAtualizacao(80);
  });
  obs.observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class']});
}
window.addEventListener('metasSetoresAtualizadas',()=>agendarAtualizacao(20));
window.addEventListener('bipagemRapidaConcluida',()=>agendarAtualizacao(500));
window.addEventListener('load',()=>setTimeout(atualizar,1200));
observar();setInterval(()=>{if(!document.hidden)atualizar()},30000);
