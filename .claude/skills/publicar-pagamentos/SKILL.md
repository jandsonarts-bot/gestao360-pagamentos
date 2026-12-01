---
name: publicar-pagamentos
description: Publica o Gestão360 (gestao360-pagamentos) no ar com backup, verificação de sintaxe e conferência ao vivo. Só quando o usuário pedir para publicar.
disable-model-invocation: true
---

# Publicar o Gestão360

Todo commit na branch `main` publica o app sozinho no Firebase Hosting (gestao360-pagamentos.web.app). Siga na ordem e pare se algo falhar.

1. **Backup antes de tudo**: `tar czf backup-AAAA-MM-DD.tar.gz --exclude=node_modules .` fora da pasta `public`. Confirme que o arquivo foi criado.
2. **Sintaxe**: rode `node --check` em cada `public/*.js` alterado. Se algum falhar, corrija e não publique.
3. **Resumo**: mostre ao usuário o que mudou (`git diff --stat`) e peça confirmação antes do commit.
4. **Publicar**: commit na `main` e push. Não use `--force`.
5. **Conferir ao vivo**: aguarde o deploy (GitHub Actions) e abra gestao360-pagamentos.web.app. Confirme que o app carrega, a tela alterada funciona e o console não tem erros.
6. **Relatar**: diga o que foi publicado e onde está o backup. Se der erro ao vivo, ofereça voltar ao commit anterior.

Nunca ative planos pagos nem gere cobrança sem pedir permissão.
