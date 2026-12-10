# Clévia · Caderno de viagens a dois

## O que vai para cada serviço

| Componente | Responsabilidade | Onde roda |
|---|---|---|
| Next.js | Tela de entrada, catálogo, cartões, álbum e filtros | GitHub Pages, como arquivos estáticos |
| Django + REST | Valida as duas contas, recebe as imagens, protege a leitura e atualiza os registros | Render ou outro host Python |
| PostgreSQL | Metadados, credenciais protegidas pelo Django e permissões | Projeto Supabase dedicado |
| Álbum privado | Arquivos de fotos e retrato | Tabela privada no PostgreSQL, sem URL pública e sem chave S3 |

**Não existe servidor Next no GitHub Pages.** `next build` gera `out/`. O frontend chama a API Django por HTTPS. Não use Server Actions, API Routes ou otimização de imagem no servidor Next com essa configuração.

**O GitHub recebe apenas os fontes e a interface estática, nunca as memórias.** A foto real é enviada depois de entrar e não faz parte do desenvolvimento ou da demonstração publicada. Senhas, chaves administrativas, arquivos SQLite, diretório de mídia e exportações ficam fora do repositório. A origem do frontend é explicitamente permitida no backend. A API valida a conta em cada operação; CORS não é o mecanismo de autorização.

**Sem servidor pago inicialmente:** GitHub Pages em repositório público (código e logo somente), Render Free para Django e Supabase Free para dados. Não use o disco local do Render para fotos ou banco: é efêmero. Render Free adormece depois de 15 minutos sem tráfego, e a primeira abertura pode demorar. O Supabase Free tem limites próprios e pode pausar após uma semana de inatividade. Esses serviços e cotas podem mudar; confirme o plano antes de criar recursos. Não compartilhe o repositório existente se ele contiver dados privados.

## Publicação em ordem

1. Confirme o repositório e se ele já publica outro site. Preserve ramos, arquivos e configuração de Pages que existam.
2. Configure banco separado, com um esquema que pertença somente à conta SQL da Clévia, e use `CLEVIA_MEDIA_MODE=database`. Só configure valores secretos no painel do servidor, nunca em variáveis `NEXT_PUBLIC_*`. Rode migrações e prepare as duas contas com senhas diferentes; não abra cadastro.
3. Verifique que a API responde em HTTPS. Configure `CLEVIA_API_URL` como variável do GitHub Actions, apontando para a origem do Django sem `/api` no fim. Aplique o workflow incluído apenas após autorizar o destino.
4. Em **Settings → Pages → Source**, escolha GitHub Actions. Rode manualmente **Publicar interface da Clévia**. Verifique o site pela URL final, incluindo o subdiretório do repositório.
5. Com dados fictícios, confirme: a primeira conta cria um lugar e sobe uma foto; a segunda conta vê os dois; uma janela sem login não vê registros nem arquivos; uma terceira conta fora do diário é recusada. Só depois adicione dados reais. Não use a foto existente como imagem pública de capa.
6. Faça backup privado do esquema PostgreSQL, incluindo as fotos. O álbum suporta até 160 MiB, além dos limites gerais da hospedagem. Verifique custo e armazenamento antes de expandir.

## Compatibilidade com a versão anterior

Este é um projeto separado do protótipo Vite 0.6. Nenhum banco, arquivo, Figma ou configuração de GitHub foi alterado. Não aponta, por padrão, para dados anteriores. Se o protótipo já tiver sido usado, inventarie e copie os dados de forma privada antes de trocar de backend.

[Next.js: exportação estática](https://nextjs.org/docs/app/guides/static-exports) · [Render Free](https://render.com/docs/free) · [Supabase Free](https://supabase.com/pricing)
