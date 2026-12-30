import test from 'node:test';
import assert from 'node:assert/strict';
import {diaSP,diasEntre,montarRelatorio,resumir,csvRelatorio,percentual} from '../src/metas-relatorio-core.js';
test('data de São Paulo vira somente às 03:00 UTC',()=>{
  assert.equal(diaSP('2026-12-30T02:59:59Z'),'2026-12-29');assert.equal(diaSP('2026-12-30T03:00:00Z'),'2026-12-30');
});
test('contagem única por setor e dia, histórico e metas do dia',()=>{
  const dias=diasEntre('2026-12-28','2026-12-30');
  const b=(p,s,t)=>({produto_id:p,setor_id:s,criado_em:t});
  const bips=[b('a',1,'2026-12-29T03:00:00Z'),b('a',1,'2026-12-29T04:00:00Z'),b('a',2,'2026-12-29T05:00:00Z'),b('b',1,'2026-12-30T03:00:00Z')];
  const hist=[{setor_id:1,vigencia:'2026-12-29',meta_diaria:4},{setor_id:2,vigencia:'2026-12-29',meta_diaria:0}];
  const atuais=[{setor_id:1,meta_diaria:8},{setor_id:2,meta_diaria:0}];
  const r=montarRelatorio(dias,bips,hist,atuais,'2026-12-30');
  assert.deepEqual(r.map(x=>[x.setores[0].feito,x.setores[0].meta]),[[0,null],[1,4],[1,8]]);
  assert.equal(r[1].setores[1].feito,1);assert.equal(r[1].setores[1].meta,0);
  assert.equal(resumir(r)[0].meta,null);
  assert.equal(resumir(r.slice(1))[0].meta,12);assert.equal(resumir(r.slice(1))[0].falta,10);
  assert.equal(percentual(1,0),null);
  assert.match(csvRelatorio(r,'1'),/30\/12\/2026;Corte e destaque;8;1;7;12,5/);
});
test('dias sem bipagem, excedente não elimina saldo de outro dia',()=>{
  const dias=['2026-12-28','2026-12-29'];
  const hist=[{setor_id:1,vigencia:'2026-12-28',meta_diaria:1}];
  const bips=['a','b','c'].map(produto_id=>({produto_id,setor_id:1,criado_em:'2026-12-28T10:00:00Z'}));
  const r=montarRelatorio(dias,bips,hist,[],'2026-12-30');
  assert.equal(resumir(r)[0].falta,1);assert.equal(resumir(r)[0].pct,150);
});
