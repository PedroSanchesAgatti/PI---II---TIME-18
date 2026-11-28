-- PI II Time 18 - Migração incremental do esquema informado pela equipe.
-- Alterações assistidas. Execute na conexão PI (F5 no SQL Developer),
-- depois de conferir o usuário e exportar/guardar um backup das seis tabelas.
-- DDL Oracle faz COMMIT implícito; não existe rollback geral deste script.
-- Não apaga tabelas, não insere dados fictícios e não modifica senhas.
WHENEVER SQLERROR EXIT SQL.SQLCODE
SET SERVEROUTPUT ON
SELECT USER AS ESQUEMA_ATUAL FROM DUAL;
-- Confere a estrutura mínima antes de qualquer ALTER TABLE.
DECLARE
    n NUMBER;
BEGIN
    SELECT COUNT(*) INTO n FROM USER_TABLES
    WHERE TABLE_NAME IN ('USUARIOS','PROJETOS','USUARIO_PROJETO','DEMANDAS','COMENTARIOS','HISTORICO_DEMANDAS');
    IF n <> 6 THEN RAISE_APPLICATION_ERROR(-20010,'Esquema incorreto ou incompleto. Não execute a migração.'); END IF;
    SELECT COUNT(*) INTO n FROM USER_TAB_COLUMNS WHERE
        (TABLE_NAME = 'DEMANDAS' AND COLUMN_NAME IN ('PRAZO_FINALIZACAO','DATA_ATUALIZACAO','STATUS')) OR
        (TABLE_NAME = 'HISTORICO_DEMANDAS' AND COLUMN_NAME IN ('VALOR_ANTERIOR','VALOR_NOVO'));
    IF n <> 5 THEN RAISE_APPLICATION_ERROR(-20011,'Colunas esperadas não encontradas.'); END IF;
END;
/
-- Prazo opcional, preservando prazos existentes.
DECLARE
    n NUMBER;
BEGIN
    SELECT COUNT(*) INTO n FROM USER_TAB_COLUMNS WHERE TABLE_NAME='DEMANDAS' AND COLUMN_NAME='PRAZO_FINALIZACAO' AND NULLABLE='N';
    IF n > 0 THEN EXECUTE IMMEDIATE 'ALTER TABLE DEMANDAS MODIFY (PRAZO_FINALIZACAO NULL)'; END IF;
END;
/
-- Histórico deve comportar o texto completo das descrições anteriores e novas.
DECLARE
    n NUMBER;
BEGIN
    FOR c IN (SELECT COLUMN_NAME, DATA_LENGTH, CHAR_USED FROM USER_TAB_COLUMNS WHERE TABLE_NAME='HISTORICO_DEMANDAS' AND COLUMN_NAME IN ('VALOR_ANTERIOR','VALOR_NOVO') AND DATA_TYPE='VARCHAR2') LOOP
        IF c.DATA_LENGTH < 4000 THEN
            EXECUTE IMMEDIATE 'ALTER TABLE HISTORICO_DEMANDAS MODIFY (' || c.COLUMN_NAME || ' VARCHAR2(4000 BYTE))';
        END IF;
    END LOOP;
END;
/
-- Índices auxiliam consultas e chaves estrangeiras sem alterar dados.
DECLARE
    PROCEDURE criar(p_nome VARCHAR2, p_tabela VARCHAR2, p_coluna VARCHAR2) IS n NUMBER;
    BEGIN
        SELECT COUNT(*) INTO n FROM USER_IND_COLUMNS WHERE TABLE_NAME=p_tabela AND COLUMN_NAME=p_coluna AND COLUMN_POSITION=1;
        IF n=0 THEN EXECUTE IMMEDIATE 'CREATE INDEX '||p_nome||' ON '||p_tabela||'('||p_coluna||')'; END IF;
    END;
BEGIN
    criar('IX_PI_DEM_PROJETO','DEMANDAS','PROJETO_ID');
    criar('IX_PI_DEM_RESP','DEMANDAS','RESPONSAVEL_ID');
    criar('IX_PI_DEM_PRAZO','DEMANDAS','PRAZO_FINALIZACAO');
    criar('IX_PI_UP_PROJETO','USUARIO_PROJETO','PROJETO_ID');
    criar('IX_PI_COM_DEMANDA','COMENTARIOS','DEMANDA_ID');
    criar('IX_PI_COM_USUARIO','COMENTARIOS','USUARIO_ID');
    criar('IX_PI_HIST_DEMANDA','HISTORICO_DEMANDAS','DEMANDA_ID');
    criar('IX_PI_HIST_USUARIO','HISTORICO_DEMANDAS','USUARIO_ID');
END;
/
-- O backend grava autoria e histórico na mesma transação. Não criar outro
-- gatilho de auditoria: ele duplicaria os registros ou perderia o autor real.
-- As proteções a seguir valem também para DML executado fora do sistema.
CREATE OR REPLACE TRIGGER TRG_PI_DEMANDA_REGRAS
BEFORE INSERT OR UPDATE OR DELETE ON DEMANDAS
FOR EACH ROW
BEGIN
    IF DELETING THEN
        RAISE_APPLICATION_ERROR(-20020,'Demanda não pode ser excluída. Utilize cancelamento.');
    ELSIF INSERTING THEN
        IF :NEW.STATUS IS NULL THEN :NEW.STATUS := 'Aberta'; END IF;
        IF :NEW.STATUS <> 'Aberta' THEN RAISE_APPLICATION_ERROR(-20021,'Demanda deve iniciar Aberta.'); END IF;
        :NEW.DATA_CRIACAO := SYSTIMESTAMP;
        :NEW.DATA_ATUALIZACAO := :NEW.DATA_CRIACAO;
    ELSE
        IF :NEW.STATUS <> :OLD.STATUS AND NOT (
            (:OLD.STATUS='Aberta' AND :NEW.STATUS IN ('Em andamento','Cancelada')) OR
            (:OLD.STATUS='Em andamento' AND :NEW.STATUS IN ('Em revisão','Cancelada')) OR
            (:OLD.STATUS='Em revisão' AND :NEW.STATUS IN ('Em andamento','Concluída','Cancelada'))
        ) THEN RAISE_APPLICATION_ERROR(-20022,'Transição de status inválida.'); END IF;
        :NEW.DATA_CRIACAO := :OLD.DATA_CRIACAO;
        :NEW.DATA_ATUALIZACAO := SYSTIMESTAMP;
    END IF;
END;
/
CREATE OR REPLACE TRIGGER TRG_PI_HIST_PROTEGER
BEFORE UPDATE OR DELETE ON HISTORICO_DEMANDAS
FOR EACH ROW
BEGIN
    RAISE_APPLICATION_ERROR(-20023,'O histórico de demandas deve ser preservado.');
END;
/
-- Falha explicitamente se algum gatilho foi criado inválido.
DECLARE n NUMBER;
BEGIN
    SELECT COUNT(*) INTO n FROM USER_OBJECTS WHERE OBJECT_TYPE='TRIGGER' AND OBJECT_NAME IN ('TRG_PI_DEMANDA_REGRAS','TRG_PI_HIST_PROTEGER') AND STATUS='VALID';
    IF n <> 2 THEN RAISE_APPLICATION_ERROR(-20024,'Gatilho inválido. Consulte USER_ERRORS antes de prosseguir.'); END IF;
    DBMS_OUTPUT.PUT_LINE('Migração concluída. Execute verificacao-oracle.sql.');
END;
/
