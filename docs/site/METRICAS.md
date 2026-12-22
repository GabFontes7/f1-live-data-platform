# Métricas do portal v5

Regras gerais, válidas para tudo abaixo:

- Corrida = slug `-r`. Sprint nunca entra em ritmo, trocas, largada ou nota; só em pontos.
- Volta limpa = `is_representative`, volta > 1, pneu de pista seca, pista não molhada (`gold_track_state.is_wet_track`) e tempo até 107% da melhor volta da corrida.
- Resultado final = sempre `silver_results`. Posição na linha de chegada (`silver_laps`) é outra coisa, e a diferença entre as duas é notícia (seção 3.8).
- Teste usado para aceitar métrica de piloto: média nas etapas ímpares contra média nas pares (Spearman). Se não se repete, é fato da corrida, não qualidade do piloto.

**Defeitos da fonte que a tela precisa tratar**
1. México: a base só tem 56 das 71 voltas. Gráficos volta a volta param na 56, com aviso "dados de volta disponíveis até a 56". Resultado e margem (0,799 s) são oficiais.
2. Bahrein: o tempo acumulado de Leclerc tem cerca de 19,6 s a mais no fim (17º na volta 55; oficial 4º, a 7,3 s). O desvio aparece no período do safety car. Cortar a linha dele da volta 44 em diante nos gráficos de posição e gap.
3. `gold_track_state` marca VSC/SC em mais voltas do que o líder viveu (Barcelona: marca 38 a 42, a direção de prova acionou na 41). Para faixas e textos, usar as mensagens de `silver_race_control`.
4. Silverstone terminou sob safety car: a margem de 0,43 s não é disputa. Mostrar com a etiqueta "sob safety car" e fora do ranking de menor margem.

## 1. Veredito do que existe hoje
| Página | Bloco | Veredito | Por quê |
|---|---|---|---|
| Temporada | Pontos etapa por etapa | Manter, trocar para "distância para o líder" com opção de total | Total só mostra linhas subindo; a distância mostra 66 pontos virarem 25 até Silverstone |
| Temporada | Tabelas de pilotos e construtores | Manter | É a primeira coisa que o fã procura; marcar os dois pontos do fim (Red Bull 485 a 484, Norris 284 a 283) |
| Temporada | Vencedores de cada GP | Mudar: faixa de 23 etapas com vencedor, pole e nota | Sozinho é lista; junto conta a temporada |
| Temporada | Destaque "mais posições ganhas" (soma) | Cortar | Premia quem larga no fundo; usar melhor recuperação individual (Verstappen, 21º a 2º) |
| Temporada | Voltas na liderança; hat-trick e Grand Chelem | Manter, em recordes e como selo no GP | Antonelli liderou 491 voltas, Russell 275; mede domínio |
| Temporada | "Parada mais rápida" | Cortar | Mede pit lane e cronometragem, não mecânico; fica só mediana por equipe |
| Corridas | Calendário em cartões | Mudar: lista com traçado, vencedor, manchete e nota, ordenável | Hoje não ajuda a escolher o que ver |
| Corrida | Posição volta a volta | Manter | O melhor gráfico da F1 |
| Corrida | Tempo de volta bruto | Mudar: gap ao líder como padrão | Tempo bruto é espaguete; o gap mostra parada, SC e perseguição |
| Corrida | Estratégia | Manter, alinhada ao eixo de voltas do gráfico de posição | Pneu só se entende junto da posição |
| Corrida | Ritmo por stint | Mudar: ritmo corrigido (3.2) | Sem correção, o último stint sempre parece o melhor |
| Corrida | Trocas em pista | Manter só total por volta e quem passou quem | A lista completa não se lê |
| Corrida | Incidentes, punições, direção de prova | Fundir em uma linha do tempo de momentos | Três blocos contam a mesma história; o fã quer uns 8 eventos |
| Corrida | Setores | Mover para classificação | Na corrida, tráfego e pneu dominam o setor |
| Corrida | Quatro radares e reta mais longa | Cortar; velocidade máxima fica em equipes | Vácuo e asa distorcem uma corrida isolada |
| Corrida | Clima | Mudar: faixa de chuva atrás dos gráficos; temperatura vira uma linha de texto | Só importa quando muda a corrida |
| Corrida | Bandeiras azuis, voltas deletadas, dados brutos | Cortar | Nenhum fã pergunta |
| Classificação | Grid | Mudar: chamar "Resultado da classificação" e mostrar a largada real ao lado | Punição muda (Antonelli: 7º em Monza, largou em 19º; pole em Las Vegas, largou em 6º) |
| Corrida e classificação | Duelo de companheiros | Mover para piloto | Ali vira placar da temporada |
| Piloto | Contra o companheiro | Manter e pôr no alto | Mesmo carro: a comparação mais justa que existe |
| Piloto | Largada e chegada | Manter | Lê-se em segundos |
| Piloto | Pontos acumulados e sprints | Mudar: pontos por etapa em `#ano-`, sprint como marca | A curva repete a home; sprint vale ponto, não bloco |
| Equipes | Mapa de calor e evolução do ritmo | Manter a evolução; mapa vira alternância | A linha mostra a Red Bull chegando à Mercedes |
| Equipes | Pneus e estratégia por GP | Cortar da equipe | Pertence à corrida |

## 2. O que cada página mostra (em ordem)
**Temporada: como o ano foi decidido?**
1. Abertura: campeões, 442 pontos, 10 vitórias. Título na etapa 19 (México); construtores na 20 (São Paulo). Número grande e carro.
2. Os 8 capítulos (`editorial.json`) com a distância para o líder ao lado: linhas, destacando as etapas do capítulo.
3. As 23 etapas: faixa clicável com vencedor, pole e nota da corrida.
4. Classificação de pilotos e construtores: barras divididas por fase (etapas 1 a 6, 7 a 11, 12 a 15, 16 a 23). Da 12 em diante, Verstappen fez 232 pontos e Antonelli 223.
5. Ritmo das equipes por etapa: linhas, média de 3 etapas.
6. Pontos perdidos por abandono: barras.
7. Recordes: maior recuperação (Verstappen, +19), menor margem (Baku, 0,196 s), maior margem (Catar, 31,5 s).

**Corrida: o que decidiu este GP?**
1. Manchete, pódio, margem, nota e momento decisivo; a volta do momento fica marcada em todos os gráficos.
2. Posição volta a volta: linhas, com faixas de SC, vermelha e chuva.
3. Gap ao líder: linhas, eixo invertido, clique isola pilotos.
4. Estratégia: barras de stints no mesmo eixo de voltas, com undercuts marcados.
5. Ritmo corrigido contra resultado: dois eixos ligados (posição por ritmo, posição final).
6. Classificação: Q1/Q2/Q3, setores contra a pole e largada real. Tabela com roxo/verde/amarelo.
7. Linha do tempo: SC, vermelha, punições, abandonos, e quem perdeu posição nos comissários.

**Piloto: quão bom foi o ano dele?**
1. Pontos, posição, vitórias, pódios, poles, foto.
2. Contra o companheiro: placar de classificação, de corrida e ritmo mediano. Barra dividida.
3. Largada e chegada por etapa: haltere.
4. Ritmo contra resultado, média do ano: régua.
5. Conversão: pole em vitória, top 3 em pódio, pódios vindos de trás. Contagem, nunca só porcentagem.
6. Pontos perdidos por abandono, com a lista das corridas.
7. Melhor e pior fim de semana, com link.

**Temporada do piloto (`#ano-`): onde ganhou e perdeu pontos?**
1. Faixa de 23 etapas: classificação, largada, chegada, pontos, sprint.
2. Pontos por etapa em colunas, com os perdidos em contorno.
3. Distância para a pole (%) por etapa, molhadas em contorno.
4. Posição por ritmo e posição final por etapa.
5. Posições na 1ª volta por etapa: barras divergentes. É fato, não nota de largada.

**Equipes: quem tinha o carro e quem aproveitou?**
1. Construtores com pontos divididos por piloto: barra empilhada.
2. Ritmo de classificação contra ritmo de corrida: dispersão, uma marca por equipe.
3. Evolução do ritmo no ano: linhas.
4. Pontos perdidos por abandono e número de abandonos.
5. Boxes: mediana da diferença para a etapa, sem bandeira vermelha. Pontos com intervalo.
6. Velocidade máxima mediana na classificação: barras curtas.

**Previsão: quem começa 2027 na frente?**
1. Chance de título de pilotos e de construtores: barras com porcentagem.
2. Faixa provável de pontos: intervalo.
3. O que puxa a previsão: ritmo das últimas 8 etapas, abandonos, companheiro.
4. "E se": sem os abandonos, ou só com o ritmo do fim do ano.
5. O que o modelo não sabe: trocas de piloto, carros novos, evolução no inverno.

## 3. Métricas novas
Todas rodam no DuckDB em modo leitura. Números entre parênteses são saída real.

### 3.1 Gap ao líder
Diferença entre o instante em que o carro e o líder completam a mesma volta. Retardatário aparece com o tempo real, sem "+1 volta". Limitar o eixo a cerca de 90 s.
```sql
SELECT session_slug, driver_code, lap_number, session_time_seconds - min(session_time_seconds) OVER (PARTITION BY session_slug, lap_number) AS gap_s
  FROM silver_laps WHERE session_slug LIKE '%-r';
```
### 3.2 Ritmo corrigido e resultado contra o ritmo
Tempo de volta limpa mais 0,054 s por volta já percorrida, valor que desconta carro mais leve e pista mais aderente. O número é a mediana de 23 regressões, uma por GP (piloto, composto, volta e idade do pneu); a idade do pneu custa cerca de 0,04 s por volta. Ritmo do piloto = mediana, com mínimo de 20 voltas. A mais forte das métricas: ímpares contra pares, 0,98. A posição por ritmo e a posição final têm correlação 0,86; o que sobra é estratégia, azar ou punição.
```sql
WITH v AS ( SELECT l.*, min(lap_time_seconds) OVER (PARTITION BY session_slug) AS melhor
  FROM gold_representative_laps l JOIN gold_track_state t USING (session_slug, lap_number)
  WHERE session_slug LIKE '%-r' AND is_representative AND lap_number > 1 AND compound IN ('SOFT','MEDIUM','HARD') AND NOT t.is_wet_track), p AS (
  SELECT session_slug, driver_code, median(lap_time_seconds + 0.054 * (lap_number - 1)) AS ritmo
  FROM v WHERE lap_time_seconds < melhor * 1.07 GROUP BY ALL HAVING count(*) >= 20)
  SELECT session_slug, driver_code, ritmo - min(ritmo) OVER (PARTITION BY session_slug) AS atras_s,
  rank() OVER (PARTITION BY session_slug ORDER BY ritmo) AS pos_ritmo, finishing_order FROM p JOIN silver_results USING (session_slug, driver_code);
```
### 3.3 Undercut e overcut
Dois carros a até 3,5 s na volta anterior à primeira parada; o outro para 1 a 5 voltas depois; nada de SC, VSC, vermelha ou pista molhada no meio. Compara-se a diferença antes e uma volta depois da segunda parada. Undercut: quem parou antes estava atrás e saiu na frente (28 de 68 tentativas, 41%). Overcut: quem ficou mais tempo estava atrás e saiu na frente (12 de 78; vários são parada lenta do rival, então dizer "ganhou nos boxes").
```sql
WITH s AS ( SELECT session_slug s, driver_code d, lap_number v FROM silver_laps JOIN gold_track_state t USING (session_slug, lap_number)
  WHERE session_slug LIKE '%-r' AND is_in_lap AND NOT is_wet_track AND neutralisation IN ('green','yellow')),
  x AS (SELECT session_slug s, driver_code d, lap_number n, session_time_seconds t FROM silver_laps), par AS (
  SELECT a.s, a.d AS parou_antes, b.d AS parou_depois, a.v AS volta_a, b.v AS volta_b, a0.t - b0.t AS antes, a1.t - b1.t AS depois
  FROM s a JOIN s b ON a.s = b.s AND a.d <> b.d AND b.v BETWEEN a.v + 1 AND a.v + 5 JOIN x a0 ON a0.s = a.s AND a0.d = a.d AND a0.n = a.v - 1
  JOIN x b0 ON b0.s = a.s AND b0.d = b.d AND b0.n = a.v - 1 JOIN x a1 ON a1.s = a.s AND a1.d = a.d AND a1.n = b.v + 1
  JOIN x b1 ON b1.s = a.s AND b1.d = b.d AND b1.n = b.v + 1 WHERE abs(a0.t - b0.t) <= 3.5 AND NOT EXISTS (
  SELECT 1 FROM gold_track_state t WHERE t.session_slug = a.s
  AND t.lap_number BETWEEN a.v AND b.v + 1 AND (t.is_wet_track OR t.neutralisation IN ('safety_car','vsc','red'))))
  SELECT *, CASE WHEN antes > 0 AND depois < 0 THEN 'undercut' WHEN antes < 0 AND depois > 0 THEN 'overcut' END AS resultado FROM par;
```
### 3.4 Pontos perdidos por abandono
Pontos da melhor posição nas duas últimas voltas completas, menos o que o piloto somou. É "o que estava na mão", não o que faria. Abandono na 1ª volta não conta (Verstappen em Mônaco e Zandvoort, Russell em Spa, Leclerc em Monza): listar ao lado. Por equipe: Mercedes 58, Ferrari 39, Red Bull 33, McLaren 32.
```sql
WITH pts(pos, v) AS (VALUES (1,25),(2,18),(3,15),(4,12),(5,10),(6,8),(7,6),(8,4),(9,2),(10,1)),
  u AS (SELECT session_slug, r.driver_code, r.team_name, r.points, min(l.position) AS pos
  FROM silver_results r JOIN silver_laps l USING (session_slug, driver_code) WHERE session_slug LIKE '%-r' AND r.status = 'Retired'
  AND l.lap_number BETWEEN r.laps_completed - 1 AND r.laps_completed GROUP BY ALL) SELECT driver_code, sum(coalesce(v, 0) - points) AS perdidos
  FROM u LEFT JOIN pts USING (pos) GROUP BY 1 ORDER BY 2 DESC;
```
### 3.5 Conversão
Pole é o mais rápido da classificação; "largou em 1º" é outra contagem. Antonelli: 8 poles, 6 vitórias com elas; Russell 6 e 3; Norris 4 e 3; Verstappen 2 e 2. Verstappen tem 8 pódios largando fora do top 3, o maior número. Quem largou em 1º venceu 15 de 23.
```sql
SELECT r.driver_code, count(*) FILTER (qualifying_position = 1) AS poles,
  count(*) FILTER (qualifying_position = 1 AND r.finishing_order = 1) AS pole_e_vitoria,
  count(*) FILTER (r.grid_position <= 3 AND r.finishing_order <= 3) AS top3_e_podio,
  count(*) FILTER (r.grid_position > 3 AND r.finishing_order <= 3) AS podio_de_tras FROM silver_results r JOIN gold_qualifying_result q
  ON q.driver_code = r.driver_code AND q.session_slug = regexp_replace(r.session_slug, '-r$', '-q')
  WHERE r.session_slug LIKE '%-r' GROUP BY 1 ORDER BY 2 DESC;
```
### 3.6 Nota da corrida (0 a 10)
Média de cinco percentis entre os 23 GPs, sem voltas neutralizadas: trocas em pista por volta; trocas de líder em pista; parte das voltas com o 2º a menos de 1 s; maior recuperação até o top 10; margem final (pior nota se acabou sob SC). Mostrar sempre os cinco componentes. Las Vegas 9,5, Monza 8,7, Spa 7,8; Madri 1,5. Limite: não enxerga perseguição sem ultrapassagem (Áustria leva 2,4 apesar do 1,6 s final). Por isso o nome na tela é "nota de movimento".
```sql
WITH g AS (SELECT session_slug, lap_number, neutralisation IN ('green','yellow') AND lap_number > 1 AS livre,
  neutralisation FROM gold_track_state WHERE session_slug LIKE '%-r'), t AS (SELECT session_slug, count(*) FILTER (is_on_track) AS trocas,
  count(DISTINCT lap_number) FILTER (is_on_track AND position_taken = 1) AS lider
  FROM gold_position_changes JOIN g USING (session_slug, lap_number) WHERE livre GROUP BY 1),
  d AS (SELECT session_slug, lap_number, min(session_time_seconds) FILTER (position = 2)
  - min(session_time_seconds) FILTER (position = 1) AS gap FROM silver_laps GROUP BY 1, 2),
  c AS (SELECT session_slug, count(*) AS voltas, avg((gap < 1)::INT) AS colado FROM d JOIN g USING (session_slug, lap_number) WHERE livre GROUP BY 1),
  f AS (SELECT session_slug, arg_max(neutralisation, lap_number) AS fim FROM g GROUP BY 1),
  r AS (SELECT session_slug, max(grid_position - finishing_order) AS rec FROM silver_results WHERE finishing_order <= 10 GROUP BY 1),
  b AS (SELECT session_slug, trocas / voltas AS tv, lider, colado, rec,
  CASE WHEN fim IN ('safety_car','vsc') THEN 99 ELSE winning_margin_seconds END AS mg
  FROM t JOIN c USING (session_slug) JOIN f USING (session_slug) JOIN r USING (session_slug) JOIN gold_session_profile USING (session_slug))
  SELECT session_slug, round(2 * (percent_rank() OVER (ORDER BY tv) + percent_rank() OVER (ORDER BY lider)
  + percent_rank() OVER (ORDER BY colado) + percent_rank() OVER (ORDER BY rec)
  + percent_rank() OVER (ORDER BY mg DESC)), 1) AS nota FROM b ORDER BY nota DESC;
```
### 3.7 Volta ideal na classificação
Soma dos melhores setores do piloto no Q3, comparada com a melhor volta. Uma linha de texto, só quando muda a história: Russell teria a pole em Monza (deixou 0,153 s) e em São Paulo (0,244 s), Antonelli no Canadá, Verstappen no México, Hamilton em Singapura.
```sql
SELECT session_slug, driver_code, min(lap_time_seconds) AS melhor, min(sector1_seconds) + min(sector2_seconds) + min(sector3_seconds) AS ideal
  FROM silver_laps JOIN gold_qualifying_segments g USING (session_slug, driver_code, lap_number)
  WHERE session_slug LIKE '%-q' AND g.segment_number = 3 AND NOT is_deleted GROUP BY ALL HAVING melhor IS NOT NULL ORDER BY session_slug, ideal;
```
### 3.8 Decidido nos comissários
Tempo oficial menos o gap na linha = punição somada depois. Sai em múltiplos de 5 s, o que confirma o dado. Mônaco: Gasly cruzou em 3º e caiu para 7º, e Hadjar herdou o pódio. Las Vegas: Leclerc de 6º para 10º. Ignorar México e Leclerc no Bahrein.
```sql
WITH u AS (SELECT session_slug, driver_code, lap_number, position,
  session_time_seconds - min(session_time_seconds) OVER (PARTITION BY session_slug, lap_number) AS gap,
  max(lap_number) OVER (PARTITION BY session_slug) AS fim FROM silver_laps WHERE session_slug LIKE '%-r')
  SELECT session_slug, driver_code, position AS na_linha, finishing_order, round(time_seconds - gap) AS punicao_s
  FROM u JOIN silver_results USING (session_slug, driver_code) WHERE lap_number = fim AND finishing_order > 1 AND time_seconds - gap > 4
  AND session_slug NOT LIKE '%mexico%';
```

## 4. Descartadas
- **Nota de consistência**: não se repete (0,16). Mede tráfego. Não publicar ranking.
- **Nota de largada**: ganho na 1ª volta contra o esperado para a vaga também não se repete (0,16). Fica o fato, por etapa (Sainz ganhou 44 no ano).
- **Gestão de pneu por piloto**: repetição média (0,57), mas mistura carro, tráfego e ritmo escolhido. Só como inclinação do stint na página da corrida.
- **Especialista em chuva**: só São Paulo (37% das voltas) e o início do Bahrein. Duas corridas não fazem ranking.
- **Undercut por piloto**: 28 casos no ano inteiro. Vale na corrida, não na carreira.
- **Momento decisivo automático**: a última troca de líder falha em Baku, Mônaco e Áustria. Fica o texto do `editorial.json`.
