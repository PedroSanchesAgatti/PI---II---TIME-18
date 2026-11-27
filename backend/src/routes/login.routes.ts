/*
    Rotas de Login e Usuários
    Projeto Integrador II - Reunião 4
*/



import { Router } from "express";
import oracledb from "oracledb";
import { conectarBanco } from "../database";

const router = Router();

// ============================================================
// LOGIN
// ============================================================

router.post("/login", async (req, res) => {
    const email =
        typeof req.body.email === "string"
            ? req.body.email.trim()
            : "";

    const senha =
        typeof req.body.senha === "string"
            ? req.body.senha
            : "";

    if (!email || !senha) {
        return res.status(400).json({
            mensagem: "E-mail e senha são obrigatórios."
        });
    }

    let conexao;

    try {
        conexao = await conectarBanco();

        const resultado = await conexao.execute(
            `
                SELECT
                    ID AS "id",
                    NOME AS "nome",
                    EMAIL AS "email",
                    SENHA AS "senha",
                    PERFIL AS "perfil"
                FROM USUARIOS
                WHERE EMAIL = :email
                FETCH FIRST 1 ROWS ONLY
            `,
            { email },
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );

        const usuarios = resultado.rows as
            | {
                id: number;
                nome: string;
                email: string;
                senha: string;
                perfil: string;
            }[]
            | undefined;

        const usuario = usuarios?.[0];

        if (!usuario || usuario.senha !== senha) {
            return res.status(401).json({
                mensagem: "E-mail ou senha incorretos."
            });
        }

        return res.status(200).json({
            mensagem: "Login realizado com sucesso!",
            usuario: {
                id: usuario.id,
                nome: usuario.nome,
                email: usuario.email,
                perfil: usuario.perfil
            }
        });

    } catch (erro) {
        console.error("Erro ao realizar login:", erro);

        return res.status(500).json({
            mensagem: "Erro interno ao realizar login."
        });

    } finally {
        if (conexao) {
            await conexao.close();
        }
    }
});

// ============================================================
// LISTAR USUÁRIOS
// ============================================================

router.get("/usuarios", async (req, res) => {
    let conexao;

    try {
        conexao = await conectarBanco();

        const resultado = await conexao.execute(
            `
                SELECT
                    ID AS "id",
                    NOME AS "nome",
                    EMAIL AS "email",
                    PERFIL AS "perfil"
                FROM USUARIOS
                ORDER BY NOME
            `,
            {},
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );

        return res.status(200).json(resultado.rows);

    } catch (erro) {
        console.error("Erro ao buscar usuários:", erro);

        return res.status(500).json({
            mensagem: "Erro ao buscar usuários."
        });

    } finally {
        if (conexao) {
            await conexao.close();
        }
    }
});

export default router;
