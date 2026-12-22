# Portal v5: brief do gerente

Dono: Gabriel. Público: fã de F1 que gosta de dados. Idioma da interface: português do Brasil, com
acentos, sem emojis, sem travessões longos, sem jargão de banco ("warehouse", "delta") na tela.
Pedido: "usável, bonito e futurista, usando o poder máximo do HTML". Sem IA dentro do código do
portal: tudo é SQL, estatística comum e JavaScript escrito à mão.

## Arquitetura (decidida, não mudar)

- `src/f1platform/site/` gera uma pasta estática `site/` a partir de `data/warehouse.duckdb`
  (comando `f1-site`). O portal antigo (`report.py`, `portal.py`, `reports/`) fica INTOCADO.
- Um único `index.html`, aplicação de página única com rotas por hash SIMPLES (só letras, dígitos e
  hífen, nunca `#/x`, `=` ou `?`): `#temporada` (início), `#corridas`, `#corrida-<gp>`, `#pilotos`,
  `#piloto-<cod>`, `#ano-<cod>` (temporada do piloto, etapa por etapa), `#equipes`, `#equipe-<slug>`,
  `#previsao`. `<gp>` = slug sem "2026-" e "-grand-prix" (ex.: `italian`, `sao-paulo`), `<cod>` minúsculo.
- Tem que abrir com duplo clique (`file://`): NADA de fetch, ES modules, CDN ou rede. Scripts
  clássicos em IIFE sobre `window.F1`. Dados em `data/*.js` que fazem `F1.data.<chave> = {...}`;
  os pesados (um por GP) são carregados sob demanda injetando `<script>` (`F1.load(chave)`).
- Sem bibliotecas. Canvas 2D, SVG, WebGL à mão, View Transitions, `@property`, container queries,
  `:has()`, `<dialog>`, scroll-driven animations são bem-vindos (com fallback). Fontes locais woff2.
- Python 3.10+, ruff (linha 100, regras E,F,I,UP,B), pytest. Só duckdb/pandas/stdlib em runtime
  (numpy vem com pandas). Comentários no código em inglês, como o resto do repo.
- JS sempre escapa texto vindo de dados. Nada quebra com null.

## Direção de arte: "longa exposição"

Foto noturna de longa exposição de uma corrida: o carro some e fica o rastro de luz. Os DADOS são os
rastros. Fundo quase preto de asfalto, neutro e levemente quente, textura mínima. A única fonte de
cor forte são as cores das equipes, e cada página assume a cor da sua entidade (`--team`). Texto branco
frio. O roxo/verde/amarelo da cronometragem (mais rápido da sessão / melhora pessoal / mais lento)
são reservados para esse significado. Tipografia: Saira variável (eixo wdth, expandida nos títulos e
números, condensada nas tabelas) + uma sans legível no corpo; números tabulares.
Futurista = HUD de precisão, profundidade, movimento e luz com propósito. NÃO é: grade de
cartõezinhos com borda, gradiente roxo, neon em tudo, brilho em texto, glassmorphism genérico,
rótulo minúsculo em caixa alta em cima de cada bloco, números 01/02/03.
Tema escuro único (é uma cena noturna). Contraste AA. `prefers-reduced-motion` respeitado. Funciona
em 390 px, 768 px e 1440 px sem rolagem horizontal da página. Teclado funciona.

## Dados e armadilhas

- Banco: `data/warehouse.duckdb` (abrir read_only). 23 GPs, 52 sessões (Q, R e 6 sprints S).
  Sessão de corrida = slug terminando em `-r`; `session_kind='race'` INCLUI sprint, não usar.
- Sem telemetria/GPS. Há tempo de volta, 3 setores, instante de fim de volta (`session_time_seconds`),
  posição por volta, pneu, boxes, 4 radares, clima, direção de prova.
- "Trocas de posição em pista", nunca "ultrapassagens" (ADR 0006). Parada sob bandeira vermelha não é
  parada. Compostos fora de SOFT/MEDIUM/HARD/INTERMEDIATE/WET são ignorados. Etapa molhada fora das
  médias de ritmo. LAW correu na Red Bull nas etapas 12 a 14 (HAD ausente, TSU na Racing Bulls);
  OCO saiu após a 18ª, HIR fez a 19ª, CAM a 20ª em diante.
- GP do Bahrein foi disputado em Sepang, na Malásia (é o dado oficial), pista `my-1999`.
- Traçados reais: `/tmp/circ/circuits.geojson` (bacinger/f1-circuits, MIT).
- Fotos 2026 prontas em `src/f1platform/site/assets/img/` (`pilotos/<cod>-<equipe>.webp` corpo, fundo
  transparente, `pilotos/rosto-<cod>-<equipe>.webp` 160x160, `carros/<equipe>.webp`, `equipes/<equipe>.webp` logo).
- Análises anteriores: `/mnt/project-files/analise/*.md` (várias pendências já resolvidas na v4).

## Regras para cada agente

- Mexa só nos arquivos que são seus. Não faça commit. Não fale com o usuário (nenhuma ferramenta
  hearthbot), não use o computador dele. Rascunhos em /tmp/<seu-papel>/.
- Todo número afirmado tem que sair de uma consulta que você rodou.
- Navegador: playwright com `executable_path='/usr/bin/google-chrome'`. Olhe as telas que fizer.
- Economize: não releia arquivos grandes inteiros, não repita testes sem mudança. Se travar no mesmo
  problema 3 vezes, pare e relate.
- Resposta final: até 25 linhas, só o que o gerente precisa.
