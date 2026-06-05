# Publicação do Guerra Brasil CRM

Esta pasta contém a versão publicável do CRM, com:

- login e sessão segura por cookie HTTP-only;
- perfis de administrador, gestor e usuário comercial;
- banco de dados SQLite persistente;
- backups automáticos;
- API protegida por permissões;
- PWA instalável;
- pacote Docker sem dependências externas.

## Identidade visual

A logomarca e a paleta principal seguem o Manual de Identidade Visual de Seguros:

- Grafite: `#2C2A29`
- Amarelo: `#FFC400`
- Azul: `#283382`

## Requisitos

- Docker e Docker Compose; ou
- Node.js 24 ou superior.

## Publicar com Docker

1. Duplique `.env.example` como `.env`.
2. Defina `ADMIN_EMAIL` e uma senha forte em `ADMIN_PASSWORD`.
3. Execute:

```bash
docker compose up -d --build
```

4. Configure o domínio HTTPS no proxy reverso.
5. Acesse o endereço HTTPS definitivo.
6. Entre com o e-mail e a senha definidos no `.env`.
7. Cadastre os usuários comerciais na tela **Equipe**.

O diretório `data/` deve permanecer montado em um disco persistente. Ele contém o banco e os backups.

## Publicar sem Docker

Defina as variáveis de ambiente e execute:

```bash
npm start
```

## HTTPS e domínio

Antes de liberar o uso da equipe, coloque o serviço atrás de um proxy reverso com HTTPS, como Nginx, Caddy, Traefik ou o proxy do provedor de hospedagem.

Em produção, `NODE_ENV=production` ativa cookies `Secure` e o cabeçalho HSTS. O acesso deve ser feito pelo endereço HTTPS definitivo.

Para um teste local temporário em `http://localhost:8080`, use `NODE_ENV=development`. Não use esse modo ao liberar o sistema para a equipe.

## Backup

O sistema cria backups SQLite automaticamente em `data/backups/`.

- Intervalo: `BACKUP_INTERVAL_HOURS`
- Retenção: `BACKUP_RETENTION_DAYS`
- Exportação manual: tela **Configurações**

Também é recomendável copiar a pasta `data/backups/` para outro armazenamento seguro.

## Primeira publicação

Use `SEED_DEMO_DATA=false` para iniciar sem clientes fictícios.

As credenciais de administrador são usadas apenas quando o banco ainda não existe. Depois do primeiro início, alterar o `.env` não troca a senha já gravada.

## Recuperar acesso do administrador

Se o banco já foi criado e o login do administrador não entra, ative temporariamente:

```bash
ADMIN_FORCE_RESET=true
ADMIN_NAME=Administrador Guerra Brasil
ADMIN_EMAIL=seu-email@empresa.com.br
ADMIN_PASSWORD=uma-senha-forte-com-12-ou-mais-caracteres
```

Depois faça um novo deploy. O sistema vai redefinir ou criar esse e-mail como administrador e encerrar sessões antigas.

Após conseguir entrar, volte `ADMIN_FORCE_RESET=false` e faça outro deploy. Isso evita que a senha seja redefinida novamente em reinicializações futuras.

## Verificação

```bash
npm run check
curl http://localhost:8080/api/health
```

Resposta esperada:

```json
{"status":"ok"}
```

## Checklist antes de liberar

- Use uma senha forte e exclusiva para o administrador.
- Ative HTTPS no domínio final.
- Confirme que o volume `data/` é persistente.
- Teste a restauração de um backup.
- Cadastre cada pessoa com seu próprio usuário.
- Mantenha o servidor e o Docker atualizados.
