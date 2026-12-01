/*
    Rotas de Login e Usuários
    Projeto Integrador II - Reunião 4
    Autoria: Pedro Henrique sanches
*/



import { Router } from "express";
import oracledb from "oracledb";
import { conectarBanco } from "../database";

import { verificarSenha, gerarHash } from "../senha";
import { criarSessao, escopoProjeto } from "../acesso";

const router = Router();

// ============================================================
// LOGIN
// ============================================================

router.post("/login", async (req, res) => {
    const email =
        typeof req.body?.email === "string"
            ? req.body.email.trim()
            : "";

    const senha =
        typeof req.body?.senha === "string"
            ? req.body.senha
            : "";

    if (!email || !senha || email.length > 150 || senha.length > 255) {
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

        if (!usuario || !verificarSenha(senha, usuario.senha)) {
            return res.status(401).json({
                mensagem: "E-mail ou senha incorretos."
            });
        }

        // A migração de senhas existentes é opcional para manter a compatibilidade
        // com instalações anteriores; não altera a senha que a pessoa digita.
        if (process.env.ORACLE_UPGRADE_PASSWORDS === 'true' && !usuario.senha.startsWith('scrypt$')) {
            await conexao.execute('UPDATE USUARIOS SET SENHA = :hash WHERE ID = :id AND SENHA = :antiga', { hash: gerarHash(senha), id: usuario.id, antiga: usuario.senha }, { autoCommit: true });
        }
        criarSessao(req, res, { id: usuario.id, nome: usuario.nome, email: usuario.email, perfil: usuario.perfil });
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
        const projeto = req.query.projetoId === undefined ? null : Number(req.query.projetoId);
        if (projeto !== null && (!Number.isSafeInteger(projeto) || projeto <= 0)) return res.status(400).json({ mensagem: 'Projeto inválido.' });
        if (projeto !== null && !res.locals.admin && !res.locals.projetos.includes(projeto)) return res.status(403).json({ mensagem: 'Projeto não vinculado.' });
        conexao = await conectarBanco();
        const filtro = projeto !== null ? "(PERFIL = 'Administrador' OR ID IN (SELECT USUARIO_ID FROM USUARIO_PROJETO WHERE PROJETO_ID = :projeto))" : (res.locals.admin ? "1=1" : `ID IN (SELECT USUARIO_ID FROM USUARIO_PROJETO WHERE ${escopoProjeto(res, "PROJETO_ID")})`);
        const resultado = await conexao.execute(
            `
                SELECT
                    ID AS "id",
                    NOME AS "nome",
                    EMAIL AS "email",
                    PERFIL AS "perfil"
                FROM USUARIOS
                WHERE ${filtro}
                ORDER BY NOME
            `,
            projeto === null ? {} : { projeto },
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
