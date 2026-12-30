export const SETORES = [
  {id:1,nome:'Corte e destaque'}, {id:2,nome:'Cola e EVA'},
  {id:3,nome:'Colagem do couro'}, {id:4,nome:'Limpeza'},
  {id:5,nome:'Finalização e alça'}, {id:6,nome:'Embalagem'}
];
const formatoDia = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'});
export const diaSP = (data=new Date()) => formatoDia.format(new Date(data));
export const somarDias = (dia,n) => new Date(Date.parse(dia+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
export const inicioSP = dia => new Date(dia+'T00:00:00-03:00').toISOString();
export function diasEntre(de,ate){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(de)||!/^\d{4}-\d{2}-\d{2}$/.test(ate)||de>ate) throw new Error('Selecione um intervalo de datas válido.');
  const dias=[];
  for(let d=de;d<=ate;d=somarDias(d,1)){dias.push(d);if(dias.length>366)throw new Error('Selecione até 366 dias por consulta.');}
  return dias;
}
export function montarRelatorio(dias,bipagens,historico,atuais,hoje=diaSP()){
  const porDia=new Map(dias.map(d=>[d,SETORES.map(()=>new Set())]));
  for(const b of bipagens){
    const p=b.produto_id||b.produtos?.codigo_barras, s=Number(b.setor_id);
    if(!p||s<1||s>6||!Number.isInteger(s)||!b.criado_em)continue;
    porDia.get(diaSP(b.criado_em))?.[s-1].add(p);
  }
  const series=SETORES.map(s=>historico.filter(x=>Number(x.setor_id)===s.id).sort((a,b)=>a.vigencia.localeCompare(b.vigencia)));
  const atuaisMap=new Map(atuais.map(x=>[Number(x.setor_id),Number(x.meta_diaria)]));
  return dias.map(dia=>({dia,setores:SETORES.map((s,i)=>{
    const item=series[i].findLast(x=>x.vigencia<=dia);
    const meta=dia===hoje?(atuaisMap.get(s.id)??(item?Number(item.meta_diaria):null)):(item?Number(item.meta_diaria):null);
    const feito=porDia.get(dia)[i].size;
    return {...s,feito,meta};
  })}));
}
export function resumir(linhas){
  return SETORES.map((s,i)=>{
    const itens=linhas.map(l=>l.setores[i]);
    const feito=itens.reduce((n,x)=>n+x.feito,0);
    const meta=itens.length&&itens.every(x=>x.meta!==null)?itens.reduce((n,x)=>n+x.meta,0):null;
    // O saldo é calculado dia a dia: produzir a mais em outro dia não apaga uma falta anterior.
    const falta=meta===null?null:itens.reduce((n,x)=>n+Math.max(0,x.meta-x.feito),0);
    return {...s,feito,meta,falta,media:itens.length?feito/itens.length:0,pct:meta>0?100*itens.filter(x=>x.meta>0).reduce((n,x)=>n+x.feito,0)/meta:null};
  });
}
export const percentual=(feito,meta)=>meta>0?feito/meta*100:null;
export function csvRelatorio(linhas,sector='todos'){
  const sep=';';
  const cab=['Data','Setor','Meta (peças)','Produzidas','Faltam','% da meta','Situação'];
  const dados=linhas.flatMap(l=>l.setores.filter(s=>sector==='todos'||String(s.id)===String(sector)).map(s=>[
    l.dia.split('-').reverse().join('/'),s.nome,s.meta??'',s.feito,s.meta===null?'':Math.max(0,s.meta-s.feito),
    s.meta>0?(s.feito/s.meta*100).toFixed(1).replace('.',','):'',s.meta===null?'Sem histórico de meta':s.meta===0?'Sem meta':s.feito>=s.meta?'Atingida':'Abaixo da meta'
  ]));
  return '\uFEFF'+[cab,...dados].map(r=>r.join(sep)).join('\r\n');
}
