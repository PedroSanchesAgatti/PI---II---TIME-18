
import { Router } from "express";
import oracledb from "oracledb";
import { conectarBanco } from "../database";
import { escopoProjeto } from "../acesso";

const router = Router();

// ============================================================
// LISTAR PROJETOS
// AUTORIA: Júlia Guarnieri
// ROTA: GET /projetos
// ============================================================

router.get("/projetos", async (req, res) => {
    let conexao: oracledb.Connection | undefined;

    try {
        // Abre a conexão com o banco de dados Oracle.
        conexao = await conectarBanco();

        // Busca os projetos que o usuário autenticado tem permissão para acessar.
        // escopoProjeto() adiciona a condição de acesso diretamente ao WHERE.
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
            {}, // Não existem parâmetros adicionais para essa consulta.
            { outFormat: oracledb.OUT_FORMAT_OBJECT } // Retorna os resultados como objetos.
        );

        // Retorna a lista de projetos encontrados.
        return res.status(200).json(resultado.rows || []);

    } catch (erro) {
        // Registra o erro no terminal.
        console.error("Erro ao buscar projetos:", erro);

        // Retorna HTTP 500 caso ocorra uma falha na consulta.
        return res.status(500).json({
            mensagem: "Erro ao consultar projetos no Oracle."
        });

    } finally {
        // Fecha a conexão, independentemente do resultado da operação.
        if (conexao) {
            await conexao.close();
        }
    }
});

// Exporta as rotas para serem utilizadas pelo servidor.
export default router;
