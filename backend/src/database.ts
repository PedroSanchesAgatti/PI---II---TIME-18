/* PI II - Conexão Oracle configurável. Alterações feitas por Hyan Victor e Gabriel Castro. */
import oracledb from "oracledb";
import "dotenv/config";

export async function conectarBanco(): Promise<oracledb.Connection> {
    if (process.argv.includes('--demo')) {
        const { conectarDemo } = await import('./demo');
        return conectarDemo();
    }
    const user = process.env.ORACLE_USER;
    const password = process.env.ORACLE_PASSWORD;
    const connectString = process.env.ORACLE_CONNECT_STRING || 'localhost:1521/FREEPDB1';
    if (!user || !password) throw new Error('Configure ORACLE_USER e ORACLE_PASSWORD no arquivo .env (veja .env.example).');
    return oracledb.getConnection({ user, password, connectString });
}

