
import { Router } from "express";
import oracledb from "oracledb";
import { conectarBanco } from "../database";

import { escopoProjeto } from "../acesso";

const router = Router();

router.get("/projetos", async (req, res) => {
    let conexao: oracledb.Connection | undefined;

    try {
        conexao = await conectarBanco();

        const resultado = await conexao.execute(
            `
                SELECT
                    ID AS "id",
                    NOME AS "nome",
                    DESCRICAO AS "descricao"
                FROM PROJETOS
                WHERE ${escopoProjeto(res, "ID")}
                ORDER BY ID
            `,
            {},
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );

        return res.status(200).json(resultado.rows || []);

    } catch (erro) {
        console.error("Erro ao buscar projetos:", erro);

        return res.status(500).json({
            mensagem: "Erro ao consultar projetos no Oracle."
        });

    } finally {
        if (conexao) {
            await conexao.close();
        }
    }
});

export default router;
