# Fluxo de homologação (backlog → ambiente de teste → produção)

Toda mudança nova é feita numa branch `hml/bac-NNN` (NNN = número do item no
backlog), nunca direto em `main`.

1. A branch é enviada ao GitHub. A Vercel cria sozinha uma cópia completa do
   site (preview), com selo "AMBIENTE DE HOMOLOGAÇÃO".
2. O item vai para **Em homologação** no `/adm/backlog` (botão "Liberar para
   homologação" ou `node --env-file=.env scripts/hml-liberar.mjs BAC_NNN`).
3. Quem testa abre o ambiente pelo botão "Abrir homologação" e decide:
   - **Homologado ✓**: o adm junta a branch em `main` pela API do GitHub e a
     Vercel publica em produção. O item vira Concluído.
   - **Não homologado**: abre o campo de motivos. Depois, "Iniciar ajustes"
     (Realização de ajustes) e "Liberar para homologação" de novo. Cada volta
     é um ciclo novo, com todo o histórico no item.
4. Se a publicação falhar (conflito, branch ausente), o item fica em
   "Homologado · publicando" com a causa no histórico; dá para tentar de novo.

Configuração: variável `GITHUB_TOKEN` (fine-grained, só o repositório
`hce-app`; Contents read/write, Deployments read) nas variáveis de ambiente da
Vercel, somente em Production. O token nunca entra no código.

Atenção: a homologação usa o mesmo banco da produção. Pagamentos de teste só
com as chaves sandbox do Asaas.
