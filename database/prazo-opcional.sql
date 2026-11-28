-- Substituído por migracao-oracle.sql, que inclui alteração segura de nulabilidade.
SELECT COLUMN_NAME, NULLABLE FROM USER_TAB_COLUMNS
WHERE TABLE_NAME='DEMANDAS' AND COLUMN_NAME='PRAZO_FINALIZACAO';
