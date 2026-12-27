# Integração BRAPI — piloto de leitura

Reutiliza o Radar existente. Não muda banco, automações ou permissões. Não é um plugin do ChatGPT.
A API v2 oficial é https://brapi.dev/api/v2/stocks/quote?symbols=PETR4 (documentação https://brapi.dev/docs).
O servidor exige sessão existente e usa somente BRAPI_API_KEY, sem NEXT_PUBLIC_. Uma consulta de ticker por ação. Nenhum dado de carteira ou conta é enviado.

## Configuração no preview
1. Em Vercel, no projeto existente, Settings > Environment Variables, adicionar BRAPI_API_KEY apenas ao ambiente Preview. Colar o valor diretamente do dashboard brapi, não em chat ou Git.
2. Publicar o preview da branch. Entrar com a conta já autorizada e abrir Radar > Mercado financeiro.
3. Consultar PETR4 e um ticker que exige credencial (ex. WEGE3). Conferir preço, horário e data de consulta com a brapi. Sem segredo, deve aparecer mensagem explícita; rota sem sessão deve devolver 401.
4. Baixar JSON e enviar manualmente ao ChatGPT como primeiro teste de interoperabilidade.
5. Só após validação e aprovação, avaliar a disponibilização recorrente de snapshots via conector existente Google Drive/Gmail, respeitando licenciamento, cotas e segurança; não abrir API anônima nem guardar posição pessoal. O piloto não habilita isso automaticamente.

Sem chave real e sem preview validado, não declarar acesso autenticado concluído. Testes unitários usam respostas de exemplo; não substituem o teste de ponta a ponta.
