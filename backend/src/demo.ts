/* PI II - Banco de demonstração descartável em memória. Alterações assistidas por ChatGPT. */
import { DatabaseSync } from 'node:sqlite';
import type { Connection } from 'oracledb';

let banco: DatabaseSync | undefined;
function iniciar() {
    const db = new DatabaseSync(':memory:');
    db.exec(`
        PRAGMA foreign_keys = ON;
        CREATE TABLE USUARIOS (ID INTEGER PRIMARY KEY, NOME TEXT, EMAIL TEXT UNIQUE, SENHA TEXT, PERFIL TEXT);
        CREATE TABLE PROJETOS (ID INTEGER PRIMARY KEY, NOME TEXT, DESCRICAO TEXT);
        CREATE TABLE USUARIO_PROJETO (USUARIO_ID INTEGER REFERENCES USUARIOS(ID), PROJETO_ID INTEGER REFERENCES PROJETOS(ID), PRIMARY KEY(USUARIO_ID, PROJETO_ID));
        CREATE TABLE DEMANDAS (ID INTEGER PRIMARY KEY, TITULO TEXT NOT NULL, DESCRICAO TEXT NOT NULL, TIPO TEXT NOT NULL, PRIORIDADE TEXT NOT NULL, STATUS TEXT NOT NULL DEFAULT 'Aberta', PROJETO_ID INTEGER NOT NULL REFERENCES PROJETOS(ID), RESPONSAVEL_ID INTEGER REFERENCES USUARIOS(ID), PRAZO_FINALIZACAO TEXT, DATA_CRIACAO TEXT DEFAULT CURRENT_TIMESTAMP, DATA_ATUALIZACAO TEXT DEFAULT CURRENT_TIMESTAMP);
        CREATE TABLE COMENTARIOS (ID INTEGER PRIMARY KEY, DEMANDA_ID INTEGER REFERENCES DEMANDAS(ID), USUARIO_ID INTEGER REFERENCES USUARIOS(ID), TEXTO TEXT, DATA_CRIACAO TEXT DEFAULT CURRENT_TIMESTAMP);
        CREATE TABLE HISTORICO_DEMANDAS (ID INTEGER PRIMARY KEY, DEMANDA_ID INTEGER REFERENCES DEMANDAS(ID), USUARIO_ID INTEGER REFERENCES USUARIOS(ID), CAMPO TEXT, VALOR_ANTERIOR TEXT, VALOR_NOVO TEXT, DATA_ALTERACAO TEXT DEFAULT CURRENT_TIMESTAMP);
        INSERT INTO USUARIOS VALUES (1,'Administrador Demo','admin@demo.com','Demo@123','Administrador'), (2,'Líder Demo','lider@demo.com','Demo@123','Lider'), (3,'Membro Demo','membro@demo.com','Demo@123','Membro');
        INSERT INTO PROJETOS VALUES (1,'Projeto Demonstração','Dados fictícios'), (2,'Projeto Restrito','Visível apenas ao administrador');
        INSERT INTO USUARIO_PROJETO VALUES (2,1),(3,1);
    `);
    const hoje = dataLocal();
    const data = (dias: number) => { const d = new Date(hoje + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + dias); return d.toISOString().slice(0,10); };
    const inserir = db.prepare('INSERT INTO DEMANDAS (TITULO,DESCRICAO,TIPO,PRIORIDADE,STATUS,PROJETO_ID,RESPONSAVEL_ID,PRAZO_FINALIZACAO) VALUES (?,?,?,?,?,?,?,?)');
    inserir.run('Corrigir integração','Demanda fictícia para testar prazo','Defeito','Crítica','Aberta',1,3,data(2));
    inserir.run('Revisar documentação','Demanda fictícia em revisão','Documentação','Média','Em revisão',1,3,data(7));
    inserir.run('Planejar melhoria','Prazo fora da janela','Melhoria','Baixa','Em andamento',1,3,data(10));
    inserir.run('Teste concluído','Não deve aparecer nos próximos prazos','Tarefa','Alta','Concluída',1,3,data(1));
    inserir.run('Demanda cancelada','Não deve aparecer nos próximos prazos','Tarefa','Baixa','Cancelada',1,null,data(3));
    inserir.run('Demanda restrita','Apenas administrador','Tarefa','Alta','Aberta',2,null,null);
    return db;
}
function dataLocal() {
    const partes = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
    const p = (tipo: string) => partes.find(x=>x.type===tipo)?.value;
    return `${p('year')}-${p('month')}-${p('day')}`;
}
// Traduz somente as expressões Oracle utilizadas pelas rotas deste projeto.
// O modo oficial continua executando SQL diretamente no Oracle.
export function conectarDemo(): Connection {
    const db = banco ??= iniciar();
    let transacao = false;
    const conexao = {
        async execute(sql: string, binds: Record<string, any> = {}, opcoes: any = {}) {
            let comando = sql.trim();
            const hoje = dataLocal();
            comando = comando.replace(/TRUNC\(CAST\(SYSTIMESTAMP AT TIME ZONE 'America\/Sao_Paulo' AS DATE\)\)\s*\+\s*8/g, `date('${hoje}', '+8 days')`)
                .replace(/TRUNC\(CAST\(SYSTIMESTAMP AT TIME ZONE 'America\/Sao_Paulo' AS DATE\)\)/g, `'${hoje}'`)
                .replace(/TO_CHAR\(([^,]+),\s*'YYYY-MM-DD'\)/g, '$1')
                .replace(/TO_DATE\((:\w+),\s*'YYYY-MM-DD'\)/g, '$1')
                .replace(/\bSYSTIMESTAMP\b/g, 'CURRENT_TIMESTAMP')
                .replace(/FETCH FIRST 1 ROWS ONLY/g, 'LIMIT 1')
                .replace(/ FOR UPDATE\s*$/i, '');
            const retorno = /RETURNING ID INTO :id\s*$/i.test(comando);
            if (retorno) comando = comando.replace(/RETURNING ID INTO :id\s*$/i, '');
            const valores = Object.fromEntries(Object.entries(binds).filter(([k]) => !retorno || k !== 'id').map(([k,v]) => [k, v && typeof v === 'object' && 'val' in v ? v.val : v]));
            const stmt = db.prepare(comando);
            const temParametros = Object.keys(valores).length > 0;
            if (/^SELECT\b/i.test(comando)) return { rows: temParametros ? stmt.all(valores) : stmt.all() };
            if (!opcoes.autoCommit && !transacao) { db.exec('BEGIN'); transacao = true; }
            const resultado = temParametros ? stmt.run(valores) : stmt.run();
            return { rowsAffected: Number(resultado.changes), ...(retorno ? { outBinds: { id: [Number(resultado.lastInsertRowid)] } } : {}) };
        },
        async commit() { if (transacao) { db.exec('COMMIT'); transacao = false; } },
        async rollback() { if (transacao) { db.exec('ROLLBACK'); transacao = false; } },
        async close() { if (transacao) { db.exec('ROLLBACK'); transacao = false; } }
    };
    return conexao as unknown as Connection;
}
