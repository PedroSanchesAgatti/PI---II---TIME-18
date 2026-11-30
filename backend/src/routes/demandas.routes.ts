
/*
    Projeto Integrador II - Engenharia de Software - 2026
    Arquivo: demandas.routes.ts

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

const tiposPermitidos = [
    "Tarefa",
    "Defeito",
    "Melhoria",
    "Documentação"
];

const prioridadesPermitidas = [
    "Crítica",
    "Alta",
    "Média",
    "Baixa"
];

const statusPermitidos = [
    "Aberta",
    "Em andamento",
    "Em revisão",
    "Concluída",
    "Cancelada"
];

function idValido(id: number): boolean {
    return Number.isSafeInteger(id) && id > 0;
}

function prazoValido(prazo: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(prazo) || Number(prazo.slice(0, 4)) < 1) {
        return false;
    }

    const data = new Date(`${prazo}T00:00:00Z`);

    return (
        !Number.isNaN(data.getTime()) &&
        data.toISOString().slice(0, 10) === prazo
    );
}

function valorTexto(valor: unknown): string | null {
    if (valor === null || valor === undefined) {
        return null;
    }

    if (valor instanceof Date) {
        return valor.toISOString();
    }

    return String(valor);
}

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
            valorAnterior: valorTexto(valorAnterior),
            valorNovo: valorTexto(valorNovo)
        }
    );
}

async function buscarDemanda(
    conexao: oracledb.Connection,
    id: number
): Promise<any | null> {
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
        { id },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );

    const linhas = resultado.rows as any[];

    return linhas?.[0] || null;
}

// Bloqueia a linha durante as alterações e a gravação do histórico.
async function bloquearDemanda(conexao: oracledb.Connection, id: number): Promise<void> {
    await conexao.execute('SELECT ID FROM DEMANDAS WHERE ID = :id FOR UPDATE', { id });
}

function transicaoStatusValida(
    statusAtual: string,
    novoStatus: string
): boolean {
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

    return transicoes[statusAtual]?.includes(novoStatus) ?? false;
}

// ============================================================
// LISTAR DEMANDAS COM FILTROS E ORDENAÇÃO
// AUTORIA: Júlia Guarnieri
// ROTA: GET /demandas
// ============================================================

router.get("/demandas", async (req, res) => {
    let conexao: oracledb.Connection | undefined;

    try {
        conexao = await conectarBanco();

        const {
            status,
            prioridade,
            tipo,
            busca,
            ordenarPor = "dataCriacao",
            ordem = "desc"
        } = req.query;

        const filtros: string[] = [escopoProjeto(res, "D.PROJETO_ID")];
        const binds: Record<string, any> = {};

        if (status) {
            filtros.push("D.STATUS = :status");
            binds.status = String(status);
        }

        if (prioridade) {
            filtros.push("D.PRIORIDADE = :prioridade");
            binds.prioridade = String(prioridade);
        }

        if (tipo) {
            filtros.push("D.TIPO = :tipo");
            binds.tipo = String(tipo);
        }

        if (busca) {
            filtros.push(`
                (
                    LOWER(D.TITULO) LIKE :busca
                    OR LOWER(D.DESCRICAO) LIKE :busca
                )
            `);

            binds.busca = `%${String(busca).trim().toLowerCase()}%`;
        }

        const camposOrdenacao: Record<string, string> = {
            prioridade: "CASE D.PRIORIDADE WHEN 'Crítica' THEN 4 WHEN 'Alta' THEN 3 WHEN 'Média' THEN 2 WHEN 'Baixa' THEN 1 ELSE 0 END",
            dataCriacao: "D.DATA_CRIACAO",
            prazo: "D.PRAZO_FINALIZACAO",
            status: "D.STATUS"
        };

        const campoOrdenacao =
            (Object.hasOwn(camposOrdenacao, String(ordenarPor)) ? camposOrdenacao[String(ordenarPor)] : undefined) ||
            "D.DATA_CRIACAO";

        const direcao =
            String(ordem).toLowerCase() === "asc"
                ? "ASC"
                : "DESC";

        const where =
            filtros.length > 0
                ? `WHERE ${filtros.join(" AND ")}`
                : "";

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
            binds,
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );

        const linhas = resultado.rows as any[];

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
            projeto: d.projetoNome
                ? {
                    id: d.projetoId,
                    nome: d.projetoNome
                }
                : null,
            responsavel: d.responsavelNome
                ? {
                    id: d.responsavelId,
                    nome: d.responsavelNome
                }
                : null
        }));

        return res.status(200).json({
            total: demandas.length,
            demandas
        });

    } catch (erro) {
        console.error("Erro ao listar demandas:", erro);

        return res.status(500).json({
            mensagem: "Erro ao buscar demandas."
        });

    } finally {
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
    let conexao: oracledb.Connection | undefined;

    try {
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

        if (
            typeof titulo !== "string" || typeof descricao !== "string" ||
            !titulo.trim() || !descricao.trim()
        ) {
            return res.status(400).json({
                mensagem:
                    "Título e descrição não podem ficar vazios."
            });
        }

        if (Buffer.byteLength(titulo.trim(), "utf8") > 150 || Buffer.byteLength(descricao.trim(), "utf8") > 2000) {
            return res.status(400).json({ mensagem: "Título limitado a 150 bytes e descrição a 2000 bytes (acentos podem ocupar mais de um byte)." });
        }

        if (!tiposPermitidos.includes(tipo)) {
            return res.status(400).json({
                mensagem: "Tipo de demanda inválido."
            });
        }

        if (!prioridadesPermitidas.includes(prioridade)) {
            return res.status(400).json({
                mensagem: "Prioridade inválida."
            });
        }

        if (prazo != null && prazo !== "" && !prazoValido(String(prazo))) {
            return res.status(400).json({
                mensagem: "Prazo inválido. Utilize o formato AAAA-MM-DD."
            });
        }

        const projetoIdNumero = Number(projetoId);

        if (!idValido(projetoIdNumero)) {
            return res.status(400).json({
                mensagem: "Projeto informado inválido."
            });
        }

        const responsavelIdNumero =
            responsavelId === null ||
            responsavelId === undefined ||
            responsavelId === ""
                ? null
                : Number(responsavelId);

        if (
            responsavelIdNumero !== null &&
            !idValido(responsavelIdNumero)
        ) {
            return res.status(400).json({
                mensagem: "Responsável informado inválido."
            });
        }

        // Verifica o usuário que está cadastrando a demanda.
        const usuarioIdNumero = Number(res.locals.usuario.id);

        if (!idValido(usuarioIdNumero)) {
            return res.status(400).json({
                mensagem: "Usuário responsável pelo cadastro inválido."
            });
        }

        conexao = await conectarBanco();

        // Verifica se o usuário que está cadastrando existe.
        const usuarioCadastro = await conexao.execute(
            `SELECT ID FROM USUARIOS WHERE ID = :id`,
            { id: usuarioIdNumero }
        );

        if (!usuarioCadastro.rows || usuarioCadastro.rows.length === 0) {
            return res.status(400).json({
                mensagem: "Usuário que está cadastrando a demanda não existe."
            });
        }

        // Verifica se o projeto existe.
        const projeto = await conexao.execute(
            `SELECT ID FROM PROJETOS WHERE ID = :id`,
            { id: projetoIdNumero }
        );

        if (!projeto.rows || projeto.rows.length === 0) {
            return res.status(400).json({
                mensagem: "Projeto informado não existe."
            });
        }

        // Verifica se o responsável existe.
        if (responsavelIdNumero !== null) {
            const usuario = await conexao.execute(
                `SELECT ID FROM USUARIOS WHERE ID = :id AND (PERFIL = 'Administrador' OR ID IN (SELECT USUARIO_ID FROM USUARIO_PROJETO WHERE PROJETO_ID = :projetoId))`,
                { id: responsavelIdNumero, projetoId: projetoIdNumero }
            );

            if (!usuario.rows || usuario.rows.length === 0) {
                return res.status(400).json({
                    mensagem: "Responsável inexistente ou não vinculado ao projeto."
                });
            }
        }

        if (prazo) {
            try {
                const erroFeriado = await validarFeriado(String(prazo));
                if (erroFeriado) return res.status(400).json({ mensagem: erroFeriado });
            } catch (erro) {
                return res.status(503).json({ mensagem: (erro as Error).message });
            }
        }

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
                titulo: String(titulo).trim(),
                descricao: String(descricao).trim(),
                tipo,
                prioridade,
                projetoId: projetoIdNumero,
                responsavelId: { val: responsavelIdNumero, type: oracledb.NUMBER },
                prazo: prazo ? String(prazo) : null,
                id: {
                    dir: oracledb.BIND_OUT,
                    type: oracledb.NUMBER
                }
            },
            { autoCommit: false }
        );

        const id = (resultado.outBinds as any).id[0];

        // Registra o usuário que criou a demanda no histórico.
        await registrarHistorico(
            conexao,
            id,
            usuarioIdNumero,
            "status",
            null,
            "Aberta"
        );

        await conexao.commit();

        const novaDemanda = await buscarDemanda(conexao, id);

        return res.status(201).json({
            mensagem: "Demanda cadastrada com sucesso.",
            demanda: novaDemanda
        });

    } catch (erro) {
        if (conexao) {
            await conexao.rollback();
        }

        console.error("Erro ao cadastrar demanda:", erro);

        return res.status(500).json({
            mensagem: "Erro ao cadastrar demanda."
        });

    } finally {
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
    let conexao: oracledb.Connection | undefined;

    try {
        const id = Number(req.params.id);

        if (!idValido(id)) {
            return res.status(400).json({
                mensagem: "ID da demanda inválido."
            });
        }

        conexao = await conectarBanco();

        const demanda = await buscarDemanda(conexao, id);

        if (!demanda) {
            return res.status(404).json({
                mensagem: "Demanda não encontrada."
            });
        }

        return res.status(200).json(demanda);

    } catch (erro) {
        console.error("Erro ao buscar demanda:", erro);

        return res.status(500).json({
            mensagem: "Erro ao buscar demanda."
        });

    } finally {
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
    let conexao: oracledb.Connection | undefined;

    try {
        const demandaId = Number(req.params.id);

        if (!idValido(demandaId)) {
            return res.status(400).json({
                mensagem: "ID da demanda inválido."
            });
        }

        conexao = await conectarBanco();

        const demanda = await conexao.execute(
            `SELECT ID FROM DEMANDAS WHERE ID = :id`,
            { id: demandaId }
        );

        if (!demanda.rows || demanda.rows.length === 0) {
            return res.status(404).json({
                mensagem: "Demanda não encontrada."
            });
        }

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
            { demandaId },
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );

        const comentarios = (resultado.rows as any[] || []).map(c => ({
            id: c.id,
            demandaId: c.demandaId,
            usuarioId: c.usuarioId,
            texto: c.texto,
            dataHora: c.dataHora,
            usuario: {
                id: c.usuarioId,
                nome: c.usuarioNome
            }
        }));

        return res.status(200).json({
            total: comentarios.length,
            comentarios
        });

    } catch (erro) {
        console.error("Erro ao buscar comentários:", erro);

        return res.status(500).json({
            mensagem: "Erro ao buscar comentários."
        });

    } finally {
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
    let conexao: oracledb.Connection | undefined;

    try {
        const demandaId = Number(req.params.id);
        const { usuarioId, texto } = req.body;

        if (!idValido(demandaId)) {
            return res.status(400).json({
                mensagem: "ID da demanda inválido."
            });
        }

        if (!usuarioId || !idValido(Number(res.locals.usuario.id))) {
            return res.status(400).json({
                mensagem: "Usuário inválido."
            });
        }

        if (typeof texto !== "string" || !texto.trim() || Buffer.byteLength(texto.trim(), "utf8") > 2000) {
            return res.status(400).json({
                mensagem: "O comentário deve conter texto e ter até 2000 bytes."
            });
        }

        conexao = await conectarBanco();

        const demanda = await conexao.execute(
            `SELECT ID FROM DEMANDAS WHERE ID = :id`,
            { id: demandaId }
        );

        if (!demanda.rows || demanda.rows.length === 0) {
            return res.status(404).json({
                mensagem: "Demanda não encontrada."
            });
        }

        const usuario = await conexao.execute(
            `SELECT ID FROM USUARIOS WHERE ID = :id`,
            { id: Number(res.locals.usuario.id) }
        );

        if (!usuario.rows || usuario.rows.length === 0) {
            return res.status(400).json({
                mensagem: "Usuário informado não existe."
            });
        }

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
                demandaId,
                usuarioId: Number(res.locals.usuario.id),
                texto: String(texto).trim(),
                id: {
                    dir: oracledb.BIND_OUT,
                    type: oracledb.NUMBER
                }
            },
            { autoCommit: false }
        );

        const id = (resultado.outBinds as any).id[0];
        await conexao.execute("UPDATE DEMANDAS SET DATA_ATUALIZACAO = SYSTIMESTAMP WHERE ID = :id", { id: demandaId }, { autoCommit: false });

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
            { id },
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );

        const linhas = comentario.rows as any[];
        const c = linhas?.[0];

        await conexao.commit();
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
        if (conexao) {
            await conexao.rollback();
        }

        console.error("Erro ao cadastrar comentário:", erro);

        return res.status(500).json({
            mensagem: "Erro ao cadastrar comentário."
        });

    } finally {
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
    let conexao: oracledb.Connection | undefined;

    try {
        const demandaId = Number(req.params.id);

        if (!idValido(demandaId)) {
            return res.status(400).json({
                mensagem: "ID da demanda inválido."
            });
        }

        conexao = await conectarBanco();

        const demanda = await conexao.execute(
            `SELECT ID FROM DEMANDAS WHERE ID = :id`,
            { id: demandaId }
        );

        if (!demanda.rows || demanda.rows.length === 0) {
            return res.status(404).json({
                mensagem: "Demanda não encontrada."
            });
        }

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
            { demandaId },
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );

        const historico = (resultado.rows as any[] || []).map(h => ({
            id: h.id,
            demandaId: h.demandaId,
            usuarioId: h.usuarioId,
            campo: h.campo,
            valorAnterior: h.valorAnterior,
            valorNovo: h.valorNovo,
            dataAlteracao: h.dataAlteracao,
            usuario: h.usuarioNome
                ? {
                    id: h.usuarioId,
                    nome: h.usuarioNome
                }
                : null
        }));

        return res.status(200).json({
            total: historico.length,
            historico
        });

    } catch (erro) {
        console.error("Erro ao buscar histórico:", erro);

        return res.status(500).json({
            mensagem: "Erro ao buscar histórico."
        });

    } finally {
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
    let conexao: oracledb.Connection | undefined;

    try {
        const id = Number(req.params.id);

        if (!idValido(id)) {
            return res.status(400).json({
                mensagem: "ID da demanda inválido."
            });
        }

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

        if (
            typeof titulo !== "string" || typeof descricao !== "string" ||
            !titulo.trim() || !descricao.trim()
        ) {
            return res.status(400).json({
                mensagem: "Título e descrição não podem ficar vazios."
            });
        }

        if (Buffer.byteLength(titulo.trim(), "utf8") > 150 || Buffer.byteLength(descricao.trim(), "utf8") > 2000) {
            return res.status(400).json({ mensagem: "Título limitado a 150 bytes e descrição a 2000 bytes (acentos podem ocupar mais de um byte)." });
        }

        if (!tiposPermitidos.includes(tipo)) {
            return res.status(400).json({
                mensagem: "Tipo de demanda inválido."
            });
        }

        if (!prioridadesPermitidas.includes(prioridade)) {
            return res.status(400).json({
                mensagem: "Prioridade inválida."
            });
        }

        if (!statusPermitidos.includes(status)) {
            return res.status(400).json({
                mensagem: "Status da demanda inválido."
            });
        }

        if (prazo != null && prazo !== "" && !prazoValido(String(prazo))) {
            return res.status(400).json({
                mensagem: "Prazo inválido. Utilize o formato AAAA-MM-DD."
            });
        }

        const projetoIdNumero = Number(projetoId);

        if (!idValido(projetoIdNumero)) {
            return res.status(400).json({
                mensagem: "Projeto informado inválido."
            });
        }

        const responsavelIdNumero =
            responsavelId === null ||
            responsavelId === undefined ||
            responsavelId === ""
                ? null
                : Number(responsavelId);

        if (
            responsavelIdNumero !== null &&
            !idValido(responsavelIdNumero)
        ) {
            return res.status(400).json({
                mensagem: "Responsável informado inválido."
            });
        }

        const usuarioIdNumero =
            Number(res.locals.usuario.id);

        conexao = await conectarBanco();

        await bloquearDemanda(conexao, id);
        const demandaAtual = await buscarDemanda(conexao, id);

        if (!demandaAtual) {
            return res.status(404).json({
                mensagem: "Demanda não encontrada."
            });
        }
        if (!res.locals.admin && !res.locals.projetos.includes(Number(demandaAtual.projetoId))) {
            return res.status(403).json({ mensagem: "Demanda de projeto não vinculado." });
        }

        if (
            demandaAtual.status !== status &&
            !transicaoStatusValida(demandaAtual.status, status)
        ) {
            return res.status(400).json({
                mensagem:
                    `Não é permitido alterar o status de "${demandaAtual.status}" para "${status}".`
            });
        }

        const projeto = await conexao.execute(
            `SELECT ID FROM PROJETOS WHERE ID = :id`,
            { id: projetoIdNumero }
        );

        if (!projeto.rows || projeto.rows.length === 0) {
            return res.status(400).json({
                mensagem: "Projeto informado não existe."
            });
        }

        if (responsavelIdNumero !== null && (Number(demandaAtual.responsavelId) !== responsavelIdNumero || Number(demandaAtual.projetoId) !== projetoIdNumero)) {
            const usuario = await conexao.execute(
                `SELECT ID FROM USUARIOS WHERE ID = :id AND (PERFIL = 'Administrador' OR ID IN (SELECT USUARIO_ID FROM USUARIO_PROJETO WHERE PROJETO_ID = :projetoId))`,
                { id: responsavelIdNumero, projetoId: projetoIdNumero }
            );

            if (!usuario.rows || usuario.rows.length === 0) {
                return res.status(400).json({
                    mensagem: "Responsável inexistente ou não vinculado ao projeto."
                });
            }
        }

        if (usuarioIdNumero !== null && !idValido(usuarioIdNumero)) {
            return res.status(400).json({
                mensagem: "Usuário responsável pela alteração inválido."
            });
        }

        if (prazo && String(prazo) !== demandaAtual.prazo) {
            try {
                const erroFeriado = await validarFeriado(String(prazo));
                if (erroFeriado) return res.status(400).json({ mensagem: erroFeriado });
            } catch (erro) {
                return res.status(503).json({ mensagem: (erro as Error).message });
            }
        }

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
                titulo: String(titulo).trim(),
                descricao: String(descricao).trim(),
                tipo,
                prioridade,
                status,
                projetoId: projetoIdNumero,
                responsavelId: { val: responsavelIdNumero, type: oracledb.NUMBER },
                prazo: prazo ? String(prazo) : null,
                id
            },
            { autoCommit: false }
        );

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

        for (const [campo, anterior, novo] of camposAlterados) {
            if (String(anterior ?? "") !== String(novo ?? "")) {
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

        await conexao.commit();

        const demandaAtualizada = await buscarDemanda(conexao, id);

        return res.status(200).json({
            mensagem: "Demanda atualizada com sucesso.",
            demanda: demandaAtualizada
        });

    } catch (erro) {
        if (conexao) {
            await conexao.rollback();
        }

        console.error("Erro ao atualizar demanda:", erro);

        return res.status(500).json({
            mensagem: "Erro ao atualizar demanda."
        });

    } finally {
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
    let conexao: oracledb.Connection | undefined;

    try {
        const id = Number(req.params.id);

        if (!idValido(id)) {
            return res.status(400).json({
                mensagem: "ID da demanda inválido."
            });
        }

        conexao = await conectarBanco();

        await bloquearDemanda(conexao, id);
        const demanda = await buscarDemanda(conexao, id);

        if (!demanda) {
            return res.status(404).json({
                mensagem: "Demanda não encontrada."
            });
        }
        if (!res.locals.admin && !res.locals.projetos.includes(Number(demanda.projetoId))) {
            return res.status(403).json({ mensagem: "Demanda de projeto não vinculado." });
        }

        if (!transicaoStatusValida(demanda.status, "Cancelada")) {
            return res.status(400).json({
                mensagem: "Esta demanda não pode ser cancelada."
            });
        }

        await conexao.execute(
            `
                UPDATE DEMANDAS
                SET
                    STATUS = 'Cancelada',
                    DATA_ATUALIZACAO = SYSTIMESTAMP
                WHERE ID = :id
            `,
            { id },
            { autoCommit: false }
        );

        await registrarHistorico(
            conexao,
            id,
            res.locals.usuario.id,
            "status",
            demanda.status,
            "Cancelada"
        );

        await conexao.commit();

        return res.status(200).json({
            mensagem: "Demanda cancelada com sucesso."
        });

    } catch (erro) {
        if (conexao) {
            await conexao.rollback();
        }

        console.error("Erro ao cancelar demanda:", erro);

        return res.status(500).json({
            mensagem: "Erro ao cancelar demanda."
        });

    } finally {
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
    let conexao: oracledb.Connection | undefined;

    try {
        const demandaId = Number(req.params.id);
        const { status, usuarioId } = req.body;

        if (!idValido(demandaId)) {
            return res.status(400).json({
                mensagem: "ID da demanda inválido."
            });
        }

        const usuarioIdNumero = Number(res.locals.usuario.id);

        if (!idValido(usuarioIdNumero)) {
            return res.status(400).json({
                mensagem: "Usuário inválido. Faça login novamente."
            });
        }

        if (!statusPermitidos.includes(status)) {
            return res.status(400).json({
                mensagem: "Status informado inválido."
            });
        }

        conexao = await conectarBanco();

        // Busca o usuário e seu perfil no Oracle.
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

        const usuarios = resultadoUsuario.rows as any[];
        const usuarioBanco = usuarios?.[0];

        if (!usuarioBanco) {
            return res.status(404).json({
                mensagem: "Usuário não encontrado."
            });
        }

        // Busca a demanda atual.
        await bloquearDemanda(conexao, demandaId);
        const demanda = await buscarDemanda(conexao, demandaId);

        if (!demanda) {
            return res.status(404).json({
                mensagem: "Demanda não encontrada."
            });
        }
        if (!res.locals.admin && !res.locals.projetos.includes(Number(demanda.projetoId))) {
            return res.status(403).json({ mensagem: "Demanda de projeto não vinculado." });
        }

        if (demanda.status === status) {
            return res.status(400).json({
                mensagem: "A demanda já está com esse status."
            });
        }

        // Verifica se a transição é permitida pelo fluxo do projeto.
        if (!transicaoStatusValida(demanda.status, status)) {
            return res.status(400).json({
                mensagem:
                    `Não é permitido alterar de "${demanda.status}" para "${status}".`
            });
        }

        const perfil = String(usuarioBanco.perfil || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .trim()
            .toLowerCase();

        // Administrador pode alterar todas as demandas.
        if (perfil === "administrador") {
            // Permissão concedida.
        }

        // Líder pode alterar demandas dos projetos aos quais está vinculado.
        else if (
            perfil === "lider" ||
            perfil === "lider de projeto"
        ) {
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

            if (!vinculo.rows || vinculo.rows.length === 0) {
                return res.status(403).json({
                    mensagem:
                        "Você não está vinculado ao projeto desta demanda."
                });
            }
        }

        // Membro só pode alterar demandas atribuídas a ele.
        else if (perfil === "membro" || perfil === "membro da equipe") {
            if (Number(demanda.responsavelId) !== usuarioIdNumero) {
                return res.status(403).json({
                    mensagem:
                        "Você só pode alterar o status de demandas atribuídas a você."
                });
            }

            const transicoesMembro: Record<string, string[]> = {
                "Aberta": ["Em andamento"],
                "Em andamento": ["Em revisão"],
                "Em revisão": [],
                "Concluída": [],
                "Cancelada": []
            };

            if (
                !transicoesMembro[demanda.status]?.includes(status)
            ) {
                return res.status(403).json({
                    mensagem:
                        "Seu perfil não tem permissão para realizar essa alteração de status."
                });
            }
        }

        else {
            return res.status(403).json({
                mensagem: "Perfil de usuário sem permissão."
            });
        }

        // Atualiza o status sem excluir a demanda.
        await conexao.execute(
            `
                UPDATE DEMANDAS
                SET
                    STATUS = :status,
                    DATA_ATUALIZACAO = SYSTIMESTAMP
                WHERE ID = :demandaId
            `,
            {
                status,
                demandaId
            },
            { autoCommit: false }
        );

        // Registra a alteração no histórico.
        await registrarHistorico(
            conexao,
            demandaId,
            usuarioIdNumero,
            "status",
            demanda.status,
            status
        );

        await conexao.commit();

        const demandaAtualizada = await buscarDemanda(
            conexao,
            demandaId
        );

        return res.status(200).json({
            mensagem: "Status atualizado com sucesso.",
            demanda: demandaAtualizada
        });

    } catch (erro) {
        if (conexao) {
            await conexao.rollback();
        }

        console.error("Erro ao alterar status:", erro);

        return res.status(500).json({
            mensagem: "Erro ao alterar o status da demanda."
        });

    } finally {
        if (conexao) {
            await conexao.close();
        }
    }
});

export default router;
