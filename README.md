# PocketPal — Olhos do Pip

PocketPal transforma um celular antigo em uma pequena companhia de tela cheia: a página inicial mostra somente os olhos animados do Pip. O menu discreto `•••` guarda instalação e conexão; a interface de controles é separada.

**Site:** [luiki457.github.io/Megabrain-Ai](https://luiki457.github.io/Megabrain-Ai/)
**Repositório:** [github.com/LUIKI457/Megabrain-Ai](https://github.com/LUIKI457/Megabrain-Ai)

## O que funciona

A publicação no GitHub Pages inclui olhos expressivos em tela cheia, instalação PWA, cache offline, controles remotos, temporizador de foco, notas locais e atalhos. Os caminhos usam `/Megabrain-Ai/`, o prefixo do site de projeto do GitHub Pages.

O visual dos olhos usa formas luminosas simples sobre fundo escuro, sem pupilas. A tela de controle (inclusive antes do pareamento) reúne emoções, olhar direcional, reações rápidas, frases prontas e falas digitadas; a aba “Personalização” escolhe cores automáticas ou personalizadas e o estilo das animações. Uma palavra-chave configurável pode acionar uma frase enquanto “Falar com o Pip” está ligado. As respostas e falas usam a síntese de voz nativa do aparelho (`speechSynthesis`), sem chamada de IA paga ou consumo de créditos de geração.

O pareamento remoto usa Supabase Realtime Broadcast e Presence. O site permanece estático: nenhum backend Node.js precisa rodar no GitHub Pages. O relay usa o projeto Supabase `Megabrain-Ai` já existente no plano Free; não cria tabelas nem grava notas ou comandos no banco. O SDK oficial é carregado pelo CDN do jsDelivr; a conexão de dois celulares requer internet.

## Custo e disponibilidade

O plano Supabase Free custa US$ 0 e inclui 2 milhões de mensagens Realtime por mês, até 200 conexões simultâneas e limite de 100 mensagens por segundo. Isso é amplo para dois celulares usando comandos ocasionais. O Supabase pode pausar projetos gratuitos após uma semana sem atividade; nesse caso a sincronização só volta depois que o projeto for reativado. [Preço e limites](https://supabase.com/pricing) · [Realtime](https://supabase.com/docs/guides/realtime/limits)

## Parear os celulares

1. Abra [a página pública](https://luiki457.github.io/Megabrain-Ai/) no celular que mostrará os olhos.
2. Toque no menu `•••` e escolha “Sincronizar celular novo”. O Pip gera um código aleatório de 10 dígitos.
3. No segundo celular, abra [`/Megabrain-Ai/control/`](https://luiki457.github.io/Megabrain-Ai/control/), escaneie o QR ou digite o código.
4. Use os botões de emoções, olhar, reações, frases e fala manual. Em “Personalização”, ajuste a aparência mesmo antes de parear. Para comandos por microfone ou palavra-chave, toque em “Falar com o Pip”; o navegador precisa oferecer reconhecimento de fala.

## Privacidade e segurança

O canal de pareamento é público para clientes Supabase, então trate o código de 10 dígitos como uma senha temporária: não o publique nem o envie a pessoas desconhecidas. Quem tiver o código enquanto a tela estiver aberta poderá enviar falas de até 160 caracteres e os comandos permitidos de piscada, expressão, reação, direção do olhar e aparência. O PocketPal transmite apenas o texto reconhecido/configurado, nunca o áudio. A captura e o processamento de voz seguem as regras do navegador e do serviço de reconhecimento que ele usa, que pode ser externo. Notas e tarefas não são transmitidas. A chave `sb_publishable_...` usada no cliente é publicável por definição; nenhuma chave secreta de servidor deve ser colocada no site.

Notas e tarefas ficam no armazenamento local. As preferências de aparência ficam salvas no controle e são enviadas ao celular dos olhos quando os aparelhos estão conectados. Os olhos, foco e notas continuam acessíveis offline depois que os arquivos do app forem carregados; parear aparelhos exige conexão com a internet.

## Estrutura

- `index.html` e `eyes/`: experiência eyes-only em tela cheia.
- `control/`: interface separada de pareamento, fala manual e por palavra-chave, emoções, reações, olhar, cores e animações.
- `focus/`, `notes/` e `shortcuts/`: ferramentas locais.
- `assets/` e `icons/`: estilos, scripts e ícones.
- `assets/js/supabase-config.js`: URL do projeto e chave publicável; sem segredos.
- `assets/js/realtime-socket.js`: adaptador Realtime para os comandos do app.
- `*.webmanifest` e `sw.js`: instalação e suporte offline no escopo `/Megabrain-Ai/`.
- `server.js` e `Dockerfile`: relay WebSocket opcional para quem preferir hospedar o backend por conta própria.
