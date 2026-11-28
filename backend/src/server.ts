
/*
    Projeto Integrador II - Engenharia de Software - 2026
    Arquivo: server.ts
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

const PORT = Number(process.env.PORT) || 3000;

// Caminho da pasta frontend
const frontendPath = path.resolve(process.cwd(), "frontend");

// ============================================================
// CONFIGURAÇÕES
// ============================================================

// API e frontend utilizam a mesma origem.
app.use(express.json());

// Disponibiliza os arquivos HTML, CSS e JavaScript do frontend
app.use(express.static(frontendPath));

// ============================================================
// ROTA PRINCIPAL - ABRE O LOGIN
// ============================================================

app.get("/", (req, res) => {
    return res.sendFile(path.join(frontendPath, "login.html"));
});

// ============================================================
// ROTAS DA API
// ============================================================

app.get("/ambiente", (_req, res) => res.json({ demo: process.argv.includes("--demo") }));
app.use(proteger);
app.post("/logout", encerrarSessao);
app.get("/sessao", (_req, res) => res.json({ usuario: res.locals.usuario }));
app.use(loginRoutes);
app.use(dashboardRoutes);
app.use(demandasRoutes);
app.use(projetosRoutes);
// Respostas consistentes para JSON inválido e falhas não tratadas.
app.use((erro: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) return next(erro);
    console.error(erro);
    const status = erro.status === 400 || erro.status === 413 ? erro.status : 500;
    return res.status(status).json({ mensagem: status === 400 ? "JSON inválido." : status === 413 ? "Requisição muito grande." : "Erro interno do servidor." });
});

// ============================================================
// INICIALIZAÇÃO DO SERVIDOR
// ============================================================

async function iniciarServidor(): Promise<void> {
    try {
        const conexao = await conectarBanco();

        await conexao.close();

        console.log(process.argv.includes("--demo") ? "MODO DEMONSTRAÇÃO: dados fictícios, sem Oracle." : "Teste de conexão com Oracle concluído!");

        app.listen(PORT, process.argv.includes("--demo") ? "127.0.0.1" : (process.env.HOST || "127.0.0.1"), () => {
            console.log(
                `Servidor executando em http://localhost:${PORT}`
            );
            console.log(`Frontend: ${frontendPath}`);
        });

    } catch (erro) {
        console.error(
            "Não foi possível iniciar o servidor ou conectar ao Oracle:",
            erro
        );

        process.exit(1);
    }
}

iniciarServidor();
