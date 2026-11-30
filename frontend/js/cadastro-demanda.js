/*
    Projeto Integrador II - Engenharia de Software - 2026
    Time: 18
    Arquivo: cadastro-demanda.js
    Autora: Júlia Guarnieri
    Funcionalidade: Cadastro e edição de demandas.
*/

console.log("cadastro-demanda.js carregado!");

const API_URL = "";

const usuario = obterUsuarioAutenticado();

if (!usuario) {
    window.location.href = "login.html";
} else {

    const formulario = document.getElementById("form-cadastro-demanda");
    const mensagemCadastro = document.getElementById("mensagem-cadastro");
    const botaoSalvar = document.getElementById("botao-salvar");

    const campoProjeto = document.getElementById("projeto");
    const campoResponsavel = document.getElementById("responsavel");
    const campoStatus = document.getElementById("status");

    const parametros = new URLSearchParams(window.location.search);
    const idDemanda = parametros.get("id");
    const modoEdicao = idDemanda !== null;

    if (
        !formulario ||
        !mensagemCadastro ||
        !botaoSalvar ||
        !campoProjeto ||
        !campoResponsavel
    ) {
        console.error("Elementos do formulário não encontrados.");

    } else {

        botaoSalvar.disabled = true;
        let versaoUsuarios = 0;
        campoProjeto.addEventListener("change", async () => {
            botaoSalvar.disabled = true;
            const versaoEsperada = versaoUsuarios + 1;
            try { await carregarUsuarios(); if (versaoUsuarios === versaoEsperada) botaoSalvar.disabled = false; }
            catch (erro) { mostrarMensagem(erro.message, "erro"); }
        });
        iniciarFormulario();

// ====================================================
// INICIAR FORMULÁRIO
// AUTORIA: Júlia Guarnieri
// ====================================================

        async function iniciarFormulario() {
            try {
                await carregarProjetos();
                if (modoEdicao) {
                    await carregarDemandaParaEdicao();
                    botaoSalvar.textContent = "Atualizar demanda";
                } else { await carregarUsuarios(); }
                botaoSalvar.disabled = false;

            } catch (erro) {
                console.error("Erro ao iniciar formulário:", erro);

                mostrarMensagem(
                    erro.message || "Não foi possível carregar os dados do formulário.",
                    "erro"
                );
            }
        }

// ====================================================
// CARREGAR PROJETOS DO ORACLE
// AUTORIA: Júlia Guarnieri
// ====================================================


        async function carregarProjetos() {
            campoProjeto.innerHTML =
                '<option value="">Carregando projetos...</option>';

            const resposta = await apiFetch(`${API_URL}/projetos`);
            const dados = await resposta.json();

            if (!resposta.ok) {
                throw new Error(
                    dados.mensagem || "Erro ao carregar projetos."
                );
            }

            const projetos = Array.isArray(dados)
                ? dados
                : dados.projetos || [];

            campoProjeto.innerHTML =
                '<option value="">Selecione o projeto</option>';

            const projetosUnicos = new Map();

            projetos.forEach(projeto => {
                const id = projeto.id ?? projeto.ID;
                const nome = projeto.nome ?? projeto.NOME;

                if (id !== undefined && id !== null) {
                    projetosUnicos.set(String(id), {
                        id,
                        nome
                    });
                }
            });

            projetosUnicos.forEach(projeto => {
                const opcao = document.createElement("option");

                opcao.value = String(projeto.id);
                opcao.textContent = projeto.nome;

                campoProjeto.appendChild(opcao);
            });

            if (projetosUnicos.size === 0) {
                throw new Error(
                    "Nenhum projeto foi encontrado no banco de dados."
                );
            }
        }

// ====================================================
// CARREGAR USUÁRIOS DO ORACLE
// AUTORIA: Júlia Guarnieri
// ====================================================

        async function carregarUsuarios() {
            campoResponsavel.innerHTML =
                '<option value="">Não definido</option>';

            const versao = ++versaoUsuarios;
            if (!campoProjeto.value) return;
            const resposta = await apiFetch(`${API_URL}/usuarios?projetoId=${encodeURIComponent(campoProjeto.value)}`);
            const dados = await resposta.json();

            if (!resposta.ok) {
                throw new Error(
                    dados.mensagem || "Erro ao carregar usuários."
                );
            }

            if (versao !== versaoUsuarios) return;
            const usuarios = Array.isArray(dados)
                ? dados
                : dados.usuarios || [];

            const usuariosUnicos = new Map();

            usuarios.forEach(usuarioBanco => {
                const id = usuarioBanco.id ?? usuarioBanco.ID;
                const nome = usuarioBanco.nome ?? usuarioBanco.NOME;

                if (id !== undefined && id !== null) {
                    usuariosUnicos.set(String(id), {
                        id,
                        nome
                    });
                }
            });

            usuariosUnicos.forEach(usuarioBanco => {
                const opcao = document.createElement("option");

                opcao.value = String(usuarioBanco.id);
                opcao.textContent = usuarioBanco.nome;

                campoResponsavel.appendChild(opcao);
            });
        }

// ====================================================
// CARREGAR DEMANDA PARA EDIÇÃO
// AUTORIA: Júlia Guarnieri
// ====================================================

        async function carregarDemandaParaEdicao() {
            const resposta = await apiFetch(
                `${API_URL}/demandas/${idDemanda}`
            );

            const dados = await resposta.json();

            if (!resposta.ok) {
                throw new Error(
                    dados.mensagem || "Não foi possível carregar a demanda."
                );
            }

            const demanda = dados.demanda || dados;

            document.getElementById("titulo").value =
                demanda.titulo ?? demanda.TITULO ?? "";

            document.getElementById("descricao").value =
                demanda.descricao ?? demanda.DESCRICAO ?? "";

            document.getElementById("tipo").value =
                demanda.tipo ?? demanda.TIPO ?? "";

            document.getElementById("prioridade").value =
                demanda.prioridade ?? demanda.PRIORIDADE ?? "";

            const projetoId =
                demanda.projetoId ??
                demanda.projetoid ??
                demanda.projeto_id ??
                demanda.PROJETO_ID;

            campoProjeto.value =
                projetoId !== undefined && projetoId !== null
                    ? String(projetoId)
                    : "";

            const responsavelId =
                demanda.responsavelId ??
                demanda.responsavelid ??
                demanda.responsavel_id ??
                demanda.RESPONSAVEL_ID;

            await carregarUsuarios();
            // Mantém visível uma atribuição antiga, mesmo se o vínculo foi removido.
            if (responsavelId != null && !Array.from(campoResponsavel.options).some(o => o.value === String(responsavelId))) {
                const opcao = new Option(`${demanda.responsavelNome || responsavelId} (sem vínculo atual)`, String(responsavelId));
                campoResponsavel.add(opcao);
            }
            campoResponsavel.value =
                responsavelId !== undefined && responsavelId !== null
                    ? String(responsavelId)
                    : "";

            const statusAtual =
                demanda.status ?? demanda.STATUS ?? "Aberta";

            if (campoStatus) {
                campoStatus.value = statusAtual;
            }

            const prazo =
                demanda.prazo ??
                demanda.prazoFinalizacao ??
                demanda.prazofinalizacao ??
                demanda.prazo_finalizacao ??
                demanda.PRAZO_FINALIZACAO;

            document.getElementById("prazo").value =
                prazo ? String(prazo).substring(0, 10) : "";

            const tituloPagina =
                document.getElementById("titulo-pagina");

            if (tituloPagina) {
                tituloPagina.textContent = "Editar Demanda";
            }

            console.log(
                "Demanda carregada para edição:",
                demanda
            );

            if (!campoProjeto.value) {
                mostrarMensagem(
                    "Não foi possível identificar o projeto desta demanda.",
                    "erro"
                );
            }
        }

// ====================================================
// CADASTRAR OU ATUALIZAR DEMANDA
// AUTORIA: Júlia Guarnieri
// ====================================================

        formulario.addEventListener("submit", async function (event) {
            event.preventDefault();

            const titulo =
                document.getElementById("titulo").value.trim();

            const descricao =
                document.getElementById("descricao").value.trim();

            const tipo =
                document.getElementById("tipo").value;

            const prioridade =
                document.getElementById("prioridade").value;

            const projeto =
                campoProjeto.value;

            const responsavel =
                campoResponsavel.value;

            const prazo =
                document.getElementById("prazo").value;

            // Mantém o status atual ao editar.
            // No cadastro, toda demanda começa Aberta.
            const status = modoEdicao && campoStatus
                ? campoStatus.value
                : "Aberta";

            if (
                !titulo ||
                !descricao ||
                !tipo ||
                !prioridade ||
                !projeto ||
                !status
            ) {
                mostrarMensagem(
                    "Preencha todos os campos obrigatórios.",
                    "erro"
                );
                return;
            }

            const usuarioId = Number(usuario.id);

            if (!Number.isInteger(usuarioId) || usuarioId <= 0) {
                mostrarMensagem(
                    "Não foi possível identificar o usuário logado. Faça login novamente.",
                    "erro"
                );
                return;
            }

            const demanda = {
                titulo,
                descricao,
                tipo,
                prioridade,
                status,
                projetoId: Number(projeto),
                responsavelId: responsavel
                    ? Number(responsavel)
                    : null,
                prazo: prazo || null,
                usuarioId
            };

            if (new TextEncoder().encode(titulo).length > 150 || new TextEncoder().encode(descricao).length > 2000) {
                mostrarMensagem("Título até 150 bytes; descrição até 2000 bytes.", "erro"); return;
            }
            botaoSalvar.disabled = true;

            botaoSalvar.textContent = modoEdicao
                ? "Atualizando..."
                : "Salvando...";

            try {
                const url = modoEdicao
                    ? `${API_URL}/demandas/${idDemanda}`
                    : `${API_URL}/demandas`;

                const resposta = await apiFetch(url, {
                    method: modoEdicao ? "PUT" : "POST",

                    headers: {
                        "Content-Type": "application/json"
                    },

                    body: JSON.stringify(demanda)
                });

                const dados = await resposta.json();

                if (!resposta.ok) {
                    mostrarMensagem(
                        dados.mensagem ||
                        "Não foi possível salvar a demanda.",
                        "erro"
                    );

                    return;
                }

                mostrarMensagem(
                    modoEdicao
                        ? "Demanda atualizada com sucesso!"
                        : "Demanda cadastrada com sucesso!",
                    "sucesso"
                );

                setTimeout(() => {
                    window.location.href = "demandas.html";
                }, 1000);

            } catch (erro) {
                console.error("Erro ao salvar demanda:", erro);

                mostrarMensagem(
                    "Não foi possível conectar com o servidor.",
                    "erro"
                );

            } finally {
                botaoSalvar.disabled = false;

                botaoSalvar.textContent = modoEdicao
                    ? "Atualizar demanda"
                    : "Salvar demanda";
            }
        });
    }
}

// ============================================================
// EXIBIR MENSAGENS
// AUTORIA: Júlia Guarnieri
// ============================================================

function mostrarMensagem(texto, tipo) {
    const mensagem =
        document.getElementById("mensagem-cadastro");

    if (!mensagem) {
        return;
    }

    mensagem.hidden = false;
    mensagem.textContent = texto;

    mensagem.style.color =
        tipo === "sucesso" ? "green" : "red";
}
