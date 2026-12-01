

// ============================================================
// CONSULTAR UMA DEMANDA
// AUTORIA: Júlia Guarnieri
// ROTA: GET /demandas/:id
// ============================================================

router.get("/demandas/:id", async (req, res) => {

    // Declara a variável que armazenará a conexão com o Oracle.
    let conexao: oracledb.Connection | undefined;

    try {
        // Pega o ID da demanda enviado pela URL e converte para número.
        const id = Number(req.params.id);

        // Verifica se o ID é um número inteiro positivo.
        if (!idValido(id)) {
            return res.status(400).json({
                mensagem: "ID da demanda inválido."
            });
        }

        // Abre uma conexão com o banco de dados.
        conexao = await conectarBanco();

        // Busca os dados da demanda utilizando a função auxiliar buscarDemanda().
        const demanda = await buscarDemanda(conexao, id);

        // Verifica se a demanda foi encontrada.
        if (!demanda) {
            return res.status(404).json({
                mensagem: "Demanda não encontrada."
            });
        }

        // Retorna HTTP 200 (sucesso) e os dados da demanda encontrada.
        return res.status(200).json(demanda);

    } catch (erro) {
        // Exibe no terminal o erro ocorrido durante a consulta.
        console.error("Erro ao buscar demanda:", erro);

        // Retorna HTTP 500, indicando um erro interno no servidor.
        return res.status(500).json({
            mensagem: "Erro ao buscar demanda."
        });

    } finally {
        // Fecha a conexão com o banco, independentemente do resultado da operação.
        if (conexao) {
            await conexao.close();
        }
    }
});

// ============================================================
// LISTAR COMENTÁRIOS DE UMA DEMANDA
// AUTORIA: Júlia Guarnieri
// ROTA: GET /demandas/:id/comentarios
// ============================================================

router.get("/demandas/:id/comentarios", async (req, res) => {

    // Declara a variável que receberá a conexão com o banco.
    let conexao: oracledb.Connection | undefined;

    try {
        // Pega o ID da demanda enviado pela URL e converte para número.
        const demandaId = Number(req.params.id);

        // Verifica se o ID recebido é um número inteiro positivo.
        if (!idValido(demandaId)) {
            return res.status(400).json({
                mensagem: "ID da demanda inválido."
            });
        }

        // Abre uma conexão com o banco de dados.
        conexao = await conectarBanco();

        // Verifica se a demanda informada existe no banco.
        const demanda = await conexao.execute(
            `SELECT ID FROM DEMANDAS WHERE ID = :id`,
            { id: demandaId } // Substitui o parâmetro :id pelo ID recebido.
        );

        // Se nenhuma linha for encontrada, a demanda não existe.
        if (!demanda.rows || demanda.rows.length === 0) {
            return res.status(404).json({
                mensagem: "Demanda não encontrada."
            });
        }

        // Executa uma consulta SQL para buscar os comentários da demanda.
        const resultado = await conexao.execute(
            `
                SELECT
                    C.ID AS "id",
                    C.DEMANDA_ID AS "demandaId",
                    C.USUARIO_ID AS "usuarioId",
                    C.TEXTO AS "texto",
                    C.DATA_CRIACAO AS "dataHora",
                    U.NOME AS "usuarioNome"
                FROM COMENTARIOS C
                INNER JOIN USUARIOS U
                    ON U.ID = C.USUARIO_ID
                WHERE C.DEMANDA_ID = :demandaId
                ORDER BY C.DATA_CRIACAO ASC
            `,
            { demandaId }, // Envia o ID da demanda para filtrar os comentários.
            { outFormat: oracledb.OUT_FORMAT_OBJECT } // Retorna os resultados como objetos.
        );

        // Percorre os comentários encontrados e organiza os dados.
        // map() cria um novo array com os objetos no formato desejado.
        // Se não houver comentários, utiliza um array vazio.
        const comentarios = (resultado.rows as any[] || []).map(c => ({
            id: c.id,
            demandaId: c.demandaId,
            usuarioId: c.usuarioId,
            texto: c.texto,
            dataHora: c.dataHora,

            // Agrupa o ID e o nome do usuário em um objeto.
            usuario: {
                id: c.usuarioId,
                nome: c.usuarioNome
            }
        }));

        // Retorna HTTP 200, a quantidade de comentários
        // e a lista de comentários encontrados.
        return res.status(200).json({
            total: comentarios.length,
            comentarios
        });

    } catch (erro) {
        // Exibe no terminal o erro ocorrido durante a consulta.
        console.error("Erro ao buscar comentários:", erro);

        // Retorna HTTP 500, indicando um erro interno no servidor.
        return res.status(500).json({
            mensagem: "Erro ao buscar comentários."
        });

    } finally {
        // Fecha a conexão com o banco de dados.
        if (conexao) {
            await conexao.close();
        }
    }
});

// ============================================================
// CADASTRAR COMENTÁRIO
// AUTORIA: Júlia Guarnieri
// ROTA: POST /demandas/:id/comentarios
// ============================================================

router.post("/demandas/:id/comentarios", async (req, res) => {

    // Declara a variável que armazenará a conexão com o Oracle.
    let conexao: oracledb.Connection | undefined;

    try {
        // Pega o ID da demanda enviado pela URL.
        const demandaId = Number(req.params.id);

        // Recebe os dados enviados pelo frontend no corpo da requisição.
        const { usuarioId, texto } = req.body;

        // Verifica se o ID da demanda é um número inteiro positivo.
        if (!idValido(demandaId)) {
            return res.status(400).json({
                mensagem: "ID da demanda inválido."
            });
        }

        // Verifica se foi informado um usuário e se o ID do usuário autenticado é válido.
        if (!usuarioId || !idValido(Number(res.locals.usuario.id))) {
            return res.status(400).json({
                mensagem: "Usuário inválido."
            });
        }

        // Verifica se o comentário é um texto, não está vazio
        // e não ultrapassa o limite de 2000 bytes.
        // trim() remove espaços do início e do final.
        // Buffer.byteLength() calcula o tamanho do texto em bytes.
        if (typeof texto !== "string" || !texto.trim() || Buffer.byteLength(texto.trim(), "utf8") > 2000) {
            return res.status(400).json({
                mensagem: "O comentário deve conter texto e ter até 2000 bytes."
            });
        }

        // Abre uma conexão com o banco de dados.
        conexao = await conectarBanco();

        // Verifica se a demanda informada existe no banco.
        const demanda = await conexao.execute(
            `SELECT ID FROM DEMANDAS WHERE ID = :id`,
            { id: demandaId }
        );

        // Se nenhuma linha for encontrada, a demanda não existe.
        if (!demanda.rows || demanda.rows.length === 0) {
            return res.status(404).json({
                mensagem: "Demanda não encontrada."
            });
        }

        // Verifica se o usuário que está fazendo o comentário existe.
        const usuario = await conexao.execute(
            // ATENÇÃO: neste trecho, a consulta SQL não aparece no código enviado.
            // O execute() precisa receber a instrução SQL antes dos parâmetros.
            // Mantive o trecho original sem acrescentar ou inventar uma consulta.
            { id: Number(res.locals.usuario.id) }
        );

        // Se nenhuma linha for encontrada, o usuário não existe.
        if (!usuario.rows || usuario.rows.length === 0) {
            return res.status(400).json({
                mensagem: "Usuário informado não existe."
            });
        }

        // Insere o novo comentário na tabela COMENTARIOS.
        // RETURNING ID INTO recupera o ID gerado pelo Oracle.
        const resultado = await conexao.execute(
            `
                INSERT INTO COMENTARIOS (
                    DEMANDA_ID,
                    USUARIO_ID,
                    TEXTO
                )
                VALUES (
                    :demandaId,
                    :usuarioId,
                    :texto
                )
                RETURNING ID INTO :id
            `,
            {
                // Informa a demanda à qual o comentário pertence.
                demandaId,

                // Utiliza o ID do usuário autenticado no sistema.
                usuarioId: Number(res.locals.usuario.id),

                // Remove espaços desnecessários do início e do final do comentário.
                texto: String(texto).trim(),

                // Configura o parâmetro de saída que receberá o ID gerado pelo Oracle.
                id: {
                    dir: oracledb.BIND_OUT,
                    type: oracledb.NUMBER
                }
            },
            // Desativa a confirmação automática para controlar a transação manualmente.
            { autoCommit: false }
        );

        // Recupera o ID do comentário que acabou de ser cadastrado.
        const id = (resultado.outBinds as any).id[0];

        // Atualiza a data de atualização da demanda.
        // SYSTIMESTAMP utiliza a data e o horário atuais do banco Oracle.
        await conexao.execute(
            "UPDATE DEMANDAS SET DATA_ATUALIZACAO = SYSTIMESTAMP WHERE ID = :id",
            { id: demandaId },
            { autoCommit: false }
        );

        // Busca os dados do comentário recém-cadastrado.
        // A consulta também recupera o nome do usuário que escreveu o comentário.
        const comentario = await conexao.execute(
            `
                SELECT
                    C.ID AS "id",
                    C.DEMANDA_ID AS "demandaId",
                    C.USUARIO_ID AS "usuarioId",
                    C.TEXTO AS "texto",
                    C.DATA_CRIACAO AS "dataHora",
                    U.NOME AS "usuarioNome"
                FROM COMENTARIOS C
                INNER JOIN USUARIOS U
                    ON U.ID = C.USUARIO_ID
                WHERE C.ID = :id
            `,
            { id }, // Busca o comentário pelo ID gerado no cadastro.
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );

        // Guarda as linhas retornadas pela consulta.
        const linhas = comentario.rows as any[];

        // Pega o primeiro resultado da consulta.
        const c = linhas?.[0];

        // Confirma o cadastro do comentário e a atualização da demanda.
        await conexao.commit();

        // Retorna HTTP 201 (criado) e os dados do comentário cadastrado.
        return res.status(201).json({
            id: c.id,
            demandaId: c.demandaId,
            usuarioId: c.usuarioId,
            texto: c.texto,
            dataHora: c.dataHora,
            usuario: {
                id: c.usuarioId,
                nome: c.usuarioNome
            }
        });

    } catch (erro) {
        // Se ocorrer algum erro, desfaz as operações ainda não confirmadas.
        if (conexao) {
            await conexao.rollback();
        }

        // Exibe no terminal o erro ocorrido durante o cadastro.
        console.error("Erro ao cadastrar comentário:", erro);

        // Retorna HTTP 500, indicando um erro interno no servidor.
        return res.status(500).json({
            mensagem: "Erro ao cadastrar comentário."
        });

    } finally {
        // Fecha a conexão com o banco de dados.
        if (conexao) {
            await conexao.close();
        }
    }
});

// ============================================================
// CONSULTAR HISTÓRICO DE UMA DEMANDA
// AUTORIA: Júlia Guarnieri
// ROTA: GET /demandas/:id/historico
// ============================================================

router.get("/demandas/:id/historico", async (req, res) => {

    // Declara a variável que armazenará a conexão com o Oracle.
    let conexao: oracledb.Connection | undefined;

    try {
        // Pega o ID da demanda enviado pela URL e converte para número.
        const demandaId = Number(req.params.id);

        // Verifica se o ID é um número inteiro positivo.
        if (!idValido(demandaId)) {
            return res.status(400).json({
                mensagem: "ID da demanda inválido."
            });
        }

        // Abre uma conexão com o banco de dados.
        conexao = await conectarBanco();

        // Verifica se a demanda informada existe no banco.
        const demanda = await conexao.execute(
            `SELECT ID FROM DEMANDAS WHERE ID = :id`,
            { id: demandaId }
        );

        // Se nenhuma linha for encontrada, a demanda não existe.
        if (!demanda.rows || demanda.rows.length === 0) {
            return res.status(404).json({
                mensagem: "Demanda não encontrada."
            });
        }

        // Busca o histórico de alterações da demanda.
        // O LEFT JOIN permite trazer o nome do usuário quando existe
        // um usuário relacionado ao registro do histórico.
        // Se não houver usuário relacionado, os dados do histórico continuam aparecendo.
        const resultado = await conexao.execute(
            `
                SELECT
                    H.ID AS "id",
                    H.DEMANDA_ID AS "demandaId",
                    H.USUARIO_ID AS "usuarioId",
                    H.CAMPO AS "campo",
                    H.VALOR_ANTERIOR AS "valorAnterior",
                    H.VALOR_NOVO AS "valorNovo",
                    H.DATA_ALTERACAO AS "dataAlteracao",
                    U.NOME AS "usuarioNome"
                FROM HISTORICO_DEMANDAS H
                LEFT JOIN USUARIOS U
                    ON U.ID = H.USUARIO_ID
                WHERE H.DEMANDA_ID = :demandaId
                ORDER BY H.DATA_ALTERACAO DESC
            `,
            { demandaId }, // Filtra o histórico pelo ID da demanda.
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );

        // Percorre os registros encontrados e organiza os dados
        // em um formato mais fácil de enviar para o frontend.
        const historico = (resultado.rows as any[] || []).map(h => ({
            id: h.id,
            demandaId: h.demandaId,
            usuarioId: h.usuarioId,
            campo: h.campo,
            valorAnterior: h.valorAnterior,
            valorNovo: h.valorNovo,
            dataAlteracao: h.dataAlteracao,

            // Se houver nome de usuário, organiza seus dados em um objeto.
            // Caso contrário, retorna null.
            usuario: h.usuarioNome
                ? {
                    id: h.usuarioId,
                    nome: h.usuarioNome
                }
                : null
        }));

        // Retorna HTTP 200, a quantidade de registros
        // e a lista com o histórico da demanda.
        return res.status(200).json({
            total: historico.length,
            historico
        });

    } catch (erro) {
        // Exibe no terminal o erro ocorrido durante a consulta.
        console.error("Erro ao buscar histórico:", erro);

        // Retorna HTTP 500, indicando um erro interno no servidor.
        return res.status(500).json({
            mensagem: "Erro ao buscar histórico."
        });

    } finally {
        // Fecha a conexão com o banco de dados.
        if (conexao) {
            await conexao.close();
        }
    }
});

// ============================================================
// ATUALIZAR DEMANDA
// AUTORIA: Júlia Guarnieri
// ROTA: PUT /demandas/:id
// ============================================================

router.put("/demandas/:id", async (req, res) => {

    // Declara a variável que armazenará a conexão com o Oracle.
    let conexao: oracledb.Connection | undefined;

    try {
        // Pega o ID da demanda enviado pela URL e converte para número.
        const id = Number(req.params.id);

        // Verifica se o ID é um número inteiro positivo.
        if (!idValido(id)) {
            return res.status(400).json({
                mensagem: "ID da demanda inválido."
            });
        }

        // Pega os dados enviados pelo frontend no corpo da requisição.
        const {
            titulo,
            descricao,
            tipo,
            prioridade,
            status,
            projetoId,
            responsavelId,
            prazo,
            usuarioId
        } = req.body;

        // Verifica se todos os campos obrigatórios foram preenchidos.
        if (
            !titulo ||
            !descricao ||
            !tipo ||
            !prioridade ||
            !status ||
            !projetoId
        ) {
            return res.status(400).json({
                mensagem:
                    "Título, descrição, tipo, prioridade, status, projeto são obrigatórios."
            });
        }

        // Verifica se título e descrição são textos
        // e se não estão vazios ou preenchidos apenas com espaços.
        if (
            typeof titulo !== "string" || typeof descricao !== "string" ||
            !titulo.trim() || !descricao.trim()
        ) {
            return res.status(400).json({
                mensagem: "Título e descrição não podem ficar vazios."
            });
        }

        // Verifica o tamanho do título e da descrição em bytes.
        // O título pode ter até 150 bytes e a descrição até 2000 bytes.
        if (Buffer.byteLength(titulo.trim(), "utf8") > 150 || Buffer.byteLength(descricao.trim(), "utf8") > 2000) {
            return res.status(400).json({ mensagem: "Título limitado a 150 bytes e descrição a 2000 bytes (acentos podem ocupar mais de um byte)." });
        }

        // Verifica se o tipo informado está na lista de tipos permitidos.
        if (!tiposPermitidos.includes(tipo)) {
            return res.status(400).json({
                mensagem: "Tipo de demanda inválido."
            });
        }

        // Verifica se a prioridade informada está na lista permitida.
        if (!prioridadesPermitidas.includes(prioridade)) {
            return res.status(400).json({
                mensagem: "Prioridade inválida."
            });
        }

        // Verifica se o status informado está na lista de status permitidos.
        if (!statusPermitidos.includes(status)) {
            return res.status(400).json({
                mensagem: "Status da demanda inválido."
            });
        }

        // Se o prazo foi informado, verifica se está no formato correto
        // e se representa uma data existente.
        if (prazo != null && prazo !== "" && !prazoValido(String(prazo))) {
            return res.status(400).json({
                mensagem: "Prazo inválido. Utilize o formato AAAA-MM-DD."
            });
        }

        // Converte o ID do projeto recebido para número.
        const projetoIdNumero = Number(projetoId);

        // Verifica se o ID do projeto é um número inteiro positivo.
        if (!idValido(projetoIdNumero)) {
            return res.status(400).json({
                mensagem: "Projeto informado inválido."
            });
        }

        // Verifica se o responsável foi informado.
        // Se estiver vazio ou nulo, define o valor como null.
        // Caso contrário, transforma o valor em número.
        const responsavelIdNumero =
            responsavelId === null ||
            responsavelId === undefined ||
            responsavelId === ""
                ? null
                : Number(responsavelId);

        // Se houver um responsável, verifica se seu ID é válido.
        if (
            responsavelIdNumero !== null &&
            !idValido(responsavelIdNumero)
        ) {
            return res.status(400).json({
                mensagem: "Responsável informado inválido."
            });
        }

        // Pega o ID do usuário autenticado que está realizando a alteração.
        const usuarioIdNumero =
            Number(res.locals.usuario.id);

        // Abre uma conexão com o banco de dados.
        conexao = await conectarBanco();

        // Bloqueia temporariamente a demanda para evitar alterações simultâneas.
        await bloquearDemanda(conexao, id);

        // Busca os dados atuais da demanda antes de realizar a atualização.
        // Esses dados serão utilizados para comparar os valores antigos e novos.
        const demandaAtual = await buscarDemanda(conexao, id);

        // Verifica se a demanda foi encontrada.
        if (!demandaAtual) {
            return res.status(404).json({
                mensagem: "Demanda não encontrada."
            });
        }

        // Verifica se o usuário é administrador ou está vinculado
        // ao projeto da demanda.
        if (!res.locals.admin && !res.locals.projetos.includes(Number(demandaAtual.projetoId))) {
            return res.status(403).json({ mensagem: "Demanda de projeto não vinculado." });
        }

        // Se o status estiver sendo alterado, verifica se a transição
        // entre o status atual e o novo status é permitida.
        if (
            demandaAtual.status !== status &&
            !transicaoStatusValida(demandaAtual.status, status)
        ) {
            return res.status(400).json({
                mensagem:
                    `Não é permitido alterar o status de "${demandaAtual.status}" para "${status}".`
            });
        }

        // Verifica se o projeto informado existe no banco.
        const projeto = await conexao.execute(
            `SELECT ID FROM PROJETOS WHERE ID = :id`,
            { id: projetoIdNumero }
        );

        // Se nenhuma linha for encontrada, o projeto não existe.
        if (!projeto.rows || projeto.rows.length === 0) {
            return res.status(400).json({
                mensagem: "Projeto informado não existe."
            });
        }

        // Se foi informado um responsável e ele mudou,
        // ou se a demanda mudou de projeto, verifica se esse usuário
        // é administrador ou está vinculado ao novo projeto.
        if (responsavelIdNumero !== null && (Number(demandaAtual.responsavelId) !== responsavelIdNumero || Number(demandaAtual.projetoId) !== projetoIdNumero)) {
            const usuario = await conexao.execute(
                `SELECT ID FROM USUARIOS WHERE ID = :id AND (PERFIL = 'Administrador' OR ID IN (SELECT USUARIO_ID FROM USUARIO_PROJETO WHERE PROJETO_ID = :projetoId))`,
                { id: responsavelIdNumero, projetoId: projetoIdNumero }
            );

            // Se nenhuma linha for encontrada, o responsável não existe
            // ou não possui vínculo com o projeto informado.
            if (!usuario.rows || usuario.rows.length === 0) {
                return res.status(400).json({
                    mensagem: "Responsável inexistente ou não vinculado ao projeto."
                });
            }
        }

        // Verifica se o ID do usuário autenticado é válido.
        if (usuarioIdNumero !== null && !idValido(usuarioIdNumero)) {
            return res.status(400).json({
                mensagem: "Usuário responsável pela alteração inválido."
            });
        }

        // Se o prazo foi informado e é diferente do prazo atual,
        // verifica se a nova data não corresponde a um feriado.
        if (prazo && String(prazo) !== demandaAtual.prazo) {
            try {
                // Consulta o serviço de feriados para verificar a nova data.
                const erroFeriado = await validarFeriado(String(prazo));

                // Se a função encontrar um feriado, retorna a mensagem de erro.
                if (erroFeriado) return res.status(400).json({ mensagem: erroFeriado });

            } catch (erro) {
                // Se não for possível consultar o serviço de feriados,
                // retorna HTTP 503, indicando serviço indisponível.
                return res.status(503).json({ mensagem: (erro as Error).message });
            }
        }

        // Atualiza os dados da demanda na tabela DEMANDAS.
        // SYSTIMESTAMP registra a data e o horário da atualização.
        await conexao.execute(
            `
                UPDATE DEMANDAS
                SET
                    TITULO = :titulo,
                    DESCRICAO = :descricao,
                    TIPO = :tipo,
                    PRIORIDADE = :prioridade,
                    STATUS = :status,
                    PROJETO_ID = :projetoId,
                    RESPONSAVEL_ID = :responsavelId,
                    PRAZO_FINALIZACAO = TO_DATE(:prazo, 'YYYY-MM-DD'),
                    DATA_ATUALIZACAO = SYSTIMESTAMP
                WHERE ID = :id
            `,
            {
                // Valores que serão utilizados nos campos da atualização.
                titulo: String(titulo).trim(),
                descricao: String(descricao).trim(),
                tipo,
                prioridade,
                status,
                projetoId: projetoIdNumero,
                responsavelId: { val: responsavelIdNumero, type: oracledb.NUMBER },

                // Se houver prazo, envia a data como texto.
                // Se não houver prazo, envia null.
                prazo: prazo ? String(prazo) : null,
                id
            },
            // Desativa a confirmação automática.
            // O commit será feito depois que o histórico também for registrado.
            { autoCommit: false }
        );

        // Cria uma lista com os campos da demanda,
        // seus valores anteriores e os novos valores recebidos.
        const camposAlterados = [
            ["titulo", demandaAtual.titulo, String(titulo).trim()],
            ["descricao", demandaAtual.descricao, String(descricao).trim()],
            ["tipo", demandaAtual.tipo, tipo],
            ["prioridade", demandaAtual.prioridade, prioridade],
            ["status", demandaAtual.status, status],
            ["projetoId", demandaAtual.projetoId, projetoIdNumero],
            ["responsavelId", demandaAtual.responsavelId, responsavelIdNumero],
            ["prazo", demandaAtual.prazo, prazo ? String(prazo) : null]
        ];

        // Percorre a lista para verificar quais campos foram modificados.
        for (const [campo, anterior, novo] of camposAlterados) {

            // Compara o valor antigo com o novo.
            // String() transforma os valores em texto para facilitar a comparação.
            // ?? "" substitui valores null ou undefined por texto vazio.
            if (String(anterior ?? "") !== String(novo ?? "")) {

                // Registra no histórico somente os campos que realmente mudaram.
                await registrarHistorico(
                    conexao,
                    id,
                    usuarioIdNumero,
                    String(campo),
                    anterior,
                    novo
                );
            }
        }

        // Confirma a atualização da demanda e os registros do histórico.
        await conexao.commit();

        // Busca novamente a demanda para obter os dados atualizados.
        const demandaAtualizada = await buscarDemanda(conexao, id);

        // Retorna HTTP 200 (sucesso) e os dados atualizados.
        return res.status(200).json({
            mensagem: "Demanda atualizada com sucesso.",
            demanda: demandaAtualizada
        });

    } catch (erro) {
        // Se ocorrer algum erro, desfaz as operações ainda não confirmadas.
        if (conexao) {
            await conexao.rollback();
        }

        // Exibe no terminal o erro ocorrido durante a atualização.
        console.error("Erro ao atualizar demanda:", erro);

        // Retorna HTTP 500, indicando um erro interno no servidor.
        return res.status(500).json({
            mensagem: "Erro ao atualizar demanda."
        });

    } finally {
        // Fecha a conexão com o banco de dados.
        if (conexao) {
            await conexao.close();
        }
    }
});

// ============================================================
// CANCELAR DEMANDA
// Não realiza exclusão física no banco.
// AUTORIA: Júlia Guarnieri
// ROTA: DELETE /demandas/:id
// ============================================================

router.delete("/demandas/:id", async (req, res) => {

    // Declara a variável que armazenará a conexão com o Oracle.
    let conexao: oracledb.Connection | undefined;

    try {
        // Pega o ID da demanda enviado pela URL e converte para número.
        const id = Number(req.params.id);

        // Verifica se o ID é um número inteiro positivo.
        if (!idValido(id)) {
            return res.status(400).json({
                mensagem: "ID da demanda inválido."
            });
        }

        // Abre uma conexão com o banco de dados.
        conexao = await conectarBanco();

        // Bloqueia temporariamente a demanda para evitar alterações simultâneas.
        await bloquearDemanda(conexao, id);

        // Busca os dados atuais da demanda antes de realizar o cancelamento.
        const demanda = await buscarDemanda(conexao, id);

        // Verifica se a demanda foi encontrada.
        if (!demanda) {
            return res.status(404).json({
                mensagem: "Demanda não encontrada."
            });
        }

        // Verifica se o usuário é administrador ou está vinculado
        // ao projeto da demanda.
        if (!res.locals.admin && !res.locals.projetos.includes(Number(demanda.projetoId))) {
            return res.status(403).json({ mensagem: "Demanda de projeto não vinculado." });
        }

        // Verifica se a mudança do status atual para "Cancelada" é permitida.
        if (!transicaoStatusValida(demanda.status, "Cancelada")) {
            return res.status(400).json({
                mensagem: "Esta demanda não pode ser cancelada."
            });
        }

        // Atualiza o status da demanda para "Cancelada".
        // Não exclui o registro do banco de dados.
        await conexao.execute(
            `
                UPDATE DEMANDAS
                SET
                    STATUS = 'Cancelada',
                    DATA_ATUALIZACAO = SYSTIMESTAMP
                WHERE ID = :id
            `,
            { id },
            // Desativa a confirmação automática.
            // A confirmação será feita depois do registro no histórico.
            { autoCommit: false }
        );

        // Registra a alteração no histórico da demanda.
        // Salva quem realizou a mudança, o campo alterado,
        // o valor anterior e o novo valor.
        await registrarHistorico(
            conexao,
            id,
            res.locals.usuario.id,
            "status",
            demanda.status,
            "Cancelada"
        );

        // Confirma o cancelamento e o registro no histórico.
        await conexao.commit();

        // Retorna HTTP 200, informando que o cancelamento foi realizado.
        return res.status(200).json({
            mensagem: "Demanda cancelada com sucesso."
        });

    } catch (erro) {
        // Se ocorrer algum erro, desfaz as operações ainda não confirmadas.
        if (conexao) {
            await conexao.rollback();
        }

        // Exibe no terminal o erro ocorrido durante o cancelamento.
        console.error("Erro ao cancelar demanda:", erro);

        // Retorna HTTP 500, indicando um erro interno no servidor.
        return res.status(500).json({
            mensagem: "Erro ao cancelar demanda."
        });

    } finally {
        // Fecha a conexão com o banco de dados.
        if (conexao) {
            await conexao.close();
        }
    }
});

// ============================================================
// ALTERAR STATUS DA DEMANDA
// AUTORIA: Júlia Guarnieri
// ROTA: PATCH /demandas/:id/status
// ============================================================

router.patch("/demandas/:id/status", async (req, res) => {
    // Variável que armazenará a conexão com o banco de dados.
    let conexao: oracledb.Connection | undefined;

    try {
        // Recupera o ID da demanda enviado pela URL e transforma em número.
        const demandaId = Number(req.params.id);

        // Recupera o novo status enviado pelo frontend.
        const { status, usuarioId } = req.body;

        // Verifica se o ID da demanda é um número inteiro positivo.
        if (!idValido(demandaId)) {
            return res.status(400).json({
                mensagem: "ID da demanda inválido."
            });
        }

        // Pega o ID do usuário autenticado e transforma em número.
        // res.locals.usuario contém os dados do usuário que fez login.
        const usuarioIdNumero = Number(res.locals.usuario.id);

        // Verifica se o ID do usuário é válido.
        if (!idValido(usuarioIdNumero)) {
            return res.status(400).json({
                mensagem: "Usuário inválido. Faça login novamente."
            });
        }

        // Verifica se o status informado existe na lista de status permitidos.
        // includes() procura o valor recebido dentro do array.
        if (!statusPermitidos.includes(status)) {
            return res.status(400).json({
                mensagem: "Status informado inválido."
            });
        }

        // Abre a conexão com o banco de dados Oracle.
        conexao = await conectarBanco();

        // Busca o usuário no banco para consultar seu perfil.
        const resultadoUsuario = await conexao.execute(
            `
                SELECT
                    ID AS "id",
                    PERFIL AS "perfil"
                FROM USUARIOS
                WHERE ID = :usuarioId
            `,
            { usuarioId: usuarioIdNumero },
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );

        // Armazena os usuários encontrados em uma lista de objetos.
        const usuarios = resultadoUsuario.rows as any[];

        // Recupera o primeiro usuário encontrado.
        // O ?. evita erro caso a lista esteja vazia ou não exista.
        const usuarioBanco = usuarios?.[0];

        // Se não encontrar o usuário, retorna erro 404.
        if (!usuarioBanco) {
            return res.status(404).json({
                mensagem: "Usuário não encontrado."
            });
        }

        // Bloqueia temporariamente a linha da demanda no banco.
        // Isso evita que outra operação altere a mesma demanda
        // enquanto esta atualização está acontecendo.
        await bloquearDemanda(conexao, demandaId);

        // Busca os dados atuais da demanda no banco.
        const demanda = await buscarDemanda(conexao, demandaId);

        // Verifica se a demanda existe.
        if (!demanda) {
            return res.status(404).json({
                mensagem: "Demanda não encontrada."
            });
        }

        // Verifica se o usuário é administrador ou está vinculado
        // ao projeto ao qual a demanda pertence.
        if (!res.locals.admin && !res.locals.projetos.includes(Number(demanda.projetoId))) {
            return res.status(403).json({ mensagem: "Demanda de projeto não vinculado." });
        }

        // Verifica se a demanda já possui o status informado.
        // Não permite realizar uma alteração que não produziria mudanças.
        if (demanda.status === status) {
            return res.status(400).json({
                mensagem: "A demanda já está com esse status."
            });
        }

        // Verifica se a mudança entre o status atual e o novo status
        // está de acordo com as transições permitidas no sistema.
        if (!transicaoStatusValida(demanda.status, status)) {
            return res.status(400).json({
                mensagem:
                    `Não é permitido alterar de "${demanda.status}" para "${status}".`
            });
        }

        // Normaliza o perfil do usuário para facilitar as comparações.
        const perfil = String(usuarioBanco.perfil || "")
            .normalize("NFD") // Separa as letras dos acentos.
            .replace(/[\u0300-\u036f]/g, "") // Remove os acentos.
            .trim() // Remove espaços no início e no final do texto.
            .toLowerCase(); // Transforma todas as letras em minúsculas.

        // Verifica as permissões de acordo com o perfil do usuário.

        // Administrador pode alterar o status de qualquer demanda.
        if (perfil === "administrador") {
            // Não precisa de uma verificação adicional para esse perfil.
        }

        // Líder pode alterar demandas dos projetos aos quais está vinculado.
        else if (
            perfil === "lider" ||
            perfil === "lider de projeto"
        ) {

            // Consulta se o líder possui vínculo com o projeto da demanda.
            const vinculo = await conexao.execute(
                `
                    SELECT 1
                    FROM USUARIO_PROJETO
                    WHERE USUARIO_ID = :usuarioId
                      AND PROJETO_ID = :projetoId
                `,
                {
                    usuarioId: usuarioIdNumero,
                    projetoId: Number(demanda.projetoId)
                }
            );

            // Se não encontrar o vínculo, significa que o líder
            // não tem autorização para alterar essa demanda.
            if (!vinculo.rows || vinculo.rows.length === 0) {
                return res.status(403).json({
                    mensagem:
                        "Você não está vinculado ao projeto desta demanda."
                });
            }
        }

        // Membro só pode alterar o status de demandas atribuídas a ele.
        else if (perfil === "membro" || perfil === "membro da equipe") {

            // Compara o responsável da demanda com o ID do usuário logado.
            if (Number(demanda.responsavelId) !== usuarioIdNumero) {
                return res.status(403).json({
                    mensagem:
                        "Você só pode alterar o status de demandas atribuídas a você."
                });
            }

            // Define as mudanças de status permitidas para membros.
            // Diferentemente dos outros perfis, o membro possui
            // um fluxo mais limitado de alterações.
            const transicoesMembro: Record<string, string[]> = {
                "Aberta": ["Em andamento"],
                "Em andamento": ["Em revisão"],
                "Em revisão": [],
                "Concluída": [],
                "Cancelada": []
            };

            // Verifica se o novo status está permitido para o membro.
            // includes() procura o novo status dentro da lista correspondente.
            if (
                !transicoesMembro[demanda.status]?.includes(status)
            ) {
                return res.status(403).json({
                    mensagem:
                        "Seu perfil não tem permissão para realizar essa alteração de status."
                });
            }
        }

        // Se o usuário não corresponder a nenhum perfil permitido,
        // bloqueia a operação e retorna erro de autorização.
        else {
            return res.status(403).json({
                mensagem: "Perfil de usuário sem permissão."
            });
        }

        // Atualiza o status da demanda no banco de dados.
        // Também atualiza a data e o horário da última modificação.
        // A demanda continua armazenada no banco, sem exclusão física.
        await conexao.execute(
            `
                UPDATE DEMANDAS
                SET
                    STATUS = :status,
                    DATA_ATUALIZACAO = SYSTIMESTAMP
                WHERE ID = :demandaId
            `,
            {
                // Novo status que será salvo no banco.
                status,

                // ID da demanda que será atualizada.
                demandaId
            },
            { autoCommit: false } // A confirmação será feita depois do registro no histórico.
        );

        // Registra a alteração na tabela HISTORICO_DEMANDAS.
        // Armazena quem realizou a mudança, qual campo foi alterado,
        // o valor anterior e o novo valor.
        await registrarHistorico(
            conexao,
            demandaId,
            usuarioIdNumero,
            "status",
            demanda.status,
            status
        );

        // Confirma as operações realizadas no banco.
        // Tanto a atualização do status quanto o registro do histórico
        // são salvos juntos.
        await conexao.commit();

        // Busca novamente a demanda para recuperar os dados atualizados.
        const demandaAtualizada = await buscarDemanda(
            conexao,
            demandaId
        );

        // Retorna uma resposta de sucesso com os dados da demanda atualizada.
        return res.status(200).json({
            mensagem: "Status atualizado com sucesso.",
            demanda: demandaAtualizada
        });

    } catch (erro) {
        // Se ocorrer algum erro, desfaz as operações ainda não confirmadas.
        if (conexao) {
            await conexao.rollback();
        }

        // Exibe o erro no terminal para ajudar na identificação do problema.
        console.error("Erro ao alterar status:", erro);

        // Retorna uma resposta informando que ocorreu um erro no servidor.
        return res.status(500).json({
            mensagem: "Erro ao alterar o status da demanda."
        });

    } finally {
        // Fecha a conexão com o Oracle, independentemente
        // de a operação ter sido concluída ou ter apresentado erro.
        if (conexao) {
            await conexao.close();
        }
    }
});

// Exporta o router para que essas rotas possam ser utilizadas pelo servidor.
export default router;
