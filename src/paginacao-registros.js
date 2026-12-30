// O tamanho de página do PostgREST não é um limite de produção.
// Paginação por ID único: não depende do tamanho máximo configurado no servidor,
// nem perde linhas com timestamps iguais. Nunca encerra por página curta.
export async function buscarTodosPorId(criarConsulta,{tamanho=1000,recentesPrimeiro=false,continuar=()=>true}={}){
  if(!Number.isInteger(tamanho)||tamanho<1)throw new Error('Tamanho de página inválido.');
  const todos=[];let cursor=null;
  while(continuar()){
    let consulta=criarConsulta().order('id',{ascending:true}).limit(tamanho);
    if(cursor!==null)consulta=consulta.gt('id',cursor);
    const {data,error}=await consulta;
    if(error)throw error;
    if(!continuar())return todos;
    const lote=data||[];
    if(!lote.length)break;
    for(const linha of lote){
      if(linha.id==null||(cursor!==null&&String(linha.id)<=String(cursor))){
        throw new Error('Não foi possível percorrer todos os registros: ID fora de ordem.');
      }
      todos.push(linha);cursor=linha.id;
    }
  }
  if(recentesPrimeiro)todos.sort((a,b)=>Date.parse(b.criado_em)-Date.parse(a.criado_em)||String(b.id).localeCompare(String(a.id)));
  return todos;
}

// Para a tabela de metas históricas, cuja chave é composta por vigência e setor.
// O próximo offset é o número real de linhas retornadas, não o tamanho solicitado.
export async function buscarTodasPaginas(criarConsulta,tamanho=1000){
  const todos=[];
  for(let offset=0;;){
    const {data,error}=await criarConsulta().range(offset,offset+tamanho-1);
    if(error)throw error;
    const lote=data||[];
    if(!lote.length)return todos;
    todos.push(...lote);offset+=lote.length;
  }
}
