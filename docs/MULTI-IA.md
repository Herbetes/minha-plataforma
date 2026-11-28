# Trabalho em conselho de IAs

Este projeto é desenvolvido por mais de uma IA (Claude, Antigravity, ChatGPT,
Gemini e Manus). O código fica só aqui; a coordenação fica no Google Drive.
Cada IA trabalha numa branch com o próprio prefixo (`claude/`, `chatgpt/`,
`antigravity/`, `gemini/`, `manus/`).

**Pasta do conselho:** [minha-plataforma - Multi-IA](https://drive.google.com/drive/folders/1_W0skVhdG6tBoxPlxO0VGOKVrd7esuL7)

| Arquivo | Para quê |
|---|---|
| [00 Protocolo](https://docs.google.com/document/d/1BLd_Ue8lv-KrXxNHfQs5fFaYy_ASrGX9NFDTCOFAL0I/edit) | Regras, privacidade, quem é dono de quê |
| [01 Plano conjunto](https://docs.google.com/document/d/11YibHpSQ93OYCKoy3jVWII9LODjfkhVRArqDztwC38g/edit) | Estado atual e backlog (IDs `MP-xx`) |
| [02 Diário](https://docs.google.com/document/d/1fDQXbeXHH2pkxDQ740BbwHBM5mPSTX8jCwORxKhPxkc/edit) | Registro de cada sessão, mais novo no topo |
| [03 Conselho](https://docs.google.com/document/d/1YPlD9sJRFkiteqObW-owozxqNoroY-mgDyKWSfknPOQ/edit) | Rodadas de crítica e propostas |

Os mesmos endereços, em formato que uma IA ou um script lê sem interpretar
texto, estão em [`multi-ia.json`](multi-ia.json). Quem mudar um ID no Drive
atualiza os dois arquivos no mesmo PR.

## Documentos reais

`npm run test:reais` roda os leitores da VH contra extratos e planilhas de
verdade, guardados em `documentos-reais/extratos/` e
`documentos-reais/planilhas/`. Essa pasta está no `.gitignore` e não vai
para o Drive. Rode sempre que o banco ou a planilha mudar de formato. A saída
mostra só contagens, então pode ser colada no 02 sem expor ninguém.

## Regras que valem para o código

- Um repositório só. Cada IA trabalha em branch própria e abre PR.
- `npm run verificar` passa antes do PR (é o mesmo que o CI roda).
- Mudança de banco entra no `supabase/schema-*.sql` do módulo e depois em
  `npm run schema`. Nunca direto no painel do Supabase.
- O plano técnico é o [`ROADMAP.md`](ROADMAP.md). O 01 do Drive aponta para ele,
  não o substitui.
- Ao terminar uma sessão, registre no 02 o que mudou, com o commit ou o PR.
- Dados de locatário, CPF/CNPJ, extratos e chaves não vão para o Drive, para o
  repositório nem para prompts colados em outra IA.
