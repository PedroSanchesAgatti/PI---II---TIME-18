
/*
    Projeto Integrador II - Engenharia de Software - 2026
    Arquivo: demandas.routes.ts
    Autoria primeira versão: Larissa
    Rotas:
    GET    /demandas
    POST   /demandas
    GET    /demandas/:id
    PUT    /demandas/:id
    DELETE /demandas/:id
    GET    /demandas/:id/comentarios
    POST   /demandas/:id/comentarios
    GET    /demandas/:id/historico
*/

import { Router } from "express";
import oracledb from "oracledb";
import { conectarBanco } from "../database";
import { escopoProjeto } from "../acesso";
import { validarFeriado } from "../feriados";

const router = Router();

// ============================================================
// TIPOS E FUNÇÕES AUXILIARES
// ============================================================

// Lista os tipos de demanda que podem ser cadastrados.
const tiposPermitidos = [
    "Tarefa",
    "Defeito",
    "Melhoria",
    "Documentação"
];

// Lista as prioridades aceitas pelo sistema.
const prioridadesPermitidas = [
    "Crítica",
    "Alta",
    "Média",
    "Baixa"
];

// Lista os status que uma demanda pode possuir.
const statusPermitidos = [
    "Aberta",
    "Em andamento",
    "Em revisão",
    "Concluída",
    "Cancelada"
];

// Verifica se o ID recebido é um número inteiro positivo.
function idValido(id: number): boolean {
    return Number.isSafeInteger(id) && id > 0;
}

// Verifica se a data está no formato AAAA-MM-DD
// e se representa uma data existente no calendário.
function prazoValido(prazo: string): boolean {

    // Verifica se o formato da data está correto
    // e se o ano informado é maior que zero.
    if (!/^\d{4}-\d{2}-\d{2}$/.test(prazo) || Number(prazo.slice(0, 4)) < 1) {
        return false;
    }

    // Transforma o texto recebido em um objeto de data.
    const data = new Date(`${prazo}T00:00:00Z`);

    // Verifica se a data é válida e se continua igual após a conversão.
    return (
        !Number.isNaN(data.getTime()) && // Verifica se a data foi reconhecida corretamente.
        data.toISOString().slice(0, 10) === prazo // Compara a data convertida com a data informada.
    );
}

// Recebe um valor e transforma em texto.
// Se o valor for null ou undefined, retorna null.
function valorTexto(valor: unknown): string | null {

    // Verifica se o valor não foi informado.
    if (valor === null || valor === undefined) {
        return null;
    }

    // Verifica se o valor recebido é uma data.
    if (valor instanceof Date) {
        // Converte a data para texto no formato ISO.
        return valor.toISOString();
    }

    // Converte qualquer outro valor para texto.
    return String(valor);
}

// Registra as alterações realizadas em uma demanda na tabela HISTORICO_DEMANDAS.
async function registrarHistorico(
    conexao: oracledb.Connection,
    demandaId: number,
    usuarioId: number | null,
    campo: string,
    valorAnterior: unknown,
    valorNovo: unknown
): Promise<void> {

    await conexao.execute(
        `
            INSERT INTO HISTORICO_DEMANDAS (
                DEMANDA_ID,
                USUARIO_ID,
                CAMPO,
                VALOR_ANTERIOR,
                VALOR_NOVO
            )
            VALUES (
                :demandaId,
                :usuarioId,
                :campo,
                :valorAnterior,
                :valorNovo
            )
        `,
        {
            demandaId,
            usuarioId,
            campo,

            // Converte os valores para texto antes de armazená-los no histórico.
            valorAnterior: valorTexto(valorAnterior),
            valorNovo: valorTexto(valorNovo)
        }
    );
}

// Busca uma demanda específica no banco de dados pelo seu ID.
async function buscarDemanda(
    conexao: oracledb.Connection,
    id: number
): Promise<any | null> {

    // Executa uma consulta SQL para recuperar os dados da demanda.
    const resultado = await conexao.execute(
        `
            SELECT
                D.ID AS "id",
                D.TITULO AS "titulo",
                D.DESCRICAO AS "descricao",
                D.TIPO AS "tipo",
                D.PRIORIDADE AS "prioridade",
                D.STATUS AS "status",
                D.PROJETO_ID AS "projetoId",
                D.RESPONSAVEL_ID AS "responsavelId",
                TO_CHAR(D.PRAZO_FINALIZACAO, 'YYYY-MM-DD') AS "prazo",
                D.DATA_CRIACAO AS "dataCriacao",
                D.DATA_ATUALIZACAO AS "dataAtualizacao",
                P.NOME AS "projetoNome",
                U.NOME AS "responsavelNome"
            FROM DEMANDAS D
            INNER JOIN PROJETOS P
                ON P.ID = D.PROJETO_ID
            LEFT JOIN USUARIOS U
                ON U.ID = D.RESPONSAVEL_ID
            WHERE D.ID = :id
        `,
        { id }, // Envia o ID para substituir o parâmetro :id na consulta.
        { outFormat: oracledb.OUT_FORMAT_OBJECT } // Retorna os resultados como objetos.
    );

    // Armazena as linhas retornadas pela consulta.
    const linhas = resultado.rows as any[];

    // Retorna a primeira demanda encontrada.
    // Se nenhuma demanda for encontrada, retorna null.
    return linhas?.[0] || null;
}

// Bloqueia a linha da demanda durante as alterações e a gravação do histórico.
async function bloquearDemanda(conexao: oracledb.Connection, id: number): Promise<void> {

    // FOR UPDATE bloqueia o registro durante a transação.
    // Isso evita que outra operação altere simultaneamente a mesma demanda.
    await conexao.execute('SELECT ID FROM DEMANDAS WHERE ID = :id FOR UPDATE', { id });
}

// Verifica se a mudança de status de uma demanda é permitida.
function transicaoStatusValida(
    statusAtual: string,
    novoStatus: string
): boolean {

    // Define quais mudanças são permitidas para cada status.
    const transicoes: Record<string, string[]> = {
        "Aberta": ["Em andamento", "Cancelada"],
        "Em andamento": ["Em revisão", "Cancelada"],
        "Em revisão": [
            "Em andamento",
            "Concluída",
            "Cancelada"
        ],
        "Concluída": [],
        "Cancelada": []
    };

    // Verifica se o novo status está na lista de mudanças permitidas.
    // includes() procura o novo status dentro da lista.
    // ?? false retorna false caso não exista uma lista para o status atual.
    return transicoes[statusAtual]?.includes(novoStatus) ?? false;
}

// ============================================================
// LISTAR DEMANDAS COM FILTROS E ORDENAÇÃO
// AUTORIA: Júlia Guarnieri
// ROTA: GET /demandas
// ============================================================

router.get("/demandas", async (req, res) => {

    // Declara a variável que armazenará a conexão com o Oracle.
    // O símbolo | undefined permite que ela comece sem uma conexão.
    let conexao: oracledb.Connection | undefined;

    try {
        // Abre uma conexão com o banco de dados.
        conexao = await conectarBanco();

        // Recebe os filtros e as opções de ordenação enviados pela URL.
        // req.query acessa os parâmetros da URL.
        // Caso não sejam informadas opções de ordenação, utiliza os valores padrão.
        const {
            status,
            prioridade,
            tipo,
            busca,
            ordenarPor = "dataCriacao",
            ordem = "desc"
        } = req.query;

        // Cria uma lista com as condições que serão utilizadas na consulta SQL.
        // escopoProjeto limita a busca aos projetos que o usuário pode acessar.
        const filtros: string[] = [escopoProjeto(res, "D.PROJETO_ID")];

        // Cria um objeto para armazenar os valores dos parâmetros da consulta SQL.
        // Esses valores serão enviados separadamente da instrução SQL.
        const binds: Record<string, any> = {};

        if (status) {
            // Adiciona a condição de status na consulta SQL.
            filtros.push("D.STATUS = :status");

            // Guarda o valor recebido para substituir o parâmetro :status.
            binds.status = String(status);
        }

        if (prioridade) {
            // Adiciona a condição de prioridade na consulta SQL.
            filtros.push("D.PRIORIDADE = :prioridade");

            // Guarda o valor recebido para substituir o parâmetro :prioridade.
            binds.prioridade = String(prioridade);
        }

        if (tipo) {
            // Adiciona a condição de tipo na consulta SQL.
            filtros.push("D.TIPO = :tipo");

            // Guarda o valor recebido para substituir o parâmetro :tipo.
            binds.tipo = String(tipo);
        }

        if (busca) {
            // Procura o texto informado no título ou na descrição da demanda.
            // LOWER transforma o conteúdo em letras minúsculas para facilitar a comparação.
            // LIKE permite procurar partes de um texto.
            filtros.push(`
                (
                    LOWER(D.TITULO) LIKE :busca
                    OR LOWER(D.DESCRICAO) LIKE :busca
                )
            `);

            // trim() remove espaços do início e do final.
            // toLowerCase() transforma o texto em letras minúsculas.
            // Os % permitem encontrar o texto mesmo que existam outras palavras antes ou depois.
            binds.busca = `%${String(busca).trim().toLowerCase()}%`;
        }

        // Define quais campos podem ser utilizados para ordenar as demandas.
        const camposOrdenacao: Record<string, string> = {
            prioridade: "CASE D.PRIORIDADE WHEN 'Crítica' THEN 4 WHEN 'Alta' THEN 3 WHEN 'Média' THEN 2 WHEN 'Baixa' THEN 1 ELSE 0 END",
            dataCriacao: "D.DATA_CRIACAO",
            prazo: "D.PRAZO_FINALIZACAO",
            status: "D.STATUS"
        };

        // Verifica se o campo escolhido existe na lista de campos permitidos.
        // Object.hasOwn verifica se a propriedade existe no objeto.
        // Se não existir, utiliza a data de criação como padrão.
        const campoOrdenacao =
            (Object.hasOwn(camposOrdenacao, String(ordenarPor)) ? camposOrdenacao[String(ordenarPor)] : undefined) ||
            "D.DATA_CRIACAO";

        // Define a direção da ordenação.
        // ASC organiza em ordem crescente.
        // DESC organiza em ordem decrescente.
        // Se não for informado ASC, utiliza DESC.
        const direcao =
            String(ordem).toLowerCase() === "asc"
                ? "ASC"
                : "DESC";

        // Junta todas as condições dos filtros utilizando AND.
        // Assim, quando mais de um filtro é informado, todos precisam ser atendidos.
        const where =
            filtros.length > 0
                ? `WHERE ${filtros.join(" AND ")}`
                : "";

        // Executa a consulta SQL para buscar as demandas no banco.
        const resultado = await conexao.execute(
            `
                SELECT
                    D.ID AS "id",
                    D.TITULO AS "titulo",
                    D.DESCRICAO AS "descricao",
                    D.TIPO AS "tipo",
                    D.PRIORIDADE AS "prioridade",
                    D.STATUS AS "status",
                    D.PROJETO_ID AS "projetoId",
                    D.RESPONSAVEL_ID AS "responsavelId",
                    TO_CHAR(D.PRAZO_FINALIZACAO, 'YYYY-MM-DD') AS "prazo",
                    D.DATA_CRIACAO AS "dataCriacao",
                    D.DATA_ATUALIZACAO AS "dataAtualizacao",
                    P.NOME AS "projetoNome",
                    U.NOME AS "responsavelNome"
                FROM DEMANDAS D
                INNER JOIN PROJETOS P
                    ON P.ID = D.PROJETO_ID
                LEFT JOIN USUARIOS U
                    ON U.ID = D.RESPONSAVEL_ID
                ${where}
                ORDER BY ${campoOrdenacao} ${direcao} NULLS LAST, D.ID DESC
            `,
            binds, // Envia os valores dos filtros para substituir os parâmetros da consulta.
            { outFormat: oracledb.OUT_FORMAT_OBJECT } // Retorna os resultados como objetos.
        );

        // Armazena as linhas retornadas pela consulta.
        const linhas = resultado.rows as any[];

        // Percorre cada demanda encontrada e organiza seus dados.
        // map() cria um novo array com os objetos no formato desejado.
        const demandas = (linhas || []).map(d => ({
            id: d.id,
            titulo: d.titulo,
            descricao: d.descricao,
            tipo: d.tipo,
            prioridade: d.prioridade,
            status: d.status,
            projetoId: d.projetoId,
            responsavelId: d.responsavelId,
            prazo: d.prazo,
            dataCriacao: d.dataCriacao,
            dataAtualizacao: d.dataAtualizacao,

            // Organiza os dados do projeto em um objeto.
            // Se não houver nome de projeto, retorna null.
            projeto: d.projetoNome
                ? {
                    id: d.projetoId,
                    nome: d.projetoNome
                }
                : null,

            // Organiza os dados do responsável em um objeto.
            // Se não houver responsável, retorna null.
            responsavel: d.responsavelNome
                ? {
                    id: d.responsavelId,
                    nome: d.responsavelNome
                }
                : null
        }));

        // Retorna HTTP 200 (sucesso), a quantidade de demandas
        // encontradas e a lista com os dados das demandas.
        return res.status(200).json({
            total: demandas.length,
            demandas
        });

    } catch (erro) {
        // Exibe no terminal o erro ocorrido durante a consulta.
        console.error("Erro ao listar demandas:", erro);

        // Retorna HTTP 500, indicando um erro interno no servidor.
        return res.status(500).json({
            mensagem: "Erro ao buscar demandas."
        });

    } finally {
        // Fecha a conexão com o banco, independentemente do resultado da operação.
        if (conexao) {
            await conexao.close();
        }
    }
});

// ============================================================
// CADASTRAR DEMANDA
// AUTORIA: Júlia Guarnieri
// ROTA: POST /demandas
// ============================================================

router.post("/demandas", async (req, res) => {

    // Declara a variável que armazenará a conexão com o Oracle.
    let conexao: oracledb.Connection | undefined;

    try {
        // Recebe os dados enviados pelo frontend no corpo da requisição.
        // req.body contém as informações necessárias para cadastrar a demanda.
        const {
            titulo,
            descricao,
            tipo,
            prioridade,
            projetoId,
            responsavelId,
            prazo,
            usuarioId
        } = req.body;

        // Verifica se todos os campos obrigatórios foram preenchidos.
        // Caso algum esteja faltando, interrompe o cadastro e retorna HTTP 400.
        if (
            !titulo ||
            !descricao ||
            !tipo ||
            !prioridade ||
            !projetoId
        ) {
            return res.status(400).json({
                mensagem:
                    "Título, descrição, tipo, prioridade, projeto são obrigatórios."
            });
        }

        // Verifica se título e descrição são textos
        // e se não estão vazios ou preenchidos apenas com espaços.
        if (
            typeof titulo !== "string" || typeof descricao !== "string" ||
            !titulo.trim() || !descricao.trim()
        ) {
            return res.status(400).json({
                mensagem:
                    "Título e descrição não podem ficar vazios."
            });
        }

        // Verifica o tamanho máximo permitido para os campos.
        // Buffer.byteLength conta a quantidade de bytes do texto.
        // O título pode ter até 150 bytes e a descrição até 2000 bytes.
        // UTF-8 pode utilizar mais de um byte para representar alguns caracteres.
        // Impede o cadastro de textos maiores do que o limite permitido no banco.
        if (Buffer.byteLength(titulo.trim(), "utf8") > 150 || Buffer.byteLength(descricao.trim(), "utf8") > 2000) {
            return res.status(400).json({ mensagem: "Título limitado a 150 bytes e descrição a 2000 bytes (acentos podem ocupar mais de um byte)." });
        }

        // Verifica se o tipo informado está na lista de tipos permitidos.
        // includes() verifica se o valor existe dentro do array.
        if (!tiposPermitidos.includes(tipo)) {
            return res.status(400).json({
                mensagem: "Tipo de demanda inválido."
            });
        }

        // Verifica se a prioridade informada está na lista permitida.
        if (!prioridadesPermitidas.includes(prioridade)) {
            return res.status(400).json({
                mensagem: "Prioridade inválida."
            });
        }

        // Se um prazo foi informado, verifica se ele é uma data válida.
        // String(prazo) transforma o valor em texto antes da validação.
        if (prazo != null && prazo !== "" && !prazoValido(String(prazo))) {
            return res.status(400).json({
                mensagem: "Prazo inválido. Utilize o formato AAAA-MM-DD."
            });
        }

        // Converte o ID do projeto recebido para número.
        const projetoIdNumero = Number(projetoId);

        // Verifica se o ID do projeto é um número inteiro positivo.
        if (!idValido(projetoIdNumero)) {
            return res.status(400).json({
                mensagem: "Projeto informado inválido."
            });
        }

        // Verifica se o responsável foi informado.
        // Se estiver vazio ou não existir, define como null.
        // Caso tenha um valor, transforma esse valor em número.
        const responsavelIdNumero =
            responsavelId === null ||
            responsavelId === undefined ||
            responsavelId === ""
                ? null
                : Number(responsavelId);

        // Se houver um responsável, verifica se seu ID é válido.
        if (
            responsavelIdNumero !== null &&
            !idValido(responsavelIdNumero)
        ) {
            return res.status(400).json({
                mensagem: "Responsável informado inválido."
            });
        }

        // Identifica o usuário que está realizando o cadastro.
        // res.locals.usuario guarda os dados do usuário autenticado.
        // O ID é obtido da sessão/autenticação, não do valor enviado pelo frontend.
        const usuarioIdNumero = Number(res.locals.usuario.id);

        // Verifica se o ID do usuário autenticado é válido.
        if (!idValido(usuarioIdNumero)) {
            return res.status(400).json({
                mensagem: "Usuário responsável pelo cadastro inválido."
            });
        }

        // Abre uma conexão com o banco de dados Oracle.
        conexao = await conectarBanco();

        // Verifica se o usuário que está cadastrando a demanda existe no banco.
        const usuarioCadastro = await conexao.execute(
            `SELECT ID FROM USUARIOS WHERE ID = :id`,
            { id: usuarioIdNumero }
        );

        // Se nenhuma linha for encontrada, o usuário não existe.
        if (!usuarioCadastro.rows || usuarioCadastro.rows.length === 0) {
            return res.status(400).json({
                mensagem: "Usuário que está cadastrando a demanda não existe."
            });
        }

        // Verifica se o projeto informado existe no banco.
        const projeto = await conexao.execute(
            `SELECT ID FROM PROJETOS WHERE ID = :id`,
            { id: projetoIdNumero }
        );

        // Se nenhuma linha for encontrada, o projeto não existe.
        if (!projeto.rows || projeto.rows.length === 0) {
            return res.status(400).json({
                mensagem: "Projeto informado não existe."
            });
        }

        // Se um responsável foi informado, verifica se ele existe
        // e se possui vínculo com o projeto ou é Administrador.
        if (responsavelIdNumero !== null) {
            const usuario = await conexao.execute(
                `SELECT ID FROM USUARIOS WHERE ID = :id AND (PERFIL = 'Administrador' OR ID IN (SELECT USUARIO_ID FROM USUARIO_PROJETO WHERE PROJETO_ID = :projetoId))`,
                { id: responsavelIdNumero, projetoId: projetoIdNumero }
            );

            // Se nenhuma linha for encontrada, o responsável não existe
            // ou não possui autorização/vínculo com o projeto.
            if (!usuario.rows || usuario.rows.length === 0) {
                return res.status(400).json({
                    mensagem: "Responsável inexistente ou não vinculado ao projeto."
                });
            }
        }

        // Se foi informado um prazo, verifica se ele cai em um feriado.
        // AUTORIA DA VALIDAÇÃO DE FERIADOS: PEDRO AGATTI GODOY
        if (prazo) {
            try {
                // Chama a função que consulta se a data informada é feriado.
                const erroFeriado = await validarFeriado(String(prazo));

                // Se a função encontrar um feriado, interrompe o cadastro.
                if (erroFeriado) return res.status(400).json({ mensagem: erroFeriado });

            } catch (erro) {

                // Se ocorrer um problema ao consultar os feriados,
                // retorna HTTP 503, indicando serviço indisponível.
                return res.status(503).json({ mensagem: (erro as Error).message });
            }
        }

        // Insere a nova demanda na tabela DEMANDAS.
        // O status inicial é definido automaticamente como "Aberta".
        // TO_DATE converte o prazo recebido em texto para uma data do Oracle.
        // RETURNING ID INTO recupera o ID gerado pelo banco.
        const resultado = await conexao.execute(
            `
                INSERT INTO DEMANDAS (
                    TITULO,
                    DESCRICAO,
                    TIPO,
                    PRIORIDADE,
                    STATUS,
                    PROJETO_ID,
                    RESPONSAVEL_ID,
                    PRAZO_FINALIZACAO
                )
                VALUES (
                    :titulo,
                    :descricao,
                    :tipo,
                    :prioridade,
                    'Aberta',
                    :projetoId,
                    :responsavelId,
                    TO_DATE(:prazo, 'YYYY-MM-DD')
                )
                RETURNING ID INTO :id
            `,
            {
                // Remove espaços desnecessários do início e do final dos textos.
                titulo: String(titulo).trim(),
                descricao: String(descricao).trim(),
                tipo,
                prioridade,

                // Envia o ID do projeto para o Oracle.
                projetoId: projetoIdNumero,

                // Envia o ID do responsável como número.
                // Se não houver responsável, envia null.
                responsavelId: {
                    val: responsavelIdNumero,
                    type: oracledb.NUMBER
                },

                // Se houver prazo, envia a data como texto.
                // Se não houver prazo, envia null.
                prazo: prazo ? String(prazo) : null,

                // Configura um parâmetro de saída.
                // BIND_OUT indica que o Oracle devolverá o ID gerado.
                id: {
                    dir: oracledb.BIND_OUT,
                    type: oracledb.NUMBER
                }
            },
            // Desativa a confirmação automática para controlar a transação manualmente.
            { autoCommit: false }
        );

        // Recupera o ID da demanda que acabou de ser cadastrada no Oracle.
        const id = (resultado.outBinds as any).id[0];

        // Registra no histórico que a demanda foi criada com status "Aberta".
        // O valor anterior é null porque a demanda ainda não possuía status.
        await registrarHistorico(
            conexao,
            id,
            usuarioIdNumero,
            "status",
            null,
            "Aberta"
        );

        // Confirma as operações realizadas na transação.
        // A demanda e seu registro no histórico são salvos definitivamente.
        await conexao.commit();

        // Consulta novamente a demanda para recuperar seus dados completos,
        // incluindo o nome do projeto e o nome do responsável.
        const novaDemanda = await buscarDemanda(conexao, id);

        // Retorna HTTP 201 (criado) e os dados da nova demanda.
        return res.status(201).json({
            mensagem: "Demanda cadastrada com sucesso.",
            demanda: novaDemanda
        });

    } catch (erro) {
        // Se ocorrer algum erro, desfaz as operações ainda não confirmadas.
        // rollback() evita que a demanda seja salva parcialmente.
        if (conexao) {
            await conexao.rollback();
        }

        // Exibe no terminal os detalhes do erro ocorrido.
        console.error("Erro ao cadastrar demanda:", erro);

        // Retorna HTTP 500, indicando um erro interno no servidor.
        return res.status(500).json({
            mensagem: "Erro ao cadastrar demanda."
        });

    } finally {
        // Fecha a conexão com o banco de dados,
        // independentemente de o cadastro ter sido concluído ou apresentar erro.
        if (conexao) {
            await conexao.close();
        }
    }
});


// ============================================================
// CONSULTAR UMA DEMANDA
// AUTORIA: Júlia Guarnieri
// ROTA: GET /demandas/:id
// ============================================================

router.get("/demandas/:id", async (req, res) => {

    // Declara a variável que armazenará a conexão com o Oracle.
    let conexao: oracledb.Connection | undefined;

    try {
        // Pega o ID da demanda enviado pela URL e converte para número.
        const id = Number(req.params.id);

        // Verifica se o ID é um número inteiro positivo.
        if (!idValido(id)) {
            return res.status(400).json({
                mensagem: "ID da demanda inválido."
            });
        }

        // Abre uma conexão com o banco de dados.
        conexao = await conectarBanco();

        // Busca os dados da demanda utilizando a função auxiliar buscarDemanda().
        const demanda = await buscarDemanda(conexao, id);

        // Verifica se a demanda foi encontrada.
        if (!demanda) {
            return res.status(404).json({
                mensagem: "Demanda não encontrada."
            });
        }

        // Retorna HTTP 200 (sucesso) e os dados da demanda encontrada.
        return res.status(200).json(demanda);

    } catch (erro) {
        // Exibe no terminal o erro ocorrido durante a consulta.
        console.error("Erro ao buscar demanda:", erro);

        // Retorna HTTP 500, indicando um erro interno no servidor.
        return res.status(500).json({
            mensagem: "Erro ao buscar demanda."
        });

    } finally {
        // Fecha a conexão com o banco, independentemente do resultado da operação.
        if (conexao) {
            await conexao.close();
        }
    }
});

// ============================================================
// LISTAR COMENTÁRIOS DE UMA DEMANDA
// AUTORIA: Júlia Guarnieri
// ROTA: GET /demandas/:id/comentarios
// ============================================================

router.get("/demandas/:id/comentarios", async (req, res) => {

    // Declara a variável que receberá a conexão com o banco.
    let conexao: oracledb.Connection | undefined;

    try {
        // Pega o ID da demanda enviado pela URL e converte para número.
        const demandaId = Number(req.params.id);

        // Verifica se o ID recebido é um número inteiro positivo.
        if (!idValido(demandaId)) {
            return res.status(400).json({
                mensagem: "ID da demanda inválido."
            });
        }

        // Abre uma conexão com o banco de dados.
        conexao = await conectarBanco();

        // Verifica se a demanda informada existe no banco.
        const demanda = await conexao.execute(
            `SELECT ID FROM DEMANDAS WHERE ID = :id`,
            { id: demandaId } // Substitui o parâmetro :id pelo ID recebido.
        );

        // Se nenhuma linha for encontrada, a demanda não existe.
        if (!demanda.rows || demanda.rows.length === 0) {
            return res.status(404).json({
                mensagem: "Demanda não encontrada."
            });
        }

        // Executa uma consulta SQL para buscar os comentários da demanda.
        const resultado = await conexao.execute(
            `
                SELECT
                    C.ID AS "id",
                    C.DEMANDA_ID AS "demandaId",
                    C.USUARIO_ID AS "usuarioId",
                    C.TEXTO AS "texto",
                    C.DATA_CRIACAO AS "dataHora",
                    U.NOME AS "usuarioNome"
                FROM COMENTARIOS C
                INNER JOIN USUARIOS U
                    ON U.ID = C.USUARIO_ID
                WHERE C.DEMANDA_ID = :demandaId
                ORDER BY C.DATA_CRIACAO ASC
            `,
            { demandaId }, // Envia o ID da demanda para filtrar os comentários.
            { outFormat: oracledb.OUT_FORMAT_OBJECT } // Retorna os resultados como objetos.
        );

        // Percorre os comentários encontrados e organiza os dados.
        // map() cria um novo array com os objetos no formato desejado.
        // Se não houver comentários, utiliza um array vazio.
        const comentarios = (resultado.rows as any[] || []).map(c => ({
            id: c.id,
            demandaId: c.demandaId,
            usuarioId: c.usuarioId,
            texto: c.texto,
            dataHora: c.dataHora,

            // Agrupa o ID e o nome do usuário em um objeto.
            usuario: {
                id: c.usuarioId,
                nome: c.usuarioNome
            }
        }));

        // Retorna HTTP 200, a quantidade de comentários
        // e a lista de comentários encontrados.
        return res.status(200).json({
            total: comentarios.length,
            comentarios
        });

    } catch (erro) {
        // Exibe no terminal o erro ocorrido durante a consulta.
        console.error("Erro ao buscar comentários:", erro);

        // Retorna HTTP 500, indicando um erro interno no servidor.
        return res.status(500).json({
            mensagem: "Erro ao buscar comentários."
        });

    } finally {
        // Fecha a conexão com o banco de dados.
        if (conexao) {
            await conexao.close();
        }
    }
});

// ============================================================
// CADASTRAR COMENTÁRIO
// AUTORIA: Júlia Guarnieri
// ROTA: POST /demandas/:id/comentarios
// ============================================================

router.post("/demandas/:id/comentarios", async (req, res) => {

    // Declara a variável que armazenará a conexão com o Oracle.
    let conexao: oracledb.Connection | undefined;

    try {
        // Pega o ID da demanda enviado pela URL.
        const demandaId = Number(req.params.id);

        // Recebe os dados enviados pelo frontend no corpo da requisição.
        const { usuarioId, texto } = req.body;

        // Verifica se o ID da demanda é um número inteiro positivo.
        if (!idValido(demandaId)) {
            return res.status(400).json({
                mensagem: "ID da demanda inválido."
            });
        }

        // Verifica se foi informado um usuário e se o ID do usuário autenticado é válido.
        if (!usuarioId || !idValido(Number(res.locals.usuario.id))) {
            return res.status(400).json({
                mensagem: "Usuário inválido."
            });
        }

        // Verifica se o comentário é um texto, não está vazio
        // e não ultrapassa o limite de 2000 bytes.
        // trim() remove espaços do início e do final.
        // Buffer.byteLength() calcula o tamanho do texto em bytes.
        if (typeof texto !== "string" || !texto.trim() || Buffer.byteLength(texto.trim(), "utf8") > 2000) {
            return res.status(400).json({
                mensagem: "O comentário deve conter texto e ter até 2000 bytes."
            });
        }

        // Abre uma conexão com o banco de dados.
        conexao = await conectarBanco();

        // Verifica se a demanda informada existe no banco.
        const demanda = await conexao.execute(
            `SELECT ID FROM DEMANDAS WHERE ID = :id`,
            { id: demandaId }
        );

        // Se nenhuma linha for encontrada, a demanda não existe.
        if (!demanda.rows || demanda.rows.length === 0) {
            return res.status(404).json({
                mensagem: "Demanda não encontrada."
            });
        }

        // Verifica se o usuário que está fazendo o comentário existe.
        const usuario = await conexao.execute(
        `SELECT ID FROM USUARIOS WHERE ID = :id`,
         // Informa o ID do usuário autenticado para a consulta.
        { id: Number(res.locals.usuario.id) }
);
        // Se nenhuma linha for encontrada, o usuário não existe.
        if (!usuario.rows || usuario.rows.length === 0) {
            return res.status(400).json({
                mensagem: "Usuário informado não existe."
            });
        }

        // Insere o novo comentário na tabela COMENTARIOS.
        // RETURNING ID INTO recupera o ID gerado pelo Oracle.
        const resultado = await conexao.execute(
            `
                INSERT INTO COMENTARIOS (
                    DEMANDA_ID,
                    USUARIO_ID,
                    TEXTO
                )
                VALUES (
                    :demandaId,
                    :usuarioId,
                    :texto
                )
                RETURNING ID INTO :id
            `,
            {
                // Informa a demanda à qual o comentário pertence.
                demandaId,

                // Utiliza o ID do usuário autenticado no sistema.
                usuarioId: Number(res.locals.usuario.id),

                // Remove espaços desnecessários do início e do final do comentário.
                texto: String(texto).trim(),

                // Configura o parâmetro de saída que receberá o ID gerado pelo Oracle.
                id: {
                    dir: oracledb.BIND_OUT,
                    type: oracledb.NUMBER
                }
            },
            // Desativa a confirmação automática para controlar a transação manualmente.
            { autoCommit: false }
        );

        // Recupera o ID gerado pelo Oracle após a inserção.
        // // O valor retornado fica em outBinds, dentro de um array,
        // // por isso usamos [0] para acessar o primeiro elemento.
        const id = (resultado.outBinds as any).id[0];

        // Atualiza a data de atualização da demanda.
        // SYSTIMESTAMP utiliza a data e o horário atuais do banco Oracle.
        await conexao.execute(
            "UPDATE DEMANDAS SET DATA_ATUALIZACAO = SYSTIMESTAMP WHERE ID = :id",
            { id: demandaId },
            { autoCommit: false }
        );

        // Busca os dados do comentário recém-cadastrado.
        // A consulta também recupera o nome do usuário que escreveu o comentário.
        const comentario = await conexao.execute(
            `
                SELECT
                    C.ID AS "id",
                    C.DEMANDA_ID AS "demandaId",
                    C.USUARIO_ID AS "usuarioId",
                    C.TEXTO AS "texto",
                    C.DATA_CRIACAO AS "dataHora",
                    U.NOME AS "usuarioNome"
                FROM COMENTARIOS C
                INNER JOIN USUARIOS U
                    ON U.ID = C.USUARIO_ID
                WHERE C.ID = :id
            `,
            { id }, // Busca o comentário pelo ID gerado no cadastro.
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );

        // Guarda as linhas retornadas pela consulta.
        const linhas = comentario.rows as any[];

        // Pega o primeiro resultado da consulta.
        const c = linhas?.[0];

        // Confirma o cadastro do comentário e a atualização da demanda.
        await conexao.commit();

        // Retorna HTTP 201 (criado) e os dados do comentário cadastrado.
        return res.status(201).json({
            id: c.id,
            demandaId: c.demandaId,
            usuarioId: c.usuarioId,
            texto: c.texto,
            dataHora: c.dataHora,
            usuario: {
                id: c.usuarioId,
                nome: c.usuarioNome
            }
        });

    } catch (erro) {
        // Se ocorrer algum erro, desfaz as operações ainda não confirmadas.
        if (conexao) {
            await conexao.rollback();
        }

        // Exibe no terminal o erro ocorrido durante o cadastro.
        console.error("Erro ao cadastrar comentário:", erro);

        // Retorna HTTP 500, indicando um erro interno no servidor.
        return res.status(500).json({
            mensagem: "Erro ao cadastrar comentário."
        });

    } finally {
        // Fecha a conexão com o banco de dados.
        if (conexao) {
            await conexao.close();
        }
    }
});

// ============================================================
// CONSULTAR HISTÓRICO DE UMA DEMANDA
// AUTORIA: Júlia Guarnieri
// ROTA: GET /demandas/:id/historico
// ============================================================

router.get("/demandas/:id/historico", async (req, res) => {

    // Declara a variável que armazenará a conexão com o Oracle.
    let conexao: oracledb.Connection | undefined;

    try {
        // Pega o ID da demanda enviado pela URL e converte para número.
        const demandaId = Number(req.params.id);

        // Verifica se o ID é um número inteiro positivo.
        if (!idValido(demandaId)) {
            return res.status(400).json({
                mensagem: "ID da demanda inválido."
            });
        }

        // Abre uma conexão com o banco de dados.
        conexao = await conectarBanco();

        // Verifica se a demanda informada existe no banco.
        const demanda = await conexao.execute(
            `SELECT ID FROM DEMANDAS WHERE ID = :id`,
            { id: demandaId }
        );

        // Se nenhuma linha for encontrada, a demanda não existe.
        if (!demanda.rows || demanda.rows.length === 0) {
            return res.status(404).json({
                mensagem: "Demanda não encontrada."
            });
        }

        // Busca o histórico de alterações da demanda.
        // O LEFT JOIN permite trazer o nome do usuário quando existe
        // um usuário relacionado ao registro do histórico.
        // Se não houver usuário relacionado, os dados do histórico continuam aparecendo.
        const resultado = await conexao.execute(
            `
                SELECT
                    H.ID AS "id",
                    H.DEMANDA_ID AS "demandaId",
                    H.USUARIO_ID AS "usuarioId",
                    H.CAMPO AS "campo",
                    H.VALOR_ANTERIOR AS "valorAnterior",
                    H.VALOR_NOVO AS "valorNovo",
                    H.DATA_ALTERACAO AS "dataAlteracao",
                    U.NOME AS "usuarioNome"
                FROM HISTORICO_DEMANDAS H
                LEFT JOIN USUARIOS U
                    ON U.ID = H.USUARIO_ID
                WHERE H.DEMANDA_ID = :demandaId
                ORDER BY H.DATA_ALTERACAO DESC
            `,
            { demandaId }, // Filtra o histórico pelo ID da demanda.
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );

        // Percorre os registros encontrados e organiza os dados
        // em um formato mais fácil de enviar para o frontend.
        const historico = (resultado.rows as any[] || []).map(h => ({
            id: h.id,
            demandaId: h.demandaId,
            usuarioId: h.usuarioId,
            campo: h.campo,
            valorAnterior: h.valorAnterior,
            valorNovo: h.valorNovo,
            dataAlteracao: h.dataAlteracao,

            // Se houver nome de usuário, organiza seus dados em um objeto.
            // Caso contrário, retorna null.
            usuario: h.usuarioNome
                ? {
                    id: h.usuarioId,
                    nome: h.usuarioNome
                }
                : null
        }));

        // Retorna HTTP 200, a quantidade de registros
        // e a lista com o histórico da demanda.
        return res.status(200).json({
            total: historico.length,
            historico
        });

    } catch (erro) {
        // Exibe no terminal o erro ocorrido durante a consulta.
        console.error("Erro ao buscar histórico:", erro);

        // Retorna HTTP 500, indicando um erro interno no servidor.
        return res.status(500).json({
            mensagem: "Erro ao buscar histórico."
        });

    } finally {
        // Fecha a conexão com o banco de dados.
        if (conexao) {
            await conexao.close();
        }
    }
});

// ============================================================
// ATUALIZAR DEMANDA
// AUTORIA: Júlia Guarnieri
// ROTA: PUT /demandas/:id
// ============================================================

router.put("/demandas/:id", async (req, res) => {

    // Declara a variável que armazenará a conexão com o Oracle.
    let conexao: oracledb.Connection | undefined;

    try {
        // Pega o ID da demanda enviado pela URL e converte para número.
        const id = Number(req.params.id);

        // Verifica se o ID é um número inteiro positivo.
        if (!idValido(id)) {
            return res.status(400).json({
                mensagem: "ID da demanda inválido."
            });
        }

        // Pega os dados enviados pelo frontend no corpo da requisição.
        const {
            titulo,
            descricao,
            tipo,
            prioridade,
            status,
            projetoId,
            responsavelId,
            prazo,
            usuarioId
        } = req.body;

        // Verifica se todos os campos obrigatórios foram preenchidos.
        if (
            !titulo ||
            !descricao ||
            !tipo ||
            !prioridade ||
            !status ||
            !projetoId
        ) {
            return res.status(400).json({
                mensagem:
                    "Título, descrição, tipo, prioridade, status, projeto são obrigatórios."
            });
        }

        // Verifica se título e descrição são textos
        // e se não estão vazios ou preenchidos apenas com espaços.
        if (
            typeof titulo !== "string" || typeof descricao !== "string" ||
            !titulo.trim() || !descricao.trim()
        ) {
            return res.status(400).json({
                mensagem: "Título e descrição não podem ficar vazios."
            });
        }

        // Verifica o tamanho do título e da descrição em bytes.
        // O título pode ter até 150 bytes e a descrição até 2000 bytes.
        if (Buffer.byteLength(titulo.trim(), "utf8") > 150 || Buffer.byteLength(descricao.trim(), "utf8") > 2000) {
            return res.status(400).json({ mensagem: "Título limitado a 150 bytes e descrição a 2000 bytes (acentos podem ocupar mais de um byte)." });
        }

        // Verifica se o tipo informado está na lista de tipos permitidos.
        if (!tiposPermitidos.includes(tipo)) {
            return res.status(400).json({
                mensagem: "Tipo de demanda inválido."
            });
        }

        // Verifica se a prioridade informada está na lista permitida.
        if (!prioridadesPermitidas.includes(prioridade)) {
            return res.status(400).json({
                mensagem: "Prioridade inválida."
            });
        }

        // Verifica se o status informado está na lista de status permitidos.
        if (!statusPermitidos.includes(status)) {
            return res.status(400).json({
                mensagem: "Status da demanda inválido."
            });
        }

        // Se o prazo foi informado, verifica se está no formato correto
        // e se representa uma data existente.
        if (prazo != null && prazo !== "" && !prazoValido(String(prazo))) {
            return res.status(400).json({
                mensagem: "Prazo inválido. Utilize o formato AAAA-MM-DD."
            });
        }

        // Converte o ID do projeto recebido para número.
        const projetoIdNumero = Number(projetoId);

        // Verifica se o ID do projeto é um número inteiro positivo.
        if (!idValido(projetoIdNumero)) {
            return res.status(400).json({
                mensagem: "Projeto informado inválido."
            });
        }

        // Verifica se o responsável foi informado.
        // Se estiver vazio ou nulo, define o valor como null.
        // Caso contrário, transforma o valor em número.
        const responsavelIdNumero =
            responsavelId === null ||
            responsavelId === undefined ||
            responsavelId === ""
                ? null
                : Number(responsavelId);

        // Se houver um responsável, verifica se seu ID é válido.
        if (
            responsavelIdNumero !== null &&
            !idValido(responsavelIdNumero)
        ) {
            return res.status(400).json({
                mensagem: "Responsável informado inválido."
            });
        }

        // Pega o ID do usuário autenticado que está realizando a alteração.
        const usuarioIdNumero =
            Number(res.locals.usuario.id);

        // Abre uma conexão com o banco de dados.
        conexao = await conectarBanco();

        // Bloqueia temporariamente a demanda para evitar alterações simultâneas.
        await bloquearDemanda(conexao, id);

        // Busca os dados atuais da demanda antes de realizar a atualização.
        // Esses dados serão utilizados para comparar os valores antigos e novos.
        const demandaAtual = await buscarDemanda(conexao, id);

        // Verifica se a demanda foi encontrada.
        if (!demandaAtual) {
            return res.status(404).json({
                mensagem: "Demanda não encontrada."
            });
        }

        // Verifica se o usuário é administrador ou está vinculado
        // ao projeto da demanda.
        if (!res.locals.admin && !res.locals.projetos.includes(Number(demandaAtual.projetoId))) {
            return res.status(403).json({ mensagem: "Demanda de projeto não vinculado." });
        }

        // Se o status estiver sendo alterado, verifica se a transição
        // entre o status atual e o novo status é permitida.
        if (
            demandaAtual.status !== status &&
            !transicaoStatusValida(demandaAtual.status, status)
        ) {
            return res.status(400).json({
                mensagem:
                    `Não é permitido alterar o status de "${demandaAtual.status}" para "${status}".`
            });
        }

        // Verifica se o projeto informado existe no banco.
        const projeto = await conexao.execute(
            `SELECT ID FROM PROJETOS WHERE ID = :id`,
            { id: projetoIdNumero }
        );

        // Se nenhuma linha for encontrada, o projeto não existe.
        if (!projeto.rows || projeto.rows.length === 0) {
            return res.status(400).json({
                mensagem: "Projeto informado não existe."
            });
        }

// Verifica se foi informado um responsável (diferente de null)
// E se o responsável atual, salvo no banco, é diferente do novo responsável informado
// OU se o projeto atual da demanda é diferente do novo projeto informado.
        if (responsavelIdNumero !== null && (Number(demandaAtual.responsavelId) !== responsavelIdNumero || Number(demandaAtual.projetoId) !== projetoIdNumero)) {
            const usuario = await conexao.execute(
                `SELECT ID FROM USUARIOS WHERE ID = :id AND (PERFIL = 'Administrador' OR ID IN (SELECT USUARIO_ID FROM USUARIO_PROJETO WHERE PROJETO_ID = :projetoId))`,
                { id: responsavelIdNumero, projetoId: projetoIdNumero }
            );
            // Se nenhuma linha for encontrada, o responsável não existe
            // ou não possui vínculo com o projeto informado.
            if (!usuario.rows || usuario.rows.length === 0) {
                return res.status(400).json({
                    mensagem: "Responsável inexistente ou não vinculado ao projeto."
                });
            }
        }

        // Verifica se o ID do usuário autenticado é válido.
        if (usuarioIdNumero !== null && !idValido(usuarioIdNumero)) {
            return res.status(400).json({
                mensagem: "Usuário responsável pela alteração inválido."
            });
        }

        // Se o prazo foi informado e é diferente do prazo atual,
        // verifica se a nova data não corresponde a um feriado.
        if (prazo && String(prazo) !== demandaAtual.prazo) {
            try {
                // Consulta o serviço de feriados para verificar a nova data.
                const erroFeriado = await validarFeriado(String(prazo));

                // Se a função encontrar um feriado, retorna a mensagem de erro.
                if (erroFeriado) return res.status(400).json({ mensagem: erroFeriado });

            } catch (erro) {
                // Se não for possível consultar o serviço de feriados,
                // retorna HTTP 503, indicando serviço indisponível.
                return res.status(503).json({ mensagem: (erro as Error).message });
            }
        }

        // Atualiza os dados da demanda na tabela DEMANDAS.
        // SYSTIMESTAMP registra a data e o horário da atualização.
        await conexao.execute(
            `
                UPDATE DEMANDAS
                SET
                    TITULO = :titulo,
                    DESCRICAO = :descricao,
                    TIPO = :tipo,
                    PRIORIDADE = :prioridade,
                    STATUS = :status,
                    PROJETO_ID = :projetoId,
                    RESPONSAVEL_ID = :responsavelId,
                    PRAZO_FINALIZACAO = TO_DATE(:prazo, 'YYYY-MM-DD'),
                    DATA_ATUALIZACAO = SYSTIMESTAMP
                WHERE ID = :id
            `,
            {
                // Valores que serão utilizados nos campos da atualização.
                titulo: String(titulo).trim(),
                descricao: String(descricao).trim(),
                tipo,
                prioridade,
                status,
                projetoId: projetoIdNumero,
                responsavelId: { val: responsavelIdNumero, type: oracledb.NUMBER },

                // Se houver prazo, envia a data como texto.
                // Se não houver prazo, envia null.
                prazo: prazo ? String(prazo) : null,
                id
            },
            // Desativa a confirmação automática.
            // O commit será feito depois que o histórico também for registrado.
            { autoCommit: false }
        );

        // Cria uma lista com os campos da demanda,
        // seus valores anteriores e os novos valores recebidos.
        const camposAlterados = [
            ["titulo", demandaAtual.titulo, String(titulo).trim()],
            ["descricao", demandaAtual.descricao, String(descricao).trim()],
            ["tipo", demandaAtual.tipo, tipo],
            ["prioridade", demandaAtual.prioridade, prioridade],
            ["status", demandaAtual.status, status],
            ["projetoId", demandaAtual.projetoId, projetoIdNumero],
            ["responsavelId", demandaAtual.responsavelId, responsavelIdNumero],
            ["prazo", demandaAtual.prazo, prazo ? String(prazo) : null]
        ];

        // Percorre a lista para verificar quais campos foram modificados.
        for (const [campo, anterior, novo] of camposAlterados) {

            // Compara o valor antigo com o novo.
            // String() transforma os valores em texto para facilitar a comparação.
            // ?? "" substitui valores null ou undefined por texto vazio.
            if (String(anterior ?? "") !== String(novo ?? "")) {

                // Registra no histórico somente os campos que realmente mudaram.
                await registrarHistorico(
                    conexao,
                    id,
                    usuarioIdNumero,
                    String(campo),
                    anterior,
                    novo
                );
            }
        }

        // Confirma a atualização da demanda e os registros do histórico.
        await conexao.commit();

        // Busca novamente a demanda para obter os dados atualizados.
        const demandaAtualizada = await buscarDemanda(conexao, id);

        // Retorna HTTP 200 (sucesso) e os dados atualizados.
        return res.status(200).json({
            mensagem: "Demanda atualizada com sucesso.",
            demanda: demandaAtualizada
        });

    } catch (erro) {
        // Se ocorrer algum erro, desfaz as operações ainda não confirmadas.
        if (conexao) {
            await conexao.rollback();
        }

        // Exibe no terminal o erro ocorrido durante a atualização.
        console.error("Erro ao atualizar demanda:", erro);

        // Retorna HTTP 500, indicando um erro interno no servidor.
        return res.status(500).json({
            mensagem: "Erro ao atualizar demanda."
        });

    } finally {
        // Fecha a conexão com o banco de dados.
        if (conexao) {
            await conexao.close();
        }
    }
});

// ============================================================
// CANCELAR DEMANDA
// Não realiza exclusão física no banco.
// AUTORIA: Júlia Guarnieri
// ROTA: DELETE /demandas/:id
// ============================================================

router.delete("/demandas/:id", async (req, res) => {

    // Declara a variável que armazenará a conexão com o Oracle.
    let conexao: oracledb.Connection | undefined;

    try {
        // Pega o ID da demanda enviado pela URL e converte para número.
        const id = Number(req.params.id);

        // Verifica se o ID é um número inteiro positivo.
        if (!idValido(id)) {
            return res.status(400).json({
                mensagem: "ID da demanda inválido."
            });
        }

        // Abre uma conexão com o banco de dados.
        conexao = await conectarBanco();

        // Bloqueia temporariamente a demanda para evitar alterações simultâneas.
        await bloquearDemanda(conexao, id);

        // Busca os dados atuais da demanda antes de realizar o cancelamento.
        const demanda = await buscarDemanda(conexao, id);

        // Verifica se a demanda foi encontrada.
        if (!demanda) {
            return res.status(404).json({
                mensagem: "Demanda não encontrada."
            });
        }

        // Verifica se o usuário é administrador ou está vinculado
        // ao projeto da demanda.
        if (!res.locals.admin && !res.locals.projetos.includes(Number(demanda.projetoId))) {
            return res.status(403).json({ mensagem: "Demanda de projeto não vinculado." });
        }

        // Verifica se a mudança do status atual para "Cancelada" é permitida.
        if (!transicaoStatusValida(demanda.status, "Cancelada")) {
            return res.status(400).json({
                mensagem: "Esta demanda não pode ser cancelada."
            });
        }

        // Atualiza o status da demanda para "Cancelada".
        // Não exclui o registro do banco de dados.
        await conexao.execute(
            `
                UPDATE DEMANDAS
                SET
                    STATUS = 'Cancelada',
                    DATA_ATUALIZACAO = SYSTIMESTAMP
                WHERE ID = :id
            `,
            { id },
            // Desativa a confirmação automática.
            // A confirmação será feita depois do registro no histórico.
            { autoCommit: false }
        );

        // Registra a alteração no histórico da demanda.
        // Salva quem realizou a mudança, o campo alterado,
        // o valor anterior e o novo valor.
        await registrarHistorico(
            conexao,
            id,
            res.locals.usuario.id,
            "status",
            demanda.status,
            "Cancelada"
        );

        // Confirma o cancelamento e o registro no histórico.
        await conexao.commit();

        // Retorna HTTP 200, informando que o cancelamento foi realizado.
        return res.status(200).json({
            mensagem: "Demanda cancelada com sucesso."
        });

    } catch (erro) {
        // Se ocorrer algum erro, desfaz as operações ainda não confirmadas.
        if (conexao) {
            await conexao.rollback();
        }

        // Exibe no terminal o erro ocorrido durante o cancelamento.
        console.error("Erro ao cancelar demanda:", erro);

        // Retorna HTTP 500, indicando um erro interno no servidor.
        return res.status(500).json({
            mensagem: "Erro ao cancelar demanda."
        });

    } finally {
        // Fecha a conexão com o banco de dados.
        if (conexao) {
            await conexao.close();
        }
    }
});

// ============================================================
// ALTERAR STATUS DA DEMANDA
// AUTORIA: Júlia Guarnieri
// ROTA: PATCH /demandas/:id/status
// ============================================================

router.patch("/demandas/:id/status", async (req, res) => {
    // Variável que armazenará a conexão com o banco de dados.
    let conexao: oracledb.Connection | undefined;

    try {
        // Recupera o ID da demanda enviado pela URL e transforma em número.
        const demandaId = Number(req.params.id);

        // Recupera o novo status enviado pelo frontend.
        const { status, usuarioId } = req.body;

        // Verifica se o ID da demanda é um número inteiro positivo.
        if (!idValido(demandaId)) {
            return res.status(400).json({
                mensagem: "ID da demanda inválido."
            });
        }

        // Pega o ID do usuário autenticado e transforma em número.
        // res.locals.usuario contém os dados do usuário que fez login.
        const usuarioIdNumero = Number(res.locals.usuario.id);

        // Verifica se o ID do usuário é válido.
        if (!idValido(usuarioIdNumero)) {
            return res.status(400).json({
                mensagem: "Usuário inválido. Faça login novamente."
            });
        }

        // Verifica se o status informado existe na lista de status permitidos.
        // includes() procura o valor recebido dentro do array.
        if (!statusPermitidos.includes(status)) {
            return res.status(400).json({
                mensagem: "Status informado inválido."
            });
        }

        // Abre a conexão com o banco de dados Oracle.
        conexao = await conectarBanco();

        // Busca o usuário no banco para consultar seu perfil.
        const resultadoUsuario = await conexao.execute(
            `
                SELECT
                    ID AS "id",
                    PERFIL AS "perfil"
                FROM USUARIOS
                WHERE ID = :usuarioId
            `,
            { usuarioId: usuarioIdNumero },
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );

        // Armazena os usuários encontrados em uma lista de objetos.
        const usuarios = resultadoUsuario.rows as any[];

        // Recupera o primeiro usuário encontrado.
        // O ?. evita erro caso a lista esteja vazia ou não exista.
        const usuarioBanco = usuarios?.[0];

        // Se não encontrar o usuário, retorna erro 404.
        if (!usuarioBanco) {
            return res.status(404).json({
                mensagem: "Usuário não encontrado."
            });
        }

        // Bloqueia temporariamente a linha da demanda no banco.
        // Isso evita que outra operação altere a mesma demanda
        // enquanto esta atualização está acontecendo.
        await bloquearDemanda(conexao, demandaId);

        // Busca os dados atuais da demanda no banco.
        const demanda = await buscarDemanda(conexao, demandaId);

        // Verifica se a demanda existe.
        if (!demanda) {
            return res.status(404).json({
                mensagem: "Demanda não encontrada."
            });
        }

        // Verifica se o usuário é administrador ou está vinculado
        // ao projeto ao qual a demanda pertence.
        if (!res.locals.admin && !res.locals.projetos.includes(Number(demanda.projetoId))) {
            return res.status(403).json({ mensagem: "Demanda de projeto não vinculado." });
        }

        // Verifica se a demanda já possui o status informado.
        // Não permite realizar uma alteração que não produziria mudanças.
        if (demanda.status === status) {
            return res.status(400).json({
                mensagem: "A demanda já está com esse status."
            });
        }

        // Verifica se a mudança entre o status atual e o novo status
        // está de acordo com as transições permitidas no sistema.
        if (!transicaoStatusValida(demanda.status, status)) {
            return res.status(400).json({
                mensagem:
                    `Não é permitido alterar de "${demanda.status}" para "${status}".`
            });
        }

        // Normaliza o perfil do usuário para facilitar as comparações.
        const perfil = String(usuarioBanco.perfil || "")
            .normalize("NFD") // Separa as letras dos acentos.
            .replace(/[\u0300-\u036f]/g, "") // Remove os acentos.
            .trim() // Remove espaços no início e no final do texto.
            .toLowerCase(); // Transforma todas as letras em minúsculas.

        // Verifica as permissões de acordo com o perfil do usuário.

        // Administrador pode alterar o status de qualquer demanda.
        if (perfil === "administrador") {
            // Não precisa de uma verificação adicional para esse perfil.
        }

        // Líder pode alterar demandas dos projetos aos quais está vinculado.
        else if (
            perfil === "lider" ||
            perfil === "lider de projeto"
        ) {

            // Consulta se o líder possui vínculo com o projeto da demanda.
            const vinculo = await conexao.execute(
                `
                    SELECT 1
                    FROM USUARIO_PROJETO
                    WHERE USUARIO_ID = :usuarioId
                      AND PROJETO_ID = :projetoId
                `,
                {
                    usuarioId: usuarioIdNumero,
                    projetoId: Number(demanda.projetoId)
                }
            );

            // Se não encontrar o vínculo, significa que o líder
            // não tem autorização para alterar essa demanda.
            if (!vinculo.rows || vinculo.rows.length === 0) {
                return res.status(403).json({
                    mensagem:
                        "Você não está vinculado ao projeto desta demanda."
                });
            }
        }

        // Membro só pode alterar o status de demandas atribuídas a ele.
        else if (perfil === "membro" || perfil === "membro da equipe") {

            // Compara o responsável da demanda com o ID do usuário logado.
            if (Number(demanda.responsavelId) !== usuarioIdNumero) {
                return res.status(403).json({
                    mensagem:
                        "Você só pode alterar o status de demandas atribuídas a você."
                });
            }

            // Define as mudanças de status permitidas para membros.
            // Diferentemente dos outros perfis, o membro possui
            // um fluxo mais limitado de alterações.
            const transicoesMembro: Record<string, string[]> = {
                "Aberta": ["Em andamento"],
                "Em andamento": ["Em revisão"],
                "Em revisão": [],
                "Concluída": [],
                "Cancelada": []
            };

            // Verifica se o novo status está permitido para o membro.
            // includes() procura o novo status dentro da lista correspondente.
            if (
                !transicoesMembro[demanda.status]?.includes(status)
            ) {
                return res.status(403).json({
                    mensagem:
                        "Seu perfil não tem permissão para realizar essa alteração de status."
                });
            }
        }

        // Se o usuário não corresponder a nenhum perfil permitido,
        // bloqueia a operação e retorna erro de autorização.
        else {
            return res.status(403).json({
                mensagem: "Perfil de usuário sem permissão."
            });
        }

        // Atualiza o status da demanda no banco de dados.
        // Também atualiza a data e o horário da última modificação.
        // A demanda continua armazenada no banco, sem exclusão física.
        await conexao.execute(
            `
                UPDATE DEMANDAS
                SET
                    STATUS = :status,
                    DATA_ATUALIZACAO = SYSTIMESTAMP
                WHERE ID = :demandaId
            `,
            {
                // Novo status que será salvo no banco.
                status,

                // ID da demanda que será atualizada.
                demandaId
            },
            { autoCommit: false } // A confirmação será feita depois do registro no histórico.
        );

        // Registra a alteração na tabela HISTORICO_DEMANDAS.
        // Armazena quem realizou a mudança, qual campo foi alterado,
        // o valor anterior e o novo valor.
        await registrarHistorico(
            conexao,
            demandaId,
            usuarioIdNumero,
            "status",
            demanda.status,
            status
        );

        // Confirma as operações realizadas no banco.
        // Tanto a atualização do status quanto o registro do histórico
        // são salvos juntos.
        await conexao.commit();

        // Busca novamente a demanda para recuperar os dados atualizados.
        const demandaAtualizada = await buscarDemanda(
            conexao,
            demandaId
        );

        // Retorna uma resposta de sucesso com os dados da demanda atualizada.
        return res.status(200).json({
            mensagem: "Status atualizado com sucesso.",
            demanda: demandaAtualizada
        });

    } catch (erro) {
        // Se ocorrer algum erro, desfaz as operações ainda não confirmadas.
        if (conexao) {
            await conexao.rollback();
        }

        // Exibe o erro no terminal para ajudar na identificação do problema.
        console.error("Erro ao alterar status:", erro);

        // Retorna uma resposta informando que ocorreu um erro no servidor.
        return res.status(500).json({
            mensagem: "Erro ao alterar o status da demanda."
        });

    } finally {
        // Fecha a conexão com o Oracle, independentemente
        // de a operação ter sido concluída ou ter apresentado erro.
        if (conexao) {
            await conexao.close();
        }
    }
});

// Exporta o router para que essas rotas possam ser utilizadas pelo servidor.
export default router;
