/*
    Arquivo: auth.js
    Responsável: Pedro Henrique Sanches
*/

function obterUsuarioAutenticado() {
    const usuarioSalvo = sessionStorage.getItem(
        "usuarioAutenticado"
    );

    if (!usuarioSalvo) {
        window.location.href = "login.html";
        return null;
    }

    try {
        return JSON.parse(usuarioSalvo);
    } catch (erro) {
        sessionStorage.removeItem(
            "usuarioAutenticado"
        );

        window.location.href = "login.html";
        return null;
    }
}

function obterToken() {
    return sessionStorage.getItem("token");
}

async function sairDoSistema() {
    try { await apiFetch("/logout", { method: "POST" }); } catch (erro) { console.error(erro); }    
    sessionStorage.removeItem(
        "usuarioAutenticado"
    );

    sessionStorage.removeItem("token");

    window.location.href = "login.html";
}

// Oculta atalhos de cadastro para membros; a API também verifica permissões.
document.addEventListener('DOMContentLoaded', () => {
    const usuario = obterUsuarioAutenticado();
    if (!usuario) return;
    const perfil = String(usuario.perfil).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    if (perfil === 'membro' || perfil === 'membro da equipe') {
        document.querySelectorAll('a[href="cadastro-demanda.html"]').forEach(a => a.hidden = true);
        if (location.pathname.endsWith('/cadastro-demanda.html')) location.replace('demandas.html');
    }
});

// Identifica de forma visível os dados de demonstração.
fetch('/ambiente').then(r => r.json()).then(a => {
    if (!a.demo) return;
    const aviso = document.createElement('div');
    aviso.textContent = 'MODO DEMONSTRAÇÃO — dados fictícios, sem conexão com o Oracle';
    aviso.setAttribute('role', 'status');
    aviso.style.cssText = 'padding:10px;text-align:center;background:#fff2c6;color:#553600;font-weight:bold;';
    document.body.prepend(aviso);
}).catch(() => {});

// Todas as telas tratam sessão expirada sem permanecer em uma tela inválida.
async function apiFetch(url, opcoes = {}) {
    const usuario = obterUsuarioAutenticado();

    if (!usuario || !Number.isSafeInteger(Number(usuario.id)) || Number(usuario.id) <= 0) {
        sessionStorage.removeItem("usuarioAutenticado");
        location.replace("login.html");
        throw new Error("Faça login novamente.");
    }

    const headers = new Headers(opcoes.headers || {});

    headers.set("X-Usuario-Esperado", String(usuario.id));

    const resposta = await fetch(url, {
        ...opcoes,
        headers,
        cache: "no-store",
        credentials: "same-origin"
    });

    const sessaoTrocada = resposta.status === 409 &&
        (await resposta.clone().json().catch(() => ({}))).codigo === "SESSAO_TROCADA";

    if (resposta.status === 401 || sessaoTrocada) {
        sessionStorage.removeItem("usuarioAutenticado");
        sessionStorage.removeItem("token");

        if (sessaoTrocada) {
            alert("A conta mudou em outra aba. Faça login novamente.");
        }

        location.replace("login.html");

        throw new Error("Sessão expirada ou alterada. Faça login novamente.");
    }

    return resposta;
}
