# Gráficos: `F1.chart.*`

`F1.chart.nome(elemento, dados, opcoes)` devolve `{destacar(id|null), atualizar(dados, opcoes), marcador(x, texto), destroy()}`.
O elemento é um `<div>` vazio comum (NÃO use `.painel__area`: o gráfico define a própria altura). Largura vem do contêiner.
Destrói sozinho ao trocar de página. Dica, teclado (Tab e setas), texto alternativo, estado vazio e "Ver os números em tabela" já vêm prontos.

**Item**: `id` = código do piloto (`"ver"`) ou slug da equipe (`"ferrari"`); nome, sigla, cor, traço do 2º piloto e link saem dele.
Dá para trocar: `equipe` (LAW nas etapas 12 a 14), `nome`, `curto`, `cor`, `traco`, `href` (`null` tira o link), `dica` (texto ou `F1.h`).
Para coisa que não é piloto nem equipe: `{rotulo:"China", curto:"CHN"}`. Valor `null` é buraco, nunca zero.

**Opções comuns**: `tabela:false` · `ajuda:false` ou texto · `titulo` (tabela e leitor de tela, não aparece na tela) · `alt` · `altura` (px ou
`(w)=>px` em `linhas` e `posicoes`; px em `dispersao` e nos de colunas) · `formato:(v)=>texto` · `vazio` e `vazioTexto` · `entrada:false`
· `aoEscolher(id)` (clique, no lugar do link; só nos gráficos de SVG).

Ajudantes: `F1.chart.eixoGPs()` = as 23 etapas de `base.gps` para o eixo x; `F1.chart.siglaGP("italian")` = `ITA`;
`F1.chart.deSessao(SESSAO, "gap"|"tempo"|"pos")` = SESSAO do contrato pronta para `linhas` (faixas, marcas, pneus, abandonos).

## 1. linhas
```js
F1.chart.linhas(el, { x: F1.chart.eixoGPs(), series: [{ id: "ant", valores: [0, 0, 7] }, { id: "ver", valores: [12, 30, null] }],
  fases: [{ nome: "Reação", de: 7, ate: 11 }], marcas: [{ x: 19, texto: "Título no México" }] },
  { inverter: true, rotuloY: "Pontos atrás do líder" });
// corrida: gap ao líder, com teto
const g = F1.chart.linhas(el, F1.chart.deSessao(d.corrida, "gap"), { grupo: "corrida", inverter: true, min: 0, teto: 90,
  rotuloY: "Segundos atrás do líder", formato: (v) => f.num(v, 0), formatoDica: (v) => f.dif(v) + " s" });
g.marcador(d.voltaMomento, "Momento decisivo");
// ritmo: só voltas limpas, média móvel de 5 (filtre as séries: até 6 fica legível)
F1.chart.linhas(el, F1.chart.deSessao(d.corrida, "tempo"), { inverter: true, media: 5, formato: (v) => f.volta(v, 1), formatoDica: (v) => f.volta(v) });
```
- Sem `x`, o eixo é de voltas. O primeiro valor é x = 1 (`x0` muda). Série: `limpa:[0/1]`, `fim:"abandono"` (desenha ×).
- `faixas:[{de,ate,estado:"sc|vsc|vermelha|chuva"}]`. `referencia:{y, texto}` = linha tracejada de meta ou média.
- `grupo:"nome"` liga cursor, destaque, isolamento e zoom entre `linhas`, `posicoes` e `estrategia` (esta recebe só cursor e destaque).
- Foco: até 8 séries, todas fortes; acima, as 6 primeiras. Mude com `foco:["ant","ver"]` ou `foco:false`.
- Mais: `max`, `media` (ímpar), `ponte` (buracos que a linha atravessa), `curva:"suave|reta"`, `zoom:false`, `valorNoFim:false`, `rotuloFim(serie,v)`, `margem:{esq,dir}`, `aoIsolar(ids)`, `aoZoom([a,b]|null)`.
- Métodos extras: `isolar(["ant","ver"])`, `intervalo(12, 15)` (apaga o resto do ano; bom para os capítulos; `intervalo(null)` desfaz), `zoom(a,b)`, `zoom(null)`.

## 2. posicoes
```js
F1.chart.posicoes(el, d.corrida, { grupo: "corrida" });   // pneu: true pinta a linha com a cor do pneu; paradas: false esconde
```
Recebe a SESSAO inteira. No rótulo, `7º → 9º` = cruzou em 7º e foi classificado em 9º.

## 3. estrategia
```js
F1.chart.estrategia(el, d.corrida, { grupo: "corrida" }); // undercuts: false | "todos" (padrão: só os que deram certo)
```

## 4. halteres
```js
F1.chart.halteres(el, etapas.map((e) => ({ id: e.gp, rotulo: F1.gp(e.gp).nome, curto: F1.chart.siglaGP(e.gp), de: e.grid, ate: e.chegada,
  fim: e.status === "abandonou" ? "abandonou" : null, href: "#corrida-" + e.gp })), { id: "ver" });        // colunas por etapa, cor do piloto
F1.chart.halteres(el, res.map((r) => ({ id: r.cod, de: r.grid, ate: r.pos })), { orientacao: "linhas" }); // uma linha por piloto
```
`rotulos:["Largada","Chegada"]`, `max:22`.

## 5. duelo
```js
F1.chart.duelo(el, { a: { id: "ant" }, b: { id: "rus" }, itens: [{ rotulo: "Classificação", a: 15, b: 8 },
  { rotulo: "Largada média", a: 2.4, b: 3.6, menor: true, formato: (v) => f.num(v, 1) }] });               // menor: ganha o menor
```

## 6. barras e divergentes
```js
F1.chart.barras(el, lista.map((p) => ({ id: p.cod, partes: p.fases, perdidos: 37 })),
  { partes: ["Etapas 1 a 6", "7 a 11", "12 a 15", "16 a 23"], perdidosNome: "Perdidos por abandono" });
F1.chart.barras(el, [{ id: "mercedes", partes: [442, 294], nomes: ["Antonelli", "Russell"] }], { modo: "pilotos", partes: ["1º piloto", "2º piloto"] });
F1.chart.barras(el, etapas.map((e) => ({ rotulo: "Itália", curto: "ITA", valor: 25, perdidos: 0, molhada: false })), { orientacao: "colunas", id: "ver" });
F1.chart.divergentes(el, [{ rotulo: "China", curto: "CHN", valor: -5 }], { id: "ver", pontas: ["ganhou", "perdeu"] }); // orientacao: "linhas" para pilotos
```
Barra simples: `valor` no lugar de `partes`. O total escrito não inclui os perdidos (aparecem ao lado como `+37`).

## 7. dispersao
```js
F1.chart.dispersao(el, [{ id: "ferrari", x: 0.35, y: 0.2 }], { melhorMenor: true, diagonal: true, rotuloX: "Mais rápido no sábado", rotuloY: "Mais rápido no domingo",
  dicaX: "Sábado", dicaY: "Domingo", formato: (v) => f.num(v, 1) + "%", quadrantes: ["Carro de domingo", null, null, "Carro de sábado"] });
```
`quadrantes`: cima esquerda, cima direita, baixo esquerda, baixo direita. Sem `diagonal`, a cruz fica na mediana (ou em `meioX`, `meioY`). `melhorMenor` põe o menor valor à direita e no alto.

## 8. ligacao
```js
F1.chart.ligacao(el, res.filter((r) => r.classificado).map((r) => ({ id: r.cod, de: r.posRitmo, ate: r.pos })), { rotulos: ["Por ritmo", "Chegada"], destaque: 3 });
```
Se mais de 8 linhas saírem fortes, suba `destaque` para 4 ou 5.

## 9. calor
```js
F1.chart.calor(el, { linhas: [{ id: "mercedes", valores: ritmo.mercedes.corrida }] }, { teto: 0.04, formato: (v) => f.pct(v, 1) });
```
`colunas` padrão = as 23 etapas; as molhadas saem hachuradas e fora da escala. Mais claro = melhor; `melhorMenor:false` inverte.

## 10. densidade e chances
```js
F1.chart.densidade(el, { bordas: D.bordas, linhas: P.map((p, i) => ({ id: p.cod, p: D.linhas[i], mediana: p.mediana, p10: p.p10, p90: p.p90 })) }, { limite: 10 });
const c = F1.chart.chances(el, P.map((p) => ({ id: p.cod, valor: p.titulo })), { limite: 8, max: 0.6 });
c.atualizar(P.map((p, i) => ({ id: p.cod, valor: cen.titulo[i], antes: p.titulo })));  // barras e posições animam; risco = valor anterior
```
Use `max` fixo em `chances` e `densidade` para comparar cenários na mesma escala. `densidade` é simulação: diga isso no título.

## 11. faixa23
```js
F1.chart.faixa23(el, etapas.map((e) => ({ gp: e.gp, pos: e.chegada, fim: e.status === "abandonou" })), { id: "ver", atual: "italian" });
F1.chart.faixa23(el, T.etapas.map((e) => ({ gp: e.gp, id: e.vencedor, marca: F1.driver(e.vencedor).sigla, forca: e.nota / 10, dica: "..." })));
```
Cada coluna liga para `#corrida-<gp>` (`href:null` desliga). `forca` 0..1 = altura. No celular vira duas fileiras.

## 12. mini
```js
F1.chart.mini(span, [25, 43, 61], { id: "ant" });          // tipo: "barras", largura, altura, min, max, inverter
```

## 13. perfil
```js
F1.chart.perfil(el, [{ rotulo: "Classificação", valor: 0.92, bruto: "+0,08%", outro: 0.8 }], { id: "ver", compara: "had" });
```
`valor` e `outro` = percentil 0..1, já com 1 = melhor. `pontas` muda os textos das extremidades.
