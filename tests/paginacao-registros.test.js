import test from 'node:test';
import assert from 'node:assert/strict';
import {buscarTodosPorId,buscarTodasPaginas} from '../src/paginacao-registros.js';
import {montarRelatorio,resumir,percentual} from '../src/metas-relatorio-core.js';

const dia='2026-12-30';
const uuid=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
// Cada setor tem 1.205 peças únicas, mais uma bipagem repetida em cada setor.
// Mesmo horário para todos os registros: exige ordenação por chave única.
const bips=Array.from({length:6*1206},(_,i)=>{
 const setor=Math.floor(i/1206)+1;
 return {id:uuid(i+1),setor_id:setor,produto_id:uuid(i%1206===1205?1:i%1206+1),criado_em:dia+'T15:00:00Z'};
});
function consultaMock(linhas,cap,log=[]){
 return ()=>{
  let cursor=null,limite=null;
  return {
   order(col,opt){assert.equal(col,'id');assert.equal(opt.ascending,true);return this;},
   limit(n){limite=n;return this;},
   gt(col,id){assert.equal(col,'id');cursor=id;return this;},
   then(resolve,reject){
    const rows=linhas.filter(x=>cursor==null||x.id>cursor).slice(0,Math.min(cap,limite));
    log.push(rows.length);
    return Promise.resolve({data:rows,error:null}).then(resolve,reject);
   }
  };
 };
}
for(const cap of [1000,500,137]){
 test('lê seis setores com mais de mil peças mesmo quando servidor limita a '+cap+' linhas por resposta',async()=>{
  const log=[],rows=await buscarTodosPorId(consultaMock(bips,cap,log));
  assert.equal(rows.length,6*1206);
  assert.equal(new Set(rows.map(x=>x.id)).size,rows.length);
  assert.equal(log.at(-1),0);
  const metas=Array.from({length:6},(_,i)=>({setor_id:i+1,meta_diaria:400}));
  const l=montarRelatorio([dia],rows,[],metas,dia);
  for(const s of resumir(l)){assert.equal(s.feito,1205);assert.equal(s.meta,400);assert.equal(s.falta,0);assert.equal(s.pct,301.25);}
  assert.equal(percentual(1205,400),301.25);
 });
}
test('não encerra erro do servidor como se a produção estivesse completa',async()=>{
 const consulta=()=>({order(){return this},limit(){return this},then(resolve,reject){return Promise.resolve({error:new Error('conexão interrompida')}).then(resolve,reject)}});
 await assert.rejects(buscarTodosPorId(consulta),/conexão interrompida/);
});
test('histórico de metas com páginas menores que o tamanho solicitado',async()=>{
 const dados=Array.from({length:2201},(_,i)=>({i}));
 const query=()=>({range(inicio,fim){return Promise.resolve({data:dados.slice(inicio,Math.min(fim+1,inicio+137))})}});
 assert.deepEqual(await buscarTodasPaginas(query),dados);
});
test('consulta sem bipagens',async()=>assert.deepEqual(await buscarTodosPorId(consultaMock([],1000)),[]));
