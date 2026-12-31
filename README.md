# Acolhe — Protótipo

Projeto de Elizeu Roberto Candido, construído com apoio de IA e revisado por ele.
Código aberto para estudo. **Somente dados fictícios** — nunca usar com dados reais de crianças neste protótipo.

## O que demonstra
- Cadastro de criança acolhida com campos condicionais (deficiência abre local de referência; "ainda sem local" vira pendência).
- Rede de referência da instituição (UBS/CRAS/SPVV) com exceção por criança.
- Visita supervisionada puxando só o nome da mãe daquela criança.
- Pseudonimização antes da conferência de coerência: a IA vê "Criança A" e "Genitora 1", reduzindo exposição; revisão humana antes do envio.
- Aprovação humana nomeada com hash da versão; editar depois invalida a aprovação.
- Documento final só depois da aprovação.

Regra central: redigir não é aprovar; aprovar não é agir.

## Como testar
Abra `index.html` no navegador. Não precisa instalar nada.

## Próximos passos combinados
1. Testar e corrigir com o Elizeu.
2. Publicar o código aberto no GitHub para o grupo de estudos ajudar.
3. Hospedar o protótipo na AWS (S3/Amplify + Lambda + DynamoDB), só dados fictícios, camada gratuita e alarme de faturamento de US$ 1.
