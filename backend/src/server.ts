/*
    Projeto Integrador II - Engenharia de Software - 2026
    Arquivo: server.ts
    Alterações feitas por Hyan Victor,Gabriel Castro, Pedro Henrique, Júlia Guarnieri e Larissa Quito. 
*/

import express from "express";
import "dotenv/config";
import path from "path";
import { proteger, encerrarSessao } from "./acesso";

import loginRoutes from "./routes/login.routes";
import dashboardRoutes from "./routes/dashboard.routes";
import demandasRoutes from "./routes/demandas.routes";
import projetosRoutes from "./routes/projetos.routes";
import { conectarBanco } from "./database";

const app = express();

// Porta utilizada pelo servidor.
const PORT = Number(process.env.PORT) || 3000;

// Caminho da pasta onde estão os arquivos do frontend.
const frontendPath = path.resolve(process.cwd(), "frontend");

// ============================================================
// CONFIGURAÇÕES
// ============================================================

// Permite que a aplicação receba requisições JSON.
app.use(express.json());

// Disponibiliza os arquivos estáticos do frontend
// como HTML, CSS, imagens e JavaScript.
app.use(express.static(frontendPath));

// ============================================================
// ROTA PRINCIPAL - ABRE O LOGIN
// ============================================================

// Ao acessar a raiz da aplicação, o usuário é direcionado
// para a tela de login.
app.get("/", (req, res) => {
    return res.sendFile(path.join(frontendPath, "login.html"));
});

// ============================================================
// ROTAS DA API
// ============================================================

// Informa se a aplicação está executando em modo demonstração.
app.get("/ambiente", (_req, res) =>
    res.json({
        demo: process.argv.includes("--demo")
    })
);

// Middleware responsável por validar autenticação e permissões.
app.use(proteger);

// Endpoint para encerramento da sessão.
app.post("/logout", encerrarSessao);

// Retorna os dados do usuário autenticado.
app.get("/sessao", (_req, res) =>
    res.json({
        usuario: res.locals.usuario
    })
);

// Registro das rotas da aplicação.
app.use(loginRoutes);
app.use(dashboardRoutes);
app.use(demandasRoutes);
app.use(projetosRoutes);

// Tratamento global de erros.
// Mantém respostas padronizadas para entrada inválida
// e falhas não tratadas pelo sistema.
app.use((
    erro: any,
    _req: express.Request,
    res: express.Response,
    next: express.NextFunction
) => {

    if (res.headersSent) {
        return next(erro);
    }

    console.error(erro);

    const status =
        erro.status === 400 || erro.status === 413
            ? erro.status
            : 500;

    return res.status(status).json({
        mensagem:
            status === 400
                ? "JSON inválido."
                : status === 413
                ? "Requisição muito grande."
                : "Erro interno do servidor."
    });
});

// ============================================================
// INICIALIZAÇÃO DO SERVIDOR
// ============================================================

// Inicializa a aplicação e valida a conexão com o banco.
async function iniciarServidor(): Promise<void> {

    try {

        // Testa a conexão antes de disponibilizar o sistema.
        const conexao = await conectarBanco();

        await conexao.close();

        console.log(
            process.argv.includes("--demo")
                ? "MODO DEMONSTRAÇÃO: dados fictícios, sem Oracle."
                : "Teste de conexão com Oracle concluído!"
        );

        // Inicia o servidor HTTP.
        app.listen(
            PORT,
            process.argv.includes("--demo")
                ? "127.0.0.1"
                : (process.env.HOST || "127.0.0.1"),
            () => {

                console.log(
                    `Servidor executando em http://localhost:${PORT}`
                );

                console.log(
                    `Frontend: ${frontendPath}`
                );
            }
        );

    } catch (erro) {

        // Registra falhas relacionadas à inicialização
        // ou à conexão com o banco de dados.
        console.error(
            "Não foi possível iniciar o servidor ou conectar ao Oracle:",
            erro
        );

        process.exit(1);
    }
}

// Inicializa a aplicação.
iniciarServidor();
