# Sistema visual do portal: "longa exposição"

Base pronta: `index.html`, `css/base.css`, `js/core.js`, `js/trails.js`. Não edite esses arquivos: componha com eles.
Exemplo mínimo de página (`js/pages/<nome>.js`):

```js
(function () {
  "use strict";
  const { h, f, ui } = F1;
  F1.page("piloto", {
    title: (cod) => F1.driver(cod).completo,          // texto ou função(param)
    load: (cod) => ["pilotos", "piloto-" + cod],      // lista, lista com "{param}" ou função(param)
    render(root, cod, ctx) {
      if (!(F1.data.base.pilotos || {})[cod]) ctx.naoEncontrado();
      ctx.equipe(F1.driver(cod).equipe);              // a página inteira assume a cor da equipe
      F1.render(root, h`...`);
    },
  });
})();
```

## Rotas e dados
- `#nome` ou `#nome-param`: o corte é no PRIMEIRO hífen (`#corrida-sao-paulo` = página `corrida`, param `sao-paulo`).
  `equipes.js` registra duas páginas: `equipes` e `equipe`. Nunca dê a um elemento um `id` igual a uma rota.
- `F1.load("gp-italian")` injeta `data/gp-italian.js`, que precisa fazer `F1.data["gp-italian"] = {...}`. Retorna Promise com o dado.
  `base` já está carregado. Arquivo ausente em página com param vira "não encontrado"; sem param vira erro com "tentar de novo".
- `ctx`: `param`, `signal`, `on(el, evento, fn)` (remove sozinho), `aoSair(fn)`, `titulo(t)`, `equipe(slug)`, `naoEncontrado()`.
  `F1.canvas`, `trails`, `tween`, `linhaTempo` e `tip.bind` se desligam sozinhos ao trocar de página.
- `F1.go("#pilotos")` navega. Links normais `<a href="#...">` bastam. Foco, scroll e transição são automáticos.
- CSS só da sua página: `F1.css("corrida", ".minha-classe{...}")` (uma vez, camada própria; prefixe as classes).

## API
| Chamada | Retorno / uso |
|---|---|
| F1.h\`...\` | HTML com escape automático; aceita arrays, `F1.h` aninhado; null/true/false somem (0 aparece). Atributos sempre entre aspas |
| `F1.raw(s)`, `F1.render(el, html)` | HTML confiável seu; escreve no elemento |
| `f.volta(83.504)` `f.dif(.123)` | `1:23,504` · `+0,123` (2º argumento = casas) |
| `f.num(n,casas)` `f.pontos(n)` `f.pct(.123,1)` | `f.pct` recebe FRAÇÃO 0..1; positivo minúsculo vira `<1%` |
| `f.ord(1)` `f.ord(1,true)` `f.plural(n,"vitória","vitórias")` | `1º` · `1ª` · `3 vitórias` |
| `f.data` `f.dataCurta` `f.dataLonga` `f.duracao(s)` | `8 de março` · `08 mar` · com ano · `1h23min`. Nulo vira `–` em todos |
| `F1.team(slug)` | `{slug, nome, cor, logo, carro, href}`. A cor vem do sistema, NÃO do banco |
| `F1.driver(cod, equipe?)` | `{cod, sigla, nome, sobrenome, completo, numero, equipe, time, cor, traco, foto, rosto, href}`. Passe `equipe` quando ela mudou (LAW etapas 12 a 14) |
| `F1.gp(gp)` `F1.photo(cod, equipe, "corpo"/"rosto")` `F1.slug(txt)` | linha de base.gps ou null · url (sem arquivo: silhueta) · `Red Bull Racing` → `redbullracing` |
| `F1.canvas(el, (g,w,h,{t,dt,reduzido}) => bool)` | 2D em px CSS; retorne true para pedir outro quadro. `{redraw, destroy}` |
| `F1.tween({from,to,ms,ease,on,done})` `F1.spring(v, vel)` | anima; `s.to = x; s.step(dt)` true enquanto move, valor em `s.v` |
| `F1.tip.show(html, {x,y} ou el)` `.hide()` `.bind(el, ev => html ou null)` | dica única. Sem JS: `data-dica="texto"` em qualquer elemento (focável, se for o único acesso) |
| `F1.segmento(rótulo, [[valor,texto]], valor, visível?)` | HTML; ouça `change` e leia `e.target.value` |
| `F1.abas(el, {aoMudar(idPainel), lembrar})` | `lembrar:"chave"` guarda a aba ao voltar. `{ir(id)}` |
| `F1.linhaTempo(el, {min,max,valor,texto(v),aoMudar(v),segundos,fluido})` | play + slider. `{set, sincronizar(v), tocar, parar, valor}`; `sincronizar` não chama aoMudar |
| `F1.ordenavel(table)` | cabeçalho com `<button>`; célula com `data-v` numérico |
| `F1.anunciar(txt)` `F1.reduzido()` `F1.busca()` | leitor de tela · movimento reduzido · abre a busca |

## Tokens
- Fundo `--asfalto` `-2` `-3` `-4`; linhas `--linha` `--linha-forte`; texto `--t1` (principal) `--t2` (apoio) `--t3` (mínimo legível).
- `--team`: única cor forte. Vem de `data-team="ferrari"` em qualquer elemento, ou da página via `ctx.equipe`.
- Reservadas: `--melhor` roxo (mais rápido de todos), `--pessoal` verde, `--lento` amarelo; `--perigo` para abandono. Pneus `--pneu-soft` etc.
- Tipo: `--f-titulo` (Saira, `font-stretch` 50% a 125%) e `--f-texto`; tamanhos `--tx-xs/s/m/l`, `--tt-s/m/l/xl`. Mínimo 12 px.
- Espaço `--e1`..`--e8`, `--goteira`, `--largura`; tempo `--d1/d2/d3`, `--curva`.
- Em canvas, use `F1.team(x).cor` e `Saira`; cinzas `#b0b6bd` (texto), `#868c93` (eixo), `rgba(255,255,255,.12)` (grade).

**Cores de equipe.** 11 cores não se separam só no matiz (menos ainda para daltônicos), então rótulo direto é obrigatório.
Alpine é rosa, Williams azul-céu, Red Bull azul-royal, Racing Bulls azul-gelo, Haas branco, Cadillac champanhe, Audi cobre.
**2º piloto = traço interrompido**, sempre: `F1.driver(c).traco` (true para todos menos o maior pontuador da equipe). Em canvas `setLineDash([10,5])`.

## Layout
```html
<header class="abertura"><h1>Frase que diz a conclusão</h1><p>Apoio</p></header>
<section class="sec">            <!-- título em cima; .sec--junto aproxima da anterior -->
  <div class="sec__cab"><h2>Título é uma frase</h2><p>Como ler.</p></div> ...conteúdo...
</section>
<section class="sec sec--lado">  <!-- título fixo à esquerda (4/9); + .sec--inversa põe à direita -->
  <div class="sec__cab">...</div><div>...</div></section>
<section class="sec sec--larga"> <!-- sangra até a borda: gráficos panorâmicos -->
<div class="sec__cab sec__cab--linha"> <!-- título e apoio lado a lado -->
<div class="colunas">  <div class="colunas colunas--desiguais">  <div class="pilha">
```
Varie: não use a mesma variante em três seções seguidas.

## Componentes
```js
ui.heroi({ equipe, foto: d.foto, nome: "Kimi", sobrenome: "Antonelli", serie: pontosPorEtapa,
  linha: h`<b>12</b><img src="${d.time.logo}" alt="">Mercedes`, numeros: ui.numeros([...]) })
// serie: cada etapa vira uma passada de luz, mais forte quanto mais pontos. Equipe: carro: true, foto: t.carro
ui.numeros([{ valor: "442", rotulo: "pontos", maior: true }, { valor: "1,9", unidade: "s", rotulo: "..." }]) // até 5, um "maior"
ui.piloto({ cod, equipe, pos: 1, valor: "442", unidade: "pts", frac: 1, sub })  // dentro de <div class="pilotos">
ui.eq(cod, equipe)      ui.pneu("SOFT", usado)      ui.pneuNome("SOFT")      ui.delta(+3)
ui.sequencia({ href, rotulo: "Etapa 12", titulo: "Holanda" }, null)      ui.vazio("Título", "Por quê")
```
```html
<!-- tabela de cronometragem: densa, sempre dentro de .rolagem -->
<div class="rolagem"><table class="tempos"><caption>...</caption>
 <thead><tr><th class="pos">Pos</th><th>Piloto</th><th class="so-largo">Equipe</th><th class="n"><button>Volta</button></th></tr></thead>
 <tbody><tr data-team="mercedes"><td class="pos">1</td><th scope="row">${ui.eq("ant")}<a href="#piloto-ant">Antonelli</a></th>
 <td class="so-largo fraco">Mercedes</td><td class="n melhor" data-v="83.504">1:23,504</td></tr></tbody></table></div>
<!-- .n número à direita · .so-largo some no celular · .fixa coluna presa · tr.ativo · .melhor .pessoal .lento -->

<figure class="painel"><div class="painel__cab"><h3>Título do gráfico</h3>
  <div class="legenda"><span data-team="mercedes"><i></i>Antonelli</span><span data-team="mercedes" data-traco><i></i>Russell</span></div></div>
  <div class="painel__area" style="--alt:20rem"><canvas></canvas></div></figure>
<!-- legenda clicável: <button aria-pressed="true" data-team="..."><i></i>Nome</button> -->

<div class="abas"><button role="tab" id="a1" aria-controls="p1">Ritmo</button>...</div><div id="p1">...</div>
<a class="botao" href="#x">Ação</a> <button class="botao botao--leve">Secundária</button> <select class="escolha">...</select>
<p class="nota"><b>Ressalva.</b> Etapas molhadas ficam fora das médias de ritmo.</p>
<!-- utilitários: .sr (só leitor de tela) .num .cor .fraco .apoio -->
```

## Rastros de luz (herói da home)
```js
root: h`<div class="palco"><div class="palco__texto"><h1>...</h1><p>...</p></div>
  <div class="rastros"><canvas></canvas></div></div><div class="palco__pe"><div id="tempo"></div></div>`
const r = F1.trails(canvas, [{ id, nome, curto: "ANT", cor, traco, valores: [25, 43, null], href }],
  { eixo: gps.map((g) => ({ curto: g.nome, nome: "GP " + g.nome })), rotulo: "Pontos acumulados por piloto",
    aoAvancar: (p) => lt.sincronizar(p * n) });
r.progresso(0..1); r.destacar("ant" | null);
```
- `n` valores = `n` etapas; o zero da largada é acrescentado. null mantém o valor anterior. Só serve para série que começa em 0 e cresce.
- Outras opções: `unidade`, `formato`, `max`, `linhas`, `rotulos`, `intro` (ms; 0 desliga), `area`, `aoEscolher(id)`, `aoPassar(id, etapa)`.
- Ligado à linha do tempo: `linhaTempo(el, {max: n, fluido: true, aoMudar: (v) => r.progresso(v / n), ...})`.
- H1 do palco com até ~35 caracteres (duas linhas); o céu à esquerda é o espaço dele. No máximo um `trails` por página.
- `.rastros` sozinho (sem palco) aceita `style="--alt:30rem"`.

## Faça
- Título diz a conclusão ("Verstappen venceu cinco das oito últimas"), com número saído do dado; o texto de apoio diz como ler.
- Um elemento dominante por tela; o resto menor e mais quieto. Espaço e linha fina separam blocos.
- Estado ativo e proporção = linha de luz. Alvo de toque de 44 px. Todo gráfico tem dica e um texto ou tabela equivalente.
- Teste em 1440, 768 e 390 px, com teclado e com `prefers-reduced-motion`.

## Não faça
- Cartão com borda ou fundo em volta de cada coisa, grade de cartões iguais, sombra decorativa, gradiente em texto.
- Rótulo miúdo em caixa alta sobre título, numeração 01/02/03, emoji, travessão longo.
- Cor de equipe como enfeite, ou roxo/verde/amarelo fora do sentido de cronometragem.
- Brilho em texto. Luz só em dado, estado ativo e herói. `innerHTML` com dado sem `F1.h`.
- "Ultrapassagens": é "trocas de posição em pista".
