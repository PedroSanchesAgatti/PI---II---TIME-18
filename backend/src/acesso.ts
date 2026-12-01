/* PI II - Controle de sessão e permissões. */
/*Alterações feitas por Hyan Victor,Gabriel Castro e Pedro Henrique. */
import { randomBytes } from 'crypto';
import { Request, Response, NextFunction } from 'express';
import oracledb from 'oracledb';
import { conectarBanco } from './database';

// Estrutura utilizada para representar o usuário autenticado.
type Usuario = { id: number; nome: string; email: string; perfil: string };

// Armazena as sessões ativas em memória.
const sessoes = new Map<string, { usuario: Usuario; expira: number }>();

// Normaliza o perfil para facilitar comparações,
// removendo acentos e diferenças de maiúsculas/minúsculas.
export function perfilNormalizado(perfil: string) {
    return String(perfil || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}

// Recupera o token de sessão presente no cookie.
function token(req: Request) {
    return req.headers.cookie?.match(/(?:^|;\s*)pi2_sessao=([a-f0-9]{64})(?:;|$)/)?.[1];
}

// Cria uma nova sessão após o login do usuário.
export function criarSessao(req: Request, res: Response, usuario: Usuario) {

    // Remove uma sessão anterior, se existir.
    const anterior = token(req);
    if (anterior) sessoes.delete(anterior);

    // Limpa sessões expiradas.
    for (const [chave, sessao] of sessoes) {
        if (sessao.expira < Date.now()) {
            sessoes.delete(chave);
        }
    }

    // Gera uma chave aleatória para identificar a sessão.
    const chave = randomBytes(32).toString('hex');

    // Mantém a sessão válida por 8 horas.
    sessoes.set(chave, {
        usuario,
        expira: Date.now() + 8 * 60 * 60 * 1000
    });

    // Envia o cookie para o navegador.
    res.cookie('pi2_sessao', chave, {
        httpOnly: true,
        sameSite: 'strict',
        secure: process.env.COOKIE_SECURE === 'true',
        maxAge: 8 * 60 * 60 * 1000,
        path: '/'
    });
}

// Encerra a sessão atual.
export function encerrarSessao(req: Request, res: Response) {

    const chave = token(req);

    if (chave) {
        sessoes.delete(chave);
    }

    // Remove o cookie da sessão.
    res.clearCookie('pi2_sessao', {
        path: '/',
        httpOnly: true,
        sameSite: 'strict',
        secure: process.env.COOKIE_SECURE === 'true'
    });

    return res.json({
        mensagem: 'Sessão encerrada.'
    });
}

// Monta a restrição de acesso aos projetos do usuário.
export function escopoProjeto(res: Response, coluna: string): string {

    // Administradores têm acesso sem restrições.
    if (res.locals.admin) return '1=1';

    const ids: number[] = res.locals.projetos || [];

    return ids.length
        ? `${coluna} IN (${ids.join(',')})`
        : '1=0';
}

// Middleware responsável por autenticação e controle de permissões.
export async function proteger(req: Request, res: Response, next: NextFunction) {

    // Normaliza o caminho da requisição.
    const caminho = req.path.toLowerCase().replace(/\/+$/, '') || '/';

    // Permite acesso ao endpoint de login.
    if (caminho === '/login' && req.method === 'POST') return next();

    // Ignora rotas que não precisam de autenticação.
    if (!/^\/(dashboard|demandas|projetos|usuarios|logout|sessao)(\/|$)/.test(caminho)) return next();

    // Recupera a sessão associada ao cookie.
    const chave = token(req);
    const sessao = chave && sessoes.get(chave);

    // Verifica se a sessão existe e ainda é válida.
    if (!sessao || sessao.expira < Date.now()) {
        return res.status(401).json({
            mensagem: 'Faça login novamente.'
        });
    }

    const usuario = sessao.usuario;

    // Verifica se houve troca de usuário em outra aba.
    const usuarioDaAba = req.get('X-Usuario-Esperado');

    if (usuarioDaAba !== undefined && usuarioDaAba !== String(usuario.id)) {
        return res.status(409).json({
            codigo: 'SESSAO_TROCADA',
            mensagem: 'A conta mudou em outra aba. Faça login novamente.'
        });
    }

    // Determina as permissões conforme o perfil.
    const perfil = perfilNormalizado(usuario.perfil);

    const admin = perfil === 'administrador';
    const lider = ['lider', 'lider de projeto'].includes(perfil);
    const membro = ['membro', 'membro da equipe'].includes(perfil);

    // Bloqueia perfis não reconhecidos.
    if (!admin && !lider && !membro) {
        return res.status(403).json({
            mensagem: 'Perfil sem permissão.'
        });
    }

    // Disponibiliza informações para uso nas rotas.
    res.locals.usuario = usuario;
    res.locals.admin = admin;
    res.locals.membro = membro;
    res.locals.projetos = [];

    // Evita cache de páginas autenticadas.
    res.setHeader('Cache-Control', 'no-store');

    // Não confiar em IDs enviados pelo navegador.
    if (
        ['POST','PUT','PATCH'].includes(req.method) &&
        caminho !== '/logout' &&
        (
            !req.body ||
            typeof req.body !== 'object' ||
            Array.isArray(req.body)
        )
    ) {
        return res.status(400).json({
            mensagem: 'Envie um objeto JSON válido.'
        });
    }

    // Garante que o usuário da operação seja o autenticado.
    if (req.body && typeof req.body === 'object') {
        req.body.usuarioId = usuario.id;
    }

    // Logout e consulta de sessão não exigem validações extras.
    if (caminho === '/logout' || caminho === '/sessao') {
        return next();
    }

    let conexao: oracledb.Connection | undefined;

    try {

        // Carrega a lista de projetos vinculados ao usuário.
        if (!admin) {

            conexao = await conectarBanco();

            const vinculos = await conexao.execute(
                'SELECT PROJETO_ID AS "id" FROM USUARIO_PROJETO WHERE USUARIO_ID = :id',
                { id: usuario.id },
                { outFormat: oracledb.OUT_FORMAT_OBJECT }
            );

            res.locals.projetos = (vinculos.rows as any[] || [])
                .map(v => Number(v.id))
                .filter(v => Number.isSafeInteger(v) && v > 0);
        }

        // Regras para criação e edição de demandas.
        if (
            caminho === '/demandas' && req.method === 'POST' ||
            /^\/demandas\/\d+$/.test(caminho) && req.method === 'PUT'
        ) {

            // Membros não podem criar ou editar demandas.
            if (membro) {
                return res.status(403).json({
                    mensagem: 'Seu perfil não pode cadastrar ou editar demandas.'
                });
            }

            // Verifica se o projeto informado pertence ao usuário.
            if (
                !admin &&
                !res.locals.projetos.includes(Number(req.body?.projetoId))
            ) {
                return res.status(403).json({
                    mensagem: 'Projeto não vinculado ao usuário.'
                });
            }
        }

        // Identifica rotas que acessam uma demanda específica.
        const detalhe = caminho.match(/^\/demandas\/([^/]+)(?:\/|$)/);

        // Valida o identificador recebido.
        if (detalhe && !/^\d+$/.test(detalhe[1])) {
            return res.status(400).json({
                mensagem: "ID inválido."
            });
        }

        // Regras adicionais para acesso a demandas específicas.
        if (detalhe && !admin) {

            const resultado = await conexao!.execute(
                'SELECT PROJETO_ID AS "projetoId", RESPONSAVEL_ID AS "responsavelId" FROM DEMANDAS WHERE ID = :id',
                { id: Number(detalhe[1]) },
                { outFormat: oracledb.OUT_FORMAT_OBJECT }
            );

            const demanda = (resultado.rows as any[])?.[0];

            // Verifica se a demanda existe.
            if (!demanda) {
                return res.status(404).json({
                    mensagem: 'Demanda não encontrada.'
                });
            }

            // Garante que a demanda pertença a um projeto permitido.
            if (!res.locals.projetos.includes(Number(demanda.projetoId))) {
                return res.status(403).json({
                    mensagem: 'Demanda de projeto não vinculado.'
                });
            }

            // Membros possuem permissão limitada para alterações.
            if (
                membro &&
                (
                    ['PUT','DELETE'].includes(req.method) ||
                    req.method === 'PATCH' &&
                    Number(demanda.responsavelId) !== usuario.id
                )
            ) {
                return res.status(403).json({
                    mensagem: 'Seu perfil não pode realizar esta alteração.'
                });
            }
        }

    } catch (erro) {

        // Registra falhas durante as verificações de permissão.
        console.error('Erro ao verificar permissões:', erro);

        return res.status(500).json({
            mensagem: 'Não foi possível verificar permissões.'
        });

    } finally {

        // Fecha a conexão com o banco.
        if (conexao) await conexao.close();
    }

    // Permite que a requisição continue.
    return next();
}