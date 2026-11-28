
/*
    AUTORIA: Pedro Henrique Sanches
    CONTRIBUIÇÃO: Gabriel Castro
    Arquivo: login.js
    Projeto Integrador II - Engenharia de Software - 2026
*/

console.log("login.js carregado!");

const API_URL = "";

// ELEMENTOS DO FORMULÁRIO

const formulario = document.querySelector("#login-form");
const campoSenha = document.querySelector("#password");
const campoEmail = document.querySelector("#email");
const mensagemLogin = document.querySelector("#mensagem-login");
const botaoEntrar = document.querySelector("#botao-entrar");

const botaoMostrarSenha = document.querySelector("#mostrarSenha");
const contadorSenha = document.querySelector("#contadorSenha");
const forcaSenha = document.querySelector("#forcaSenha");

// REQUISITOS DA SENHA

const requisitos = {
    tamanho: document.getElementById("req-tamanho"),
    maiuscula: document.getElementById("req-maiuscula"),
    minuscula: document.getElementById("req-minuscula"),
    numero: document.getElementById("req-numero"),
    especial: document.getElementById("req-especial")
};

// VERIFICAR SE OS ELEMENTOS EXISTEM

if (!formulario || !campoSenha || !campoEmail ||
    !mensagemLogin || !botaoEntrar) {

    console.error("Elementos do formulário de login não encontrados.");

} else {

    // Permite autenticar novamente após expiração ou reinício do servidor.
    sessionStorage.removeItem("usuarioAutenticado");

    // ENVIO DO LOGIN

    formulario.addEventListener("submit", async function (evento) {
        evento.preventDefault();

        limparErros();

        const email = campoEmail.value.trim();
        const senha = campoSenha.value;

        let valido = true;

        // VALIDAR E-MAIL

        if (email.length === 0) {
            campoEmail.setCustomValidity("Informe o e-mail.");
            campoEmail.classList.add("invalido");
            valido = false;

        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            campoEmail.setCustomValidity("Informe um e-mail válido.");
            campoEmail.classList.add("invalido");
            valido = false;
        }

        // VALIDAR SENHA

        if (senha.length === 0) {
            campoSenha.setCustomValidity("Informe a senha.");
            campoSenha.classList.add("invalido");
            valido = false;
        }

        if (!valido) {
            if (!campoEmail.checkValidity()) {
                campoEmail.reportValidity();
            } else {
                campoSenha.reportValidity();
            }

            return;
        }

        mensagemLogin.hidden = true;

        botaoEntrar.disabled = true;
        botaoEntrar.textContent = "Entrando...";

        try {
            const resposta = await fetch(`${API_URL}/login`, {
                method: "POST",

                headers: {
                    "Content-Type": "application/json",
                    "Accept": "application/json"
                },

                body: JSON.stringify({
                    email,
                    senha
                })
            });

            const dados = await resposta.json().catch(() => ({}));

            if (!resposta.ok) {
                mensagemLogin.textContent =
                    dados.mensagem ||
                    dados.message ||
                    "E-mail ou senha incorretos.";

                mensagemLogin.hidden = false;
                return;
            }

            if (!dados.usuario || !dados.usuario.id) {
                throw new Error(
                    "O servidor não retornou os dados do usuário."
                );
            }

            // SALVAR USUÁRIO AUTENTICADO

            sessionStorage.setItem(
                "usuarioAutenticado",
                JSON.stringify(dados.usuario)
            );

            console.log("Login realizado com sucesso.");

            // IR PARA O DASHBOARD

            window.location.href = "dashboard.html";

        } catch (erro) {
            console.error("Erro ao fazer login:", erro);

            mensagemLogin.textContent =
                erro.message ||
                "Não foi possível conectar ao servidor.";

            mensagemLogin.hidden = false;

        } finally {
            botaoEntrar.disabled = false;
            botaoEntrar.textContent = "Entrar";
        }
    });

    // LIMPAR ERRO DO E-MAIL AO DIGITAR

    campoEmail.addEventListener("input", function () {
        campoEmail.setCustomValidity("");
        campoEmail.classList.remove("invalido");
    });

    // LIMPAR ERRO DA SENHA AO DIGITAR

    campoSenha.addEventListener("input", function () {
        campoSenha.setCustomValidity("");
        campoSenha.classList.remove("invalido");

        validarSenha();
    });
}

// LIMPAR ERROS

function limparErros() {
    campoSenha.setCustomValidity("");
    campoEmail.setCustomValidity("");

    campoSenha.classList.remove("invalido");
    campoEmail.classList.remove("invalido");
}

// ATUALIZAR REQUISITOS DA SENHA

function atualizarRequisito(elemento, valido) {
    if (!elemento) return;

    elemento.classList.remove("valido", "invalido");

    elemento.classList.add(
        valido ? "valido" : "invalido"
    );

    const icone = elemento.querySelector("span");

    if (icone) {
        icone.textContent = valido ? "✓" : "✕";
    }
}

// VALIDAR FORÇA DA SENHA

function validarSenha() {
    if (!campoSenha) return false;

    const senha = campoSenha.value;

    const validacoes = {
        tamanho: senha.length >= 8,
        maiuscula: /[A-Z]/.test(senha),
        minuscula: /[a-z]/.test(senha),
        numero: /[0-9]/.test(senha),
        especial: /[^A-Za-z0-9]/.test(senha)
    };

    let quantidadeValidos = 0;

    for (const requisito in validacoes) {
        const valido = validacoes[requisito];

        atualizarRequisito(
            requisitos[requisito],
            valido
        );

        if (valido) {
            quantidadeValidos++;
        }
    }

    // CONTADOR

    if (contadorSenha) {
        contadorSenha.textContent =
            `${senha.length}/64 caracteres`;
    }

    // FORÇA DA SENHA

    if (forcaSenha) {
        if (senha.length === 0) {
            forcaSenha.textContent = "Força da senha: -";
            forcaSenha.style.color = "";

        } else if (quantidadeValidos <= 2) {
            forcaSenha.textContent = "Força da senha: Fraca";
            forcaSenha.style.color = "#dc2626";

        } else if (quantidadeValidos < 5) {
            forcaSenha.textContent = "Força da senha: Média";
            forcaSenha.style.color = "#d97706";

        } else {
            forcaSenha.textContent = "Força da senha: Forte";
            forcaSenha.style.color = "#15803d";
        }
    }

    // A força é apenas informativa no login.
    return quantidadeValidos === 5 && senha.length <= 64;
}

// MOSTRAR / OCULTAR SENHA

if (botaoMostrarSenha && campoSenha) {
    botaoMostrarSenha.addEventListener("click", function () {
        if (campoSenha.type === "password") {
            campoSenha.type = "text";
            botaoMostrarSenha.textContent = "Ocultar senha";

            botaoMostrarSenha.setAttribute(
                "aria-pressed",
                "true"
            );

        } else {
            campoSenha.type = "password";
            botaoMostrarSenha.textContent = "Mostrar senha";

            botaoMostrarSenha.setAttribute(
                "aria-pressed",
                "false"
            );
        }
    });
}

// INICIALIZAÇÃO

validarSenha();

// Identifica de forma visível os dados de demonstração.
fetch('/ambiente').then(r => r.json()).then(a => {
    if (!a.demo) return;
    const aviso = document.createElement('div');
    aviso.textContent = 'MODO DEMONSTRAÇÃO — dados fictícios, sem conexão com o Oracle';
    aviso.setAttribute('role', 'status');
    aviso.style.cssText = 'padding:10px;text-align:center;background:#fff2c6;color:#553600;font-weight:bold;';
    document.body.prepend(aviso);
}).catch(() => {});
