# Monitor de uptime (BAC_164)

Objetivo: ser avisado na hora, por e-mail, se o site ou o banco caírem.
Contexto: prevenção definida no incidente INC_001 (queda do "Na Mídia" por
limite do plano gratuito do Neon).

Por que um serviço externo: o Sentinela (`/adm/sentinela`) roda 2 vezes por dia e
guarda os incidentes no próprio banco. Com o banco fora, ele não consegue
registrar nem avisar. Um monitor de fora do sistema não depende do banco.

## O que monitorar

| Monitor | Endereço | Regra de "caiu" |
|---|---|---|
| Saúde do site e do banco | `https://www.hcegastronomia.com/api/health` | Resposta **não contém** `"db":"connected"`, ou não responde em 30 s |
| Página crítica do INC_001 | `https://www.hcegastronomia.com/na-midia` | Status diferente de 200 |

Use sempre `www`. O endereço sem `www` responde com redirecionamento (308) e
pode gerar falso alerta.

## O que o `/api/health` devolve

- Tudo certo: HTTP 200 e `{"status":"ok","db":"connected","latencyMs":47,...}`.
- Banco com erro de conexão: HTTP 503 e `"db":"disconnected"`.
- Banco sem resposta em 8 s: HTTP 503 e `"db":"timeout"`.
- A resposta nunca vai para cache e nunca mostra host, senha ou mensagem de
  erro do banco.

O monitor deve usar a checagem **por palavra-chave** (texto na resposta), não só
o status HTTP. Assim o alerta dispara também se alguém mudar a rota sem querer.

## Passo a passo (UptimeRobot)

Escolhido por ser simples. O plano gratuito permite uso comercial, não pede
cartão e inclui monitor por palavra-chave, checagem a cada 5 minutos, alerta por
e-mail e o aplicativo de celular (conferido em uptimerobot.com/pricing em
05/12/2026). Antes de alertar, ele refaz a checagem de outros data centers, o que
evita alarme falso.

1. Crie a conta em uptimerobot.com com o e-mail que vai receber os alertas
   (ver "Quem recebe") e confirme o e-mail.
2. Clique em **New monitor** e escolha o tipo **Keyword**.
3. Endereço: `https://www.hcegastronomia.com/api/health`.
4. Palavra-chave: `"db":"connected"` (com as aspas, sem espaços).
5. Regra: alertar quando a palavra **não existir**.
6. Intervalo: 5 minutos.
7. Em alertas, marque o e-mail.
8. Salve. Crie o segundo monitor, tipo **HTTP(s)**, para
   `https://www.hcegastronomia.com/na-midia`, esperando status 200.
9. Instale o aplicativo do UptimeRobot no celular e entre com a mesma conta.
10. Teste o alerta (ver abaixo) antes de dar o item por concluído.

Os nomes dos botões podem mudar um pouco com o tempo. O que importa é o tipo
(palavra-chave), o endereço, a palavra e a regra "alertar quando não existir".

### Como testar o alerta

Edite o monitor e troque a palavra-chave por `"db":"teste-de-alerta"`. Em até um
intervalo, o monitor deve marcar queda e mandar o e-mail. Volte a palavra-chave
correta e confira o aviso de recuperação.

## Quem recebe

O plano gratuito não tem assentos extras para outras pessoas: o alerta vai para o
e-mail da conta. Para mais de uma pessoa receber, use um endereço que encaminhe
para todos (lista ou grupo de e-mail da HCE) como e-mail da conta. Assim o alerta
não depende de uma só caixa.

O plano gratuito não envia WhatsApp. Para WhatsApp seria preciso um plano pago
ou um serviço intermediário; decidir depois, se e-mail e celular não bastarem.

## Custo no Neon

Um acesso a cada 5 minutos mantém o banco acordado quase o tempo todo (o Neon
suspende o computador do banco depois de alguns minutos sem uso). No plano pago,
isso consome horas de computação do ciclo. Depois da primeira semana com o
monitor ligado, olhe o consumo em `/adm/sentinela`. Se subir demais, aumente o
intervalo para 10 ou 15 minutos.

## Quando o alerta chegar

1. Abra `https://www.hcegastronomia.com/api/health` no navegador.
2. Leia o campo `db`:
   - `disconnected` ou `timeout`: veja o projeto no console do Neon (cota de
     computação, banco suspenso, instabilidade do provedor).
   - Página não abre: veja o painel da Vercel (último deploy, erro de build) e a
     página de status da Vercel.
3. Se for cota do Neon, siga o caminho do INC_001: subir o plano.
4. Registre o que houve em `/adm/incidentes`.
