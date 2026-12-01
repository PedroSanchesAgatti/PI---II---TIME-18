/*
    Arquivo: auth.js
    Responsável: Pedro Henrique Sanches
*/

// Recupera os dados do usuário autenticado armazenados na sessão.
function obterUsuarioAutenticado() {

    const usuarioSalvo = sessionStorage.getItem(
        "usuarioAutenticado"
    );

    // Caso não exista usuário autenticado,
    // redireciona para a tela de login.
    if (!usuarioSalvo) {
        window.location.href = "login.html";
        return null;
    }
// os objetos do Storage são textos, então converte para json para mandar pro js
    try {

        // Converte os dados armazenados em objeto JavaScript.
        return JSON.parse(usuarioSalvo);

    } catch (erro) {

        // Remove dados inválidos da sessão.
        sessionStorage.removeItem(
            "usuarioAutenticado"
        );

        // Força um novo login.
        window.location.href = "login.html";
        return null;
    }
}

// Recupera o token armazenado na sessão.
function obterToken() {
    return sessionStorage.getItem("token");
}

// Realiza o logout do usuário.
async function sairDoSistema() {

    try {

        await apiFetch("/logout", {
            method: "POST"
        });

    } catch (erro) {

        console.error(erro);
    }

    // Remove os dados da sessão local.
    sessionStorage.removeItem(
        "usuarioAutenticado"
    );

    sessionStorage.removeItem("token");

    // Redireciona para a tela de login.
    window.location.href = "login.html";
}

// Oculta atalhos de cadastro para membros.
// A API também realiza essa validação no backend.
document.addEventListener('DOMContentLoaded', () => {

    const usuario = obterUsuarioAutenticado();

    if (!usuario) return;

    // Normaliza o perfil para facilitar a comparação.
    const perfil = String(usuario.perfil)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();

    // Usuários membros não podem cadastrar demandas.
    if (
        perfil === 'membro' ||
        perfil === 'membro da equipe'
    ) {

        document
            .querySelectorAll('a[href="cadastro-demanda.html"]')
            .forEach(a => a.hidden = true);

        // Impede o acesso direto à tela de cadastro.
        if (
            location.pathname.endsWith(
                '/cadastro-demanda.html'
            )
        ) {
            location.replace('demandas.html');
        }
    }
});

// Exibe um aviso visual quando o sistema estiver
// funcionando em modo de demonstração.
fetch('/ambiente')
    .then(r => r.json())
    .then(a => {

        if (!a.demo) return;

        const aviso = document.createElement('div');

        aviso.textContent =
            'MODO DEMONSTRAÇÃO — dados fictícios, sem conexão com o Oracle';

        aviso.setAttribute('role', 'status');

        aviso.style.cssText =
            'padding:10px;text-align:center;background:#fff2c6;color:#553600;font-weight:bold;';

        document.body.prepend(aviso);
    })
    .catch(() => {});

// Centraliza as chamadas da aplicação para a API,
// tratando sessão expirada e troca de usuário.
async function apiFetch(url, opcoes = {}) {

    const usuario = obterUsuarioAutenticado();

    // Garante que exista um usuário válido armazenado na sessão.
    if (
        !usuario ||
        !Number.isSafeInteger(Number(usuario.id)) ||
        Number(usuario.id) <= 0
    ) {

        sessionStorage.removeItem(
            "usuarioAutenticado"
        );

        location.replace("login.html");

        throw new Error(
            "Faça login novamente."
        );
    }

    const headers = new Headers(
        opcoes.headers || {}
    );

    // Informa ao servidor qual usuário a aba espera utilizar.
    headers.set(
        "X-Usuario-Esperado",
        String(usuario.id)
    );

    const resposta = await fetch(url, {
        ...opcoes,
        headers,
        cache: "no-store",
        credentials: "same-origin"
    });

    // Verifica se a sessão foi alterada por outra aba.
    const sessaoTrocada =
        resposta.status === 409 &&
        (
            await resposta
                .clone()
                .json()
                .catch(() => ({}))
        ).codigo === "SESSAO_TROCADA";

    // Trata sessão expirada ou troca de usuário.
    if (
        resposta.status === 401 ||
        sessaoTrocada
    ) {

        sessionStorage.removeItem(
            "usuarioAutenticado"
        );

        sessionStorage.removeItem(
            "token"
        );

        if (sessaoTrocada) {
            alert(
                "A conta mudou em outra aba. Faça login novamente."
            );
        }

        location.replace("login.html");

        throw new Error(
            "Sessão expirada ou alterada. Faça login novamente."
        );
    }

    return resposta;
}