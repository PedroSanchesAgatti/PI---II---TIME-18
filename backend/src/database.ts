import oracledb from "oracledb";

export async function conectarBanco() {
    try {
        const conexao = await oracledb.getConnection({
            user: "APP_DEMANDAS",
            password: "Demanda2026",
            connectString: "localhost:1521/FREEPDB1"
        });

        console.log("Conectado ao Oracle com sucesso!");

        return conexao;

    } catch (erro) {
        console.error("Erro ao conectar ao Oracle:", erro);
        throw erro;
    }
}