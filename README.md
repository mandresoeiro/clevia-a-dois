# Clévia — Roteiros a Dois

Um diário de viagens só para duas pessoas. Novo projeto em **Next.js + React** e **Django + Django REST Framework**. O backend contém as regras de privacidade; as fotos não são parte do site gerado. Consulte [ARQUITETURA.md](ARQUITETURA.md) para publicar e entender os limites do gratuito.

## Painel com cadastro direto

O painel mantém o visual editorial escolhido: sidebar à esquerda no computador, capas grandes de dois lugares e lista de passeios recentes. Toque em **Cadastrar lugar** para registrar um passeio direto. **Diário de bordo** continua em uma aba própria. Não existe um cadastro de viagens ou paradas nesta versão. No celular, abra a sidebar pelo botão **Menu**.

A opção de guardar o álbum no banco usa uma migração adicional. Rode `python manage.py migrate` antes de publicar. Se você já guarda fotos em outro backend, faça a migração dos arquivos antes de mudar o modo de mídia.

## Diário de bordo

Em **Registrar café**, a categoria Cafés já vem selecionada e a data começa em hoje, mas pode ser alterada. O registro pode ser um passeio avulso. Depois do nome e da localização, use os campos opcionais **O que pedimos**, **O que achamos** e **Voltaríamos?** As duas contas veem e editam o mesmo relato, e as fotos continuam no álbum do passeio. A aba **Diário de bordo** reúne os registros que já têm algum relato; nenhum conteúdo fica público.

Quem já usava o banco Django v1 deve rodar `python manage.py migrate` antes de publicar a interface nova. A migração mantém os passeios, as fotos e as anotações existentes e adiciona apenas campos opcionais. A estrutura de viagens com paradas da prévia visual ainda não faz parte deste pacote.

## Rodar no computador

Requisitos: Python 3.12, Node.js 24 e dois terminais. No Windows, os comandos abaixo funcionam no WSL. A versão local guarda fotos e registros no computador; use dados fictícios enquanto testa.

**Terminal 1 — API Django**

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
export DJANGO_DEBUG=1
python manage.py migrate
python manage.py set_member 1 conta1@example.test
python manage.py set_member 2 conta2@example.test
python manage.py runserver 127.0.0.1:8000
```

O comando de cada conta pede uma senha em modo privado. Os e-mails acima são exemplos; não cole senhas no código, no GitHub ou no chat.

**Terminal 2 — Next.js**

```bash
cd frontend
npm ci
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000 npm run dev
```

Abra http://localhost:3000. Para conferir a interface estática antes de publicar, use `NEXT_PUBLIC_API_URL=http://127.0.0.1:8000 npm run build` e sirva o diretório `out/` com um servidor estático local. Não abra `index.html` com duplo clique.

## Variáveis do Django na hospedagem

| Variável | Valor esperado |
|---|---|
| `DJANGO_DEBUG` | `0` |
| `DJANGO_SECRET_KEY` | Valor aleatório exclusivo, guardado por quem administra o servidor |
| `DJANGO_ALLOWED_HOSTS` | Host do backend, sem `https://` |
| `CLEVIA_FRONTEND_ORIGINS` | Origem exata da interface, como `https://usuario.github.io`, sem rota ou caminho |
| `DATABASE_URL` | Conexão PostgreSQL com SSL; no Supabase, use modalidade compatível com a rede do host |
| `CLEVIA_MEDIA_MODE` | `database`: fotos no PostgreSQL, sem chave S3 e sem links públicos |

No host Python, construa a partir da pasta `backend` com `python -m pip install -r requirements.txt`. Para iniciar, rode migrações e depois `gunicorn journal.wsgi:application --bind 0.0.0.0:$PORT`. Rode o comando `set_member` apenas em um terminal de administração confiável com acesso ao banco, depois das migrações. Não exponha senhas em variáveis públicas ou logs. Para a integração com GitHub Pages, siga [ARQUITETURA.md](ARQUITETURA.md).

## Testes

- No backend local: `DJANGO_DEBUG=1 python manage.py test`.
- Na raiz do projeto: `python integration/smoke.py` com uma API local e as duas contas **de teste**. O script espera `CLEVIA_TEST_ONE_EMAIL`, `CLEVIA_TEST_ONE_PASSWORD`, `CLEVIA_TEST_TWO_EMAIL` e `CLEVIA_TEST_TWO_PASSWORD` no ambiente local. Cria e remove um passeio com uma imagem fictícia.
- Antes de usar fotos reais na nuvem, repita o teste de privacidade com contas de teste no endereço final. O pacote não inclui senhas, fotos pessoais nem recursos já provisionados.


## Nós Dois — Encontros a dois

O novo painel **Encontros a dois** fica dentro da sessão das duas contas. Crie
um roteiro com data, horário, local, checklist, orçamento (valores desconhecidos
ficam em aberto), notas e convite. Salve o roteiro para que a outra conta possa
abrir e editar. Depois de viver o encontro, registre o pedido e as impressões
para criar uma memória no diário. A conclusão é idempotente.

Importe ou exporte um roteiro em JSON pelo painel. O GitHub contém apenas o
código, nunca os arquivos de roteiro, as fotos nem as memórias reais.
Após atualizar o backend, rode `python manage.py migrate` antes de publicar a
nova interface. Valide as duas contas e a recusa de acesso sem autenticação.

## Nós Dois — versão aberta, sem login

Acesse `/encontros/` no GitHub Pages. Esta página é independente da API Django:
todos os dados são mantidos exclusivamente no armazenamento local do navegador.
O código publicado não contém encontros reais nem dados pessoais. Importe o roteiro
JSON em privado ou abra um link de compartilhamento (os dados ficam no fragmento
do endereço, não são enviados ao servidor). Quem recebe o link vê o roteiro.
Exporte backups e importe-os em outros aparelhos; não há sincronização automática.
O diário autenticado original permanece separado e não tem suas permissões alteradas.
O workflow Pages publica automaticamente alterações nesta página independente.
