
/*
    Rota do Dashboard
    Projeto Integrador II - Engenharia de Software - 2026
    autor: Hyan victor
*/

import { Router } from "express";
import oracledb from "oracledb";
import { conectarBanco } from "../database";

import { escopoProjeto } from "../acesso";

const router = Router();

router.get("/dashboard", async (req, res) => {
    let conexao;

    try {
        conexao = await conectarBanco();

        // Total de demandas e quantidade por status
        const resultadoStatus = await conexao.execute(
            `
                SELECT
                    COUNT(*) AS "total",
                    SUM(CASE WHEN STATUS = 'Aberta' THEN 1 ELSE 0 END) AS "aberta",
                    SUM(CASE WHEN STATUS = 'Em andamento' THEN 1 ELSE 0 END) AS "andamento",
                    SUM(CASE WHEN STATUS = 'Em revisão' THEN 1 ELSE 0 END) AS "revisao",
                    SUM(CASE WHEN STATUS = 'Concluída' THEN 1 ELSE 0 END) AS "concluida",
                    SUM(CASE WHEN STATUS = 'Cancelada' THEN 1 ELSE 0 END) AS "cancelada"
                FROM DEMANDAS
                WHERE ${escopoProjeto(res, "PROJETO_ID")}
            `,
            {},
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        // Pega a primeira linha do resultado da consulta
        // Se não houver resultado, utiliza um objeto vazio
        const dadosStatus = (resultadoStatus.rows as any[])?.[0] || {};

        // Quantidade de demandas por prioridade
        const resultadoPrioridade = await conexao.execute(
            `
                SELECT
                    SUM(CASE WHEN PRIORIDADE = 'Crítica' THEN 1 ELSE 0 END) AS "critica",
                    SUM(CASE WHEN PRIORIDADE = 'Alta' THEN 1 ELSE 0 END) AS "alta",
                    SUM(CASE WHEN PRIORIDADE = 'Média' THEN 1 ELSE 0 END) AS "media",
                    SUM(CASE WHEN PRIORIDADE = 'Baixa' THEN 1 ELSE 0 END) AS "baixa"
                FROM DEMANDAS
                WHERE ${escopoProjeto(res, "PROJETO_ID")}
            `,
            {},
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        
        // Armazena a primeira linha com os resultados
        const dadosPrioridade =
            (resultadoPrioridade.rows as any[])?.[0] || {};

        // Quantidade de demandas por tipo
        const resultadoTipo = await conexao.execute(
            `
                SELECT
                    SUM(CASE WHEN TIPO = 'Tarefa' THEN 1 ELSE 0 END) AS "tarefa",
                    SUM(CASE WHEN TIPO = 'Defeito' THEN 1 ELSE 0 END) AS "defeito",
                    SUM(CASE WHEN TIPO = 'Melhoria' THEN 1 ELSE 0 END) AS "melhoria",
                    SUM(CASE WHEN TIPO = 'Documentação' THEN 1 ELSE 0 END) AS "documentacao"
                FROM DEMANDAS
                WHERE ${escopoProjeto(res, "PROJETO_ID")}
            `,
            {},
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        // Armazena os resultados da consulta
        // Pega a primeira linha retornada pela consulta. 
        // as any[] indica que o resultado é um array de qualquer tipo.
        // ?. verifica se o resultado existe antes de acessar a posição [0].
        // // || {} utiliza um objeto vazio caso não exista resultado.
        const dadosTipo = (resultadoTipo.rows as any[])?.[0] || {};

        // Demandas críticas que ainda não foram concluídas ou canceladas
        const resultadoCriticas = await conexao.execute(
            `
                SELECT
                    D.ID AS "id",
                    D.TITULO AS "titulo",
                    D.DESCRICAO AS "descricao",
                    D.PRIORIDADE AS "prioridade",
                    D.STATUS AS "status",
                    TO_CHAR(D.PRAZO_FINALIZACAO, 'YYYY-MM-DD') AS "prazo",
                    D.RESPONSAVEL_ID AS "responsavelId",
                    U.NOME AS "responsavelNome"
                FROM DEMANDAS D
                LEFT JOIN USUARIOS U ON U.ID = D.RESPONSAVEL_ID
                WHERE ${escopoProjeto(res, 'D.PROJETO_ID')} AND D.PRIORIDADE = 'Crítica'
                  AND D.STATUS NOT IN ('Concluída', 'Cancelada')
                ORDER BY D.PRAZO_FINALIZACAO ASC
            `,
            {},
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );

        // Demandas com prazo nos próximos 7 dias
        // e que ainda não foram concluídas ou canceladas

        const resultadoPrazos = await conexao.execute(
            `
                SELECT
                    D.ID AS "id",
                    D.TITULO AS "titulo",
                    D.DESCRICAO AS "descricao",
                    D.PRIORIDADE AS "prioridade",
                    D.STATUS AS "status",
                    TO_CHAR(D.PRAZO_FINALIZACAO, 'YYYY-MM-DD') AS "prazo",
                    D.RESPONSAVEL_ID AS "responsavelId",
                    U.NOME AS "responsavelNome"
                FROM DEMANDAS D
                LEFT JOIN USUARIOS U ON U.ID = D.RESPONSAVEL_ID
                WHERE ${escopoProjeto(res, "D.PROJETO_ID")} AND D.PRAZO_FINALIZACAO >= TRUNC(CAST(SYSTIMESTAMP AT TIME ZONE 'America/Sao_Paulo' AS DATE))
                  AND D.PRAZO_FINALIZACAO < TRUNC(CAST(SYSTIMESTAMP AT TIME ZONE 'America/Sao_Paulo' AS DATE)) + 8
                  AND D.STATUS NOT IN ('Concluída', 'Cancelada')
                ORDER BY D.PRAZO_FINALIZACAO ASC
            `,
            {},
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );

        res.setHeader("Cache-Control", "no-store");

        return res.status(200).json({
            total: Number(dadosStatus.total || 0),

            porStatus: {
                aberta: Number(dadosStatus.aberta || 0),
                andamento: Number(dadosStatus.andamento || 0),
                revisao: Number(dadosStatus.revisao || 0),
                concluida: Number(dadosStatus.concluida || 0),
                cancelada: Number(dadosStatus.cancelada || 0)
            },

            porPrioridade: {
                critica: Number(dadosPrioridade.critica || 0),
                alta: Number(dadosPrioridade.alta || 0),
                media: Number(dadosPrioridade.media || 0),
                baixa: Number(dadosPrioridade.baixa || 0)
            },

            porTipo: {
                tarefa: Number(dadosTipo.tarefa || 0),
                defeito: Number(dadosTipo.defeito || 0),
                melhoria: Number(dadosTipo.melhoria || 0),
                documentacao: Number(dadosTipo.documentacao || 0)
            },

            criticasEmAberto: resultadoCriticas.rows || [],
            proximasDoPrazo: resultadoPrazos.rows || []
        });

    } catch (erro) {
        console.error("Erro ao carregar dashboard:", erro);

        return res.status(500).json({
            mensagem: "Erro ao carregar os dados do dashboard."
        });

    } finally {
        if (conexao) {
            await conexao.close();
        }
    }
});

export default router;
