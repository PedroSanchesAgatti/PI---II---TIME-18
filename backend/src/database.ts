/* PI II - Conexão Oracle configurável.
   Alterações feitas por Hyan Victor, Gabriel Castro e Pedro Henrique. */

import oracledb from "oracledb";
import "dotenv/config";

// Responsável por fornecer a conexão com o banco utilizado pela aplicação.
export async function conectarBanco(): Promise<oracledb.Connection> {

    // Quando o sistema estiver em modo demonstração,
    // utiliza o banco em memória em vez do Oracle.
    if (process.argv.includes('--demo')) {

        const { conectarDemo } = await import('./demo');

        return conectarDemo();
    }

    // Obtém as credenciais configuradas no arquivo .env.
    const user = process.env.ORACLE_USER;
    const password = process.env.ORACLE_PASSWORD;

    // Utiliza a string de conexão configurada ou o valor padrão.
    const connectString =
        process.env.ORACLE_CONNECT_STRING || 'localhost:1521/FREEPDB1';

    // Garante que as credenciais obrigatórias estejam configuradas.
    if (!user || !password) {
        throw new Error(
            'Configure ORACLE_USER e ORACLE_PASSWORD no arquivo .env (veja .env.example).'
        );
    }

    // Cria e retorna a conexão com o banco Oracle.
    return oracledb.getConnection({
        user,
        password,
        connectString
    });
}