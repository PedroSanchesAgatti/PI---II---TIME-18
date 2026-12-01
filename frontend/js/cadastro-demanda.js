
/*
    Projeto Integrador II - Engenharia de Software - 2026
    Time: 18
    Arquivo: cadastro-demanda.js
    Autora: Júlia Guarnieri
    Funcionalidade: Cadastro e edição de demandas.
*/

// Informa no console que o arquivo JavaScript foi carregado.
console.log("cadastro-demanda.js carregado!");

// Define a URL base utilizada nas requisições para a API.
const API_URL = "";

// Recupera os dados do usuário que está autenticado no sistema.
const usuario = obterUsuarioAutenticado();

// Verifica se existe um usuário autenticado.
if (!usuario) {

    // Se não houver usuário logado, redireciona para a tela de login.
    window.location.href = "login.html";

} else {

    // Seleciona os elementos HTML do formulário pelo ID.
    const formulario = document.getElementById("form-cadastro-demanda");
    const mensagemCadastro = document.getElementById("mensagem-cadastro");
    const botaoSalvar = document.getElementById("botao-salvar");

    const campoProjeto = document.getElementById("projeto");
    const campoResponsavel = document.getElementById("responsavel");
    const campoStatus = document.getElementById("status");

    // Recupera os parâmetros existentes na URL.
    const parametros = new URLSearchParams(window.location.search);

    // Busca o parâmetro "id" da URL, que identifica uma demanda.
    const idDemanda = parametros.get("id");

    // Se existir um ID na URL, o formulário estará no modo de edição.
    const modoEdicao = idDemanda !== null;

    // Verifica se os principais elementos do formulário foram encontrados.
    if (
        !formulario ||
        !mensagemCadastro ||
        !botaoSalvar ||
        !campoProjeto ||
        !campoResponsavel
    ) {
        console.error("Elementos do formulário não encontrados.");

    } else {

        // Desabilita o botão inicialmente para evitar salvar antes de carregar os dados.
        botaoSalvar.disabled = true;

        // Controla as versões das consultas de usuários para evitar respostas antigas.
        let versaoUsuarios = 0;

        // Executa uma ação quando o projeto selecionado é alterado.
        campoProjeto.addEventListener("change", async () => {

            // Desabilita o botão enquanto os usuários do novo projeto são carregados.
            botaoSalvar.disabled = true;

            // Guarda qual versão da consulta deverá terminar.
            const versaoEsperada = versaoUsuarios + 1;

            try {
                // Carrega os usuários vinculados ao projeto selecionado.
                await carregarUsuarios();

                // Só habilita o botão se a consulta mais recente tiver sido concluída.
                if (versaoUsuarios === versaoEsperada) {
                    botaoSalvar.disabled = false;
                }

            } catch (erro) {
                // Exibe uma mensagem caso ocorra algum erro ao carregar os usuários.
                mostrarMensagem(erro.message, "erro");
            }
        });

        // Inicia o carregamento das informações necessárias para o formulário.
        iniciarFormulario();


// ====================================================
// INICIAR FORMULÁRIO
// AUTORIA: Júlia Guarnieri
// ====================================================

        async function iniciarFormulario() {
            try {

                // Primeiro carrega os projetos disponíveis no banco.
                await carregarProjetos();

                // Verifica se o formulário está sendo utilizado para editar uma demanda.
                if (modoEdicao) {

                    // Busca os dados da demanda e preenche os campos.
                    await carregarDemandaParaEdicao();

                    // Altera o texto do botão para indicar uma atualização.
                    botaoSalvar.textContent = "Atualizar demanda";

                } else {

                    // Se for um novo cadastro, carrega os usuários do projeto selecionado.
                    await carregarUsuarios();
                }

                // Habilita o botão depois que os dados necessários forem carregados.
                botaoSalvar.disabled = false;

            } catch (erro) {

                // Exibe no console os detalhes do erro ocorrido durante a inicialização.
                console.error("Erro ao iniciar formulário:", erro);

                // Mostra a mensagem de erro na tela.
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

            // Exibe uma opção temporária enquanto os projetos são carregados.
            campoProjeto.innerHTML =
                '<option value="">Carregando projetos...</option>';

            // Faz uma requisição GET para buscar os projetos na API.
            const resposta = await apiFetch(`${API_URL}/projetos`);

            // Converte a resposta do servidor para o formato JSON.
            const dados = await resposta.json();

            // Verifica se a requisição não foi bem-sucedida.
            if (!resposta.ok) {
                throw new Error(
                    dados.mensagem || "Erro ao carregar projetos."
                );
            }

            // Verifica se os projetos vieram diretamente em um array
            // ou dentro da propriedade "projetos".
            const projetos = Array.isArray(dados)
                ? dados
                : dados.projetos || [];

            // Limpa as opções anteriores e apresenta a opção inicial.
            campoProjeto.innerHTML =
                '<option value="">Selecione o projeto</option>';

            // Cria um Map para armazenar os projetos sem repetir seus IDs.
            const projetosUnicos = new Map();

            // Percorre todos os projetos recebidos do backend.
            projetos.forEach(projeto => {

                // Recupera o ID e o nome do projeto.
                // O ?? permite utilizar a versão em maiúsculas caso a primeira não exista.
                const id = projeto.id ?? projeto.ID;
                const nome = projeto.nome ?? projeto.NOME;

                // Verifica se o projeto possui um ID válido.
                if (id !== undefined && id !== null) {

                    // Armazena o projeto no Map usando o ID como chave.
                    projetosUnicos.set(String(id), {
                        id,
                        nome
                    });
                }
            });

            // Percorre os projetos armazenados para criar as opções do campo.
            projetosUnicos.forEach(projeto => {

                // Cria uma nova opção HTML (<option>).
                const opcao = document.createElement("option");

                // Define o valor da opção como o ID do projeto.
                opcao.value = String(projeto.id);

                // Define o nome que aparecerá para o usuário.
                opcao.textContent = projeto.nome;

                // Adiciona a opção ao campo de seleção de projetos.
                campoProjeto.appendChild(opcao);
            });

            // Verifica se nenhum projeto foi encontrado.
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

            // Limpa as opções anteriores e deixa a opção "Não definido".
            campoResponsavel.innerHTML =
                '<option value="">Não definido</option>';

            // Incrementa a versão da consulta para identificar a mais recente.
            const versao = ++versaoUsuarios;

            // Se nenhum projeto estiver selecionado, encerra a função.
            if (!campoProjeto.value) return;

            // Busca os usuários vinculados ao projeto selecionado.
            // encodeURIComponent prepara o ID para ser enviado na URL.
            const resposta = await apiFetch(`${API_URL}/usuarios?projetoId=${encodeURIComponent(campoProjeto.value)}`);

            // Converte a resposta da API para JSON.
            const dados = await resposta.json();

            // Verifica se ocorreu algum erro na requisição.
            if (!resposta.ok) {
                throw new Error(
                    dados.mensagem || "Erro ao carregar usuários."
                );
            }

            // Se outra consulta mais recente foi iniciada, ignora esta resposta.
            if (versao !== versaoUsuarios) return;

            // Verifica se os usuários vieram diretamente em um array
            // ou dentro da propriedade "usuarios".
            const usuarios = Array.isArray(dados)
                ? dados
                : dados.usuarios || [];

            // Cria um Map para evitar usuários repetidos.
            const usuariosUnicos = new Map();

            // Percorre os usuários recebidos do backend.
            usuarios.forEach(usuarioBanco => {

                // Recupera o ID e o nome do usuário.
                const id = usuarioBanco.id ?? usuarioBanco.ID;
                const nome = usuarioBanco.nome ?? usuarioBanco.NOME;

                // Verifica se o usuário possui um ID válido.
                if (id !== undefined && id !== null) {

                    // Armazena o usuário no Map usando seu ID como chave.
                    usuariosUnicos.set(String(id), {
                        id,
                        nome
                    });
                }
            });

            // Percorre os usuários para criar as opções do campo responsável.
            usuariosUnicos.forEach(usuarioBanco => {

                // Cria uma opção HTML para o usuário.
                const opcao = document.createElement("option");

                // Define o ID como valor da opção.
                opcao.value = String(usuarioBanco.id);

                // Define o nome que será exibido na tela.
                opcao.textContent = usuarioBanco.nome;

                // Adiciona o usuário ao campo de seleção.
                campoResponsavel.appendChild(opcao);
            });
        }


// ====================================================
// CARREGAR DEMANDA PARA EDIÇÃO
// AUTORIA: Júlia Guarnieri
// ====================================================

        async function carregarDemandaParaEdicao() {

            // Busca no backend a demanda correspondente ao ID da URL.
            const resposta = await apiFetch(
                `${API_URL}/demandas/${idDemanda}`
            );

            // Converte os dados recebidos para JSON.
            const dados = await resposta.json();

            // Verifica se a requisição apresentou algum erro.
            if (!resposta.ok) {
                throw new Error(
                    dados.mensagem || "Não foi possível carregar a demanda."
                );
            }

            // Recupera a demanda, considerando que ela pode vir dentro de dados.demanda.
            const demanda = dados.demanda || dados;

            // Preenche os campos com as informações atuais da demanda.
            // O ?? permite utilizar nomes alternativos das propriedades.
            document.getElementById("titulo").value =
                demanda.titulo ?? demanda.TITULO ?? "";

            document.getElementById("descricao").value =
                demanda.descricao ?? demanda.DESCRICAO ?? "";

            document.getElementById("tipo").value =
                demanda.tipo ?? demanda.TIPO ?? "";

            document.getElementById("prioridade").value =
                demanda.prioridade ?? demanda.PRIORIDADE ?? "";

            // Recupera o ID do projeto, considerando diferentes nomes possíveis.
            const projetoId =
                demanda.projetoId ??
                demanda.projetoid ??
                demanda.projeto_id ??
                demanda.PROJETO_ID;

            // Seleciona o projeto correspondente no campo de seleção.
            campoProjeto.value =
                projetoId !== undefined && projetoId !== null
                    ? String(projetoId)
                    : "";

            // Recupera o ID do responsável pela demanda.
            const responsavelId =
                demanda.responsavelId ??
                demanda.responsavelid ??
                demanda.responsavel_id ??
                demanda.RESPONSAVEL_ID;

            // Carrega os usuários vinculados ao projeto selecionado.
            await carregarUsuarios();

            // Mantém visível um responsável antigo mesmo se ele não estiver
            // mais vinculado ao projeto atual.
            if (responsavelId != null && !Array.from(campoResponsavel.options).some(o => o.value === String(responsavelId))) {

                // Cria uma opção indicando que o responsável não possui vínculo atual.
                const opcao = new Option(`${demanda.responsavelNome || responsavelId} (sem vínculo atual)`, String(responsavelId));

                // Adiciona essa opção ao campo de responsáveis.
                campoResponsavel.add(opcao);
            }

            // Seleciona o responsável que já estava atribuído à demanda.
            campoResponsavel.value =
                responsavelId !== undefined && responsavelId !== null
                    ? String(responsavelId)
                    : "";

            // Recupera o status atual ou utiliza "Aberta" como padrão.
            const statusAtual =
                demanda.status ?? demanda.STATUS ?? "Aberta";

            // Se o campo de status existir, preenche com o status da demanda.
            if (campoStatus) {
                campoStatus.value = statusAtual;
            }

            // Recupera o prazo considerando os diferentes nomes possíveis.
            const prazo =
                demanda.prazo ??
                demanda.prazoFinalizacao ??
                demanda.prazofinalizacao ??
                demanda.prazo_finalizacao ??
                demanda.PRAZO_FINALIZACAO;

            // Preenche o campo de data.
            // substring(0, 10) pega somente a parte da data, sem o horário.
            document.getElementById("prazo").value =
                prazo ? String(prazo).substring(0, 10) : "";

            // Seleciona o título da página.
            const tituloPagina =
                document.getElementById("titulo-pagina");

            // Altera o título para indicar que o usuário está editando uma demanda.
            if (tituloPagina) {
                tituloPagina.textContent = "Editar Demanda";
            }

            // Exibe no console os dados carregados para facilitar a conferência.
            console.log(
                "Demanda carregada para edição:",
                demanda
            );

            // Avisa se não foi possível identificar o projeto da demanda.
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

        // Executa o código quando o formulário é enviado.
        formulario.addEventListener("submit", async function (event) {

            // Impede o envio padrão do formulário e evita recarregar a página.
            event.preventDefault();

            // Recupera os valores digitados e remove espaços extras do título e descrição.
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

            // Na edição, mantém o status atual da demanda.
            // No cadastro de uma nova demanda, o status inicial será "Aberta".
            const status = modoEdicao && campoStatus
                ? campoStatus.value
                : "Aberta";

            // Verifica se os campos obrigatórios foram preenchidos.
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

                // Encerra o envio se algum campo obrigatório estiver vazio.
                return;
            }

            // Converte o ID do usuário logado para número.
            const usuarioId = Number(usuario.id);

            // Verifica se o ID é um número inteiro positivo.
            if (!Number.isInteger(usuarioId) || usuarioId <= 0) {
                mostrarMensagem(
                    "Não foi possível identificar o usuário logado. Faça login novamente.",
                    "erro"
                );
                return;
            }

            // Organiza os dados que serão enviados ao backend.
            const demanda = {
                titulo,
                descricao,
                tipo,
                prioridade,
                status,
                projetoId: Number(projeto),

                // Se houver responsável, envia seu ID.
                // Caso contrário, envia null.
                responsavelId: responsavel
                    ? Number(responsavel)
                    : null,

                // Se não houver prazo, envia null.
                prazo: prazo || null,

                // Identifica o usuário responsável pela operação.
                usuarioId
            };

            // Verifica o tamanho do título e da descrição em bytes.
            // TextEncoder considera corretamente caracteres que ocupam mais de um byte,
            // como alguns caracteres acentuados.
            if (new TextEncoder().encode(titulo).length > 150 || new TextEncoder().encode(descricao).length > 2000) {
                mostrarMensagem("Título até 150 bytes; descrição até 2000 bytes.", "erro");
                return;
            }

            // Desabilita o botão para evitar vários envios ao mesmo tempo.
            botaoSalvar.disabled = true;

            // Altera o texto do botão conforme a operação realizada.
            botaoSalvar.textContent = modoEdicao
                ? "Atualizando..."
                : "Salvando...";

            try {

                // Define a URL de acordo com a operação.
                // Edição utiliza o ID da demanda; cadastro utiliza a rota geral.
                const url = modoEdicao
                    ? `${API_URL}/demandas/${idDemanda}`
                    : `${API_URL}/demandas`;

                // Envia os dados para o backend.
                const resposta = await apiFetch(url, {

                    // POST cria uma demanda e PUT atualiza uma demanda existente.
                    method: modoEdicao ? "PUT" : "POST",

                    // Informa que o conteúdo enviado está no formato JSON.
                    headers: {
                        "Content-Type": "application/json"
                    },

                    // Converte o objeto demanda para texto JSON antes de enviar.
                    body: JSON.stringify(demanda)
                });

                // Converte a resposta do backend para JSON.
                const dados = await resposta.json();

                // Verifica se o servidor retornou algum erro.
                if (!resposta.ok) {
                    mostrarMensagem(
                        dados.mensagem ||
                        "Não foi possível salvar a demanda.",
                        "erro"
                    );

                    return;
                }

                // Exibe uma mensagem diferente conforme a operação realizada.
                mostrarMensagem(
                    modoEdicao
                        ? "Demanda atualizada com sucesso!"
                        : "Demanda cadastrada com sucesso!",
                    "sucesso"
                );

                // Aguarda 1 segundo e redireciona para a listagem de demandas.
                setTimeout(() => {
                    window.location.href = "demandas.html";
                }, 1000);

            } catch (erro) {

                // Exibe os detalhes do erro no console.
                console.error("Erro ao salvar demanda:", erro);

                // Informa que não foi possível conectar com o servidor.
                mostrarMensagem(
                    "Não foi possível conectar com o servidor.",
                    "erro"
                );

            } finally {

                // Habilita novamente o botão, mesmo se ocorrer algum erro.
                botaoSalvar.disabled = false;

                // Restaura o texto original do botão.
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

    // Recupera o elemento HTML onde a mensagem será exibida.
    const mensagem =
        document.getElementById("mensagem-cadastro");

    // Se o elemento não existir, encerra a função.
    if (!mensagem) {
        return;
    }

    // Torna a mensagem visível e define seu conteúdo.
    mensagem.hidden = false;
    mensagem.textContent = texto;

    // Define a cor da mensagem conforme o tipo.
    // Verde para sucesso e vermelho para erro.
    mensagem.style.color =
        tipo === "sucesso" ? "green" : "red";
}
