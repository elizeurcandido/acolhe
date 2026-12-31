# Acolhe — Sistema (MVP, protótipo)

Projeto de Elizeu Roberto Candido, construído com apoio de IA e revisado por ele.
Código aberto para estudo. **Somente dados fictícios** — nunca usar com dados reais de crianças neste protótipo.

Regra central: redigir não é aprovar; aprovar não é agir.

## O que já funciona (abra `index.html` no navegador)
1. **Login fictício** do profissional (qualquer nome/senha; nada sai do navegador).
2. **Cadastro de criança** com campos condicionais:
   - deficiência abre local de referência; "ainda sem local" vira pendência visível;
   - medicação contínua permite selecionar um ou mais dias e registrar os horários; a ficha usa os horários válidos cadastrados;
   - visita supervisionada puxa automaticamente só o nome da mãe daquela criança, com dia/horário em tabela.
3. **PIA editável** em tabela: área, objetivo, ação, responsável, prazo e monitoramento (adicionar/excluir linhas).
4. **Relatório editável**, com rascunho gerado a partir do cadastro e do PIA.
5. **Pseudonimização com revisão humana**: nomes viram Criança A / Genitora 1 / Genitor 2; o texto pseudonimizado é editável e a conferência só libera após a revisão ser marcada. Pseudonimizar reduz a exposição, não garante anonimato.
6. **Conferência de coerência local**: idade incompatível com "adolescente", campos vazios, prazos vencidos/futuros incoerentes, nome real vazando no texto pseudonimizado.
7. **Conferência humana sem pendências e aprovação nomeada** com hash da versão exata; editar depois invalida a conferência e a aprovação automaticamente.
8. **Documento final imprimível/PDF** só após conferência atual e aprovação válida (hash igual ao aprovado).
9. **Desacolhimento** (inclusive evasão com pendência de B.O.) muda todos os monitoramentos do PIA para conclusivo.
10. **Cadastro, PIA principal e relatório salvos no navegador** (localStorage): rascunhos sem nome são preservados e falhas de salvamento são avisadas. Os campos da árvore, do PIA da família e das solicitações do juiz são temporários e não são vinculados a cada cadastro.
11. **PIA completo** usa os dados e as linhas do cadastro selecionado, sem acrescentar histórico fictício fixo.
12. **Documento do juiz**: o protótipo exibe o nome do arquivo selecionado, mas não lê nem importa o conteúdo; as respostas são preenchidas manualmente.

## Como testar
Abra `index.html` no navegador. Não precisa instalar nada nem de internet.

## Limites honestos
- Protótipo de estudo: sem servidor, sem contas reais, sem criptografia de ponta a ponta ainda.
- Dado real só depois de segurança provada, contrato e estrutura de operador sob LGPD/ECA.
- Próximos passos combinados: testar/corrigir com Elizeu, depois hospedar o protótipo (só dados fictícios) para teste.
