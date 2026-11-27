
/*
    Projeto Integrador II - Engenharia de Software - 2026
    Arquivo: server.ts
*/

import express from "express";
import cors from "cors";
import "dotenv/config";
import path from "path";
import { fileURLToPath } from "url";

import loginRoutes from "./routes/login.routes";
import dashboardRoutes from "./routes/dashboard.routes";
import demandasRoutes from "./routes/demandas.routes";
import projetosRoutes from "./routes/projetos.routes";
import { conectarBanco } from "./database";

const app = express();

const PORT = Number(process.env.PORT) || 3000;

// Caminho da pasta frontend
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const frontendPath = path.resolve(__dirname, "../../frontend");

// ============================================================
// CONFIGURAÇÕES
// ============================================================

app.use(cors());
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

app.use(loginRoutes);
app.use(dashboardRoutes);
app.use(demandasRoutes);
app.use(projetosRoutes);

// ============================================================
// INICIALIZAÇÃO DO SERVIDOR
// ============================================================

async function iniciarServidor(): Promise<void> {
    try {
        const conexao = await conectarBanco();

        await conexao.close();

        console.log("Teste de conexão com Oracle concluído!");

        app.listen(PORT, () => {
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
