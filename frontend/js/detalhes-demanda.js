
/*
    Projeto Integrador II - Engenharia de Software - 2026
    Arquivo: detalhes-demanda.js
    Autor : Gabriel Castro Alves
    Funcionalidade: Visualização do detalhes da demanda
*/



const API = "";

const usuario = obterUsuarioAutenticado();

const id = new URLSearchParams(location.search).get("id");

const $ = (id) => document.getElementById(id);

let demandaAtual = null;

function mensagem(elementoId, texto) {
    const elemento = $(elementoId);

    if (elemento) {
        elemento.textContent = texto;
    }
}

function data(valor) {
    if (!valor) return "Não informado";

    const texto = String(valor);

    if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
        const [ano, mes, dia] = texto.split("-");
        return `${dia}/${mes}/${ano}`;
    }

    const convertida = new Date(valor);

    if (Number.isNaN(convertida.getTime())) {
        return texto;
    }

    return convertida.toLocaleString("pt-BR");
}

function nome(valor) {
    if (typeof valor === "object" && valor !== null) {
        return valor.nome || valor.titulo || valor.id || "Não informado";
    }

    return valor ?? "Não informado";
}

async function requisicao(caminho, opcoes = {}) {
    let resposta;

    try {
        resposta = await apiFetch(`${API}${caminho}`, {
            ...opcoes,
            headers: {
                ...(opcoes.headers || {})
            }
        });
    } catch (erro) {
        throw new Error("Não foi possível conectar à API.");
    }

    const json = await resposta.json().catch(() => ({}));

    if (!resposta.ok) {
        throw new Error(
            json.erro ||
            json.mensagem ||
            `Erro HTTP ${resposta.status}`
        );
    }

    return json;
}

// ============================================================
// CONTROLE DAS OPÇÕES DE STATUS
// ============================================================

function obterTransicoesPermitidas(statusAtual) {
    const perfil = String(usuario.perfil || usuario.PERFIL || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim()
        .toLowerCase();

    const transicoes = {
        "Aberta": ["Em andamento", "Cancelada"],
        "Em andamento": ["Em revisão", "Cancelada"],
        "Em revisão": [
            "Em andamento",
            "Concluída",
            "Cancelada"
        ],
        "Concluída": [],
        "Cancelada": []
    };

    const membro = perfil === "membro" || perfil === "membro da equipe";

    if (membro) {
        if (Number(demandaAtual?.responsavelId) !== Number(usuario.id)) return [];
        const transicoesMembro = {
            "Aberta": ["Em andamento"],
            "Em andamento": ["Em revisão"],
            "Em revisão": [],
            "Concluída": [],
            "Cancelada": []
        };

        return transicoesMembro[statusAtual] || [];
    }

    return transicoes[statusAtual] || [];
}

function configurarAlteracaoStatus(statusAtual) {
    const campo = $("novo-status");
    const botao = $("botao-alterar-status");
    const area = $("area-alterar-status");

    if (!campo || !botao || !area) return;

    campo.replaceChildren();

    const opcaoAtual = document.createElement("option");
    opcaoAtual.value = statusAtual;
    opcaoAtual.textContent = `Status atual: ${statusAtual}`;
    campo.appendChild(opcaoAtual);

    const transicoes = obterTransicoesPermitidas(statusAtual);

    transicoes.forEach(status => {
        const opcao = document.createElement("option");
        opcao.value = status;
        opcao.textContent = status;
        campo.appendChild(opcao);
    });

    const perfil = String(usuario.perfil || usuario.PERFIL || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim()
        .toLowerCase();

    const administradorOuLider =
        perfil === "administrador" ||
        perfil === "lider" ||
        perfil === "lider de projeto";

    if (transicoes.length === 0) {
        area.hidden = true;
        return;
    }

    area.hidden = false;

    if (administradorOuLider) {
        mensagem(
            "mensagem-status",
            "Selecione uma das transições permitidas para esta demanda."
        );
    } else {
        mensagem(
            "mensagem-status",
            "Como membro, você só pode avançar a demanda para Em andamento ou Em revisão."
        );
    }

    botao.disabled = false;
}

// ============================================================
// CARREGAR DEMANDA
// ============================================================

async function carregarDemanda() {
    if (!usuario) {
        window.location.href = "login.html";
        return;
    }

    if (!id || !/^\d+$/.test(id)) {
        mensagem(
            "mensagem-demanda",
            "Selecione uma demanda na listagem."
        );
        return;
    }

    try {
        const resposta = await requisicao(
            `/demandas/${encodeURIComponent(id)}`
        );

        const d = resposta.demanda || resposta;
        demandaAtual = d;

        const campos = {
            titulo: d.titulo,
            descricao: d.descricao,
            tipo: d.tipo,
            projeto: d.projetoNome ||
                d.projeto_nome ||
                nome(d.projeto),
            prioridade: d.prioridade,
            status: d.status,
            responsavel: d.responsavelNome ||
                d.responsavel_nome ||
                nome(d.responsavel),
            prazo: data(
                d.prazo ||
                d.prazoFinalizacao ||
                d.prazo_finalizacao
            ),
            "data-criacao": data(
                d.dataCriacao ||
                d.data_criacao
            ),
            "data-atualizacao": data(
                d.dataAtualizacao ||
                d.data_atualizacao
            )
        };

        Object.entries(campos).forEach(([chave, valor]) => {
            const elemento = $(chave);

            if (elemento) {
                elemento.textContent = valor ?? "Não informado";
            }
        });

        const informacoes = $("informacoes-demanda");

        if (informacoes) {
            informacoes.hidden = false;
        }

        const formularioComentario = $("form-comentario");

        if (formularioComentario) {
            formularioComentario.hidden = false;
        }

        const botaoEditar = $("botao-editar");

        if (botaoEditar) {
            botaoEditar.hidden = !["administrador", "lider", "lider de projeto"].includes(String(usuario.perfil).normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase());
            botaoEditar.href =
                `cadastro-demanda.html?id=${encodeURIComponent(id)}`;
        }

        configurarAlteracaoStatus(d.status);

        mensagem("mensagem-demanda", "");

        await Promise.all([
            carregarComentarios(),
            carregarHistorico()
        ]);

    } catch (erro) {
        console.error("Erro ao carregar demanda:", erro);
        mensagem("mensagem-demanda", erro.message);
    }
}

// ============================================================
// ALTERAR STATUS
// ============================================================

const formularioStatus = $("form-status");

if (formularioStatus) {
    formularioStatus.addEventListener("submit", async (evento) => {
        evento.preventDefault();

        if (!usuario) {
            window.location.href = "login.html";
            return;
        }

        const novoStatus = $("novo-status").value;

        if (!novoStatus || novoStatus === demandaAtual?.status) {
            mensagem(
                "mensagem-status",
                "Selecione um status diferente do atual."
            );
            return;
        }

        const botao = $("botao-alterar-status");

        botao.disabled = true;
        botao.textContent = "Atualizando...";

        try {
            await requisicao(
                `/demandas/${encodeURIComponent(id)}/status`,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        status: novoStatus,
                        usuarioId: usuario.id
                    })
                }
            );

            mensagem(
                "mensagem-status",
                "Status atualizado com sucesso!"
            );

            await carregarDemanda();

        } catch (erro) {
            console.error("Erro ao alterar status:", erro);

            mensagem("mensagem-status", erro.message);

        } finally {
            botao.disabled = false;
            botao.textContent = "Atualizar status";
        }
    });
}

// ============================================================
// COMENTÁRIOS
// ============================================================

async function carregarComentarios() {
    try {
        const resposta = await requisicao(
            `/demandas/${encodeURIComponent(id)}/comentarios`
        );

        const comentarios = Array.isArray(resposta)
            ? resposta
            : resposta.comentarios || [];

        const lista = $("lista-comentarios");

        if (!lista) return;

        lista.replaceChildren();

        if (comentarios.length === 0) {
            lista.textContent = "Nenhum comentário registrado.";
            return;
        }

        comentarios.forEach(comentario => {
            const item = document.createElement("article");
            item.className = "comentario";

            const autor = document.createElement("strong");
            autor.textContent = nome(
                comentario.usuarioNome ||
                comentario.usuario_nome ||
                comentario.usuario
            );

            const quando = document.createElement("small");
            quando.textContent = data(
                comentario.dataHora ||
                comentario.dataCriacao ||
                comentario.data_criacao
            );

            const texto = document.createElement("p");
            texto.textContent = comentario.texto || "";

            item.append(autor, quando, texto);
            lista.appendChild(item);
        });

    } catch (erro) {
        console.error("Erro ao carregar comentários:", erro);
        mensagem("mensagem-comentario", erro.message);
    }
}

// ============================================================
// PUBLICAR COMENTÁRIO
// ============================================================

const formularioComentario = $("form-comentario");

if (formularioComentario) {
    formularioComentario.addEventListener("submit", async (evento) => {
        evento.preventDefault();

        if (!usuario) {
            window.location.href = "login.html";
            return;
        }

        const campoComentario = $("texto-comentario");
        const texto = campoComentario.value.trim();

        if (!texto) {
            mensagem(
                "mensagem-comentario",
                "Digite um comentário antes de publicar."
            );
            return;
        }

        const botao = formularioComentario.querySelector("button");

        if (botao) botao.disabled = true;

        try {
            await requisicao(
                `/demandas/${encodeURIComponent(id)}/comentarios`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        texto,
                        usuarioId: usuario.id
                    })
                }
            );

            campoComentario.value = "";

            mensagem(
                "mensagem-comentario",
                "Comentário publicado com sucesso!"
            );

            await carregarComentarios();

        } catch (erro) {
            mensagem("mensagem-comentario", erro.message);

        } finally {
            if (botao) botao.disabled = false;
        }
    });
}

// ============================================================
// HISTÓRICO
// ============================================================

async function carregarHistorico() {
    try {
        const resposta = await requisicao(
            `/demandas/${encodeURIComponent(id)}/historico`
        );

        const historico = Array.isArray(resposta)
            ? resposta
            : resposta.historico || [];

        const lista = $("lista-historico");

        if (!lista) return;

        lista.replaceChildren();

        if (historico.length === 0) {
            lista.textContent = "Nenhuma alteração registrada.";
            return;
        }

        historico.forEach(alteracao => {
            const item = document.createElement("li");

            const usuarioNome =
                alteracao.usuarioNome ||
                alteracao.usuario_nome ||
                alteracao.usuario ||
                "Usuário não informado";

            const campo = alteracao.campo || "campo";

            const anterior =
                alteracao.valorAnterior ??
                alteracao.valor_anterior ??
                "Não definido";

            const novo =
                alteracao.valorNovo ??
                alteracao.valor_novo ??
                "Não definido";

            item.textContent =
                `${data(
                    alteracao.dataAlteracao ||
                    alteracao.data_alteracao
                )} — ${nome(usuarioNome)} alterou ${campo}: ` +
                `${anterior} → ${novo}`;

            lista.appendChild(item);
        });

    } catch (erro) {
        console.error("Erro ao carregar histórico:", erro);

        const lista = $("lista-historico");

        if (lista) {
            lista.textContent = erro.message;
        }
    }
}

// ============================================================
// INICIAR
// ============================================================

carregarDemanda();
