# Rastreio de notebooks (Gestão360 > Patrimônio > Rastreio)

Os notebooks vêm da seção "Notebooks" do Patrimônio. Cada notebook roda um agente que avisa o Firebase
quando muda de Wi-Fi/lugar e a cada 15 minutos. O app mostra a sala (pelo ponto de Wi-Fi), a situação, a bateria e o horário.

Tudo no plano gratuito: o agente só grava quando algo muda (cerca de 100 gravações por notebook por dia; o limite grátis é 20 mil/dia no projeto).

## Colocar no ar
1. Publicar o app e as regras: `publicar-tudo.bat` (o `publicar.bat` já envia `firestore:rules`).
2. No app: Patrimônio > Rastreio > "Marcar a escola pelo GPS" (estando na escola).
3. Patrimônio > Rastreio > "Instalar nos notebooks": copie o comando do Windows, troque `PAT-0000` pelo patrimônio do notebook e rode no PowerShell como Administrador (pasta `agente-rastreio/windows`).
4. Chromebook: Google Admin > Chrome > Apps e extensões: instale a pasta `agente-rastreio/chromebook` (empacotada) e cole a política que o app mostra.
5. Patrimônio > Rastreio > Pontos de Wi-Fi: ligue cada BSSID a uma sala (o app lista os que os notebooks já viram).

## Limites
- Windows precisa de Localização do Windows ativada para o `netsh` informar o BSSID.
- Chromebook não informa o ponto de Wi-Fi: usa a geolocalização do ChromeOS (precisão menor).
- Desligado ou sem internet: fica a última posição conhecida ("Sem sinal há X").

## Segurança
- Só o dono (e a equipe dele) lê as posições. O token dos agentes fica em `rastreio/{dono}/seg/token`, que só o dono lê.
- O agente só grava no próprio documento de aparelho e só nos campos permitidos (veja `firestore.rules`).
