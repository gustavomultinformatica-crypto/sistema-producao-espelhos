# Relatório diário por setor

A interface usa a tabela já existente `metas_setores` e consulta as bipagens sem alterar a rotina da fábrica.

Para ativar o histórico das metas, execute `20261230_historico_metas_setores.sql` no SQL Editor do mesmo projeto Supabase, após a migração de metas de 25/08. O script é transacional e preserva as metas atuais. A partir da data de ativação, registra a meta vigente de cada setor e as alterações posteriores. Alterações feitas no mesmo dia substituem a meta daquele dia; dias anteriores não são alterados. Não há reconstrução fictícia das metas anteriores à ativação.

Enquanto a migração não estiver instalada, a tela permite consultar produção histórica e salvar metas atuais, indicando explicitamente a ausência de histórico. A TV continua usando as metas atuais. A exportação CSV usa ponto e vírgula e UTF-8 com BOM para abrir no Excel. As consultas podem abranger até 90 dias de cada vez e usam o fuso de São Paulo. A média considera todos os dias do intervalo.

Testes da agregação: `node --test tests/metas-relatorio.test.js`.
