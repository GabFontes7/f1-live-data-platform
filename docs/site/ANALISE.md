# Análise para o portal v5: qualidade, achados e campos

Base: `data/warehouse.duckdb`, 23 GPs + 6 sprints, 29.066 voltas de corrida e sprint, 7.669 de classificação.
IC = intervalo de 95% por reamostragem de GPs. "Neutralizada" = SC, VSC ou vermelha.

## Resumo para o gerente

1. **O replay é viável.** O instante de fim de volta existe em 100% das voltas, é sempre crescente, não há volta pulada nem
   duplicada, e ordenar por `session_time_seconds` reproduz exatamente a coluna `position` em todas as sessões.
2. **Bahrein está errado para o Leclerc**: o relógio dele está 19,57 s atrasado a corrida toda. Ele termina em 17º no gráfico e foi 4º.
   O erro também infla as trocas de posição em pista. Correção exata na regra 1.
3. **México para na volta 56 de 71.** As 15 voltas finais não existem no banco. O resultado oficial existe. Precisa de aviso na tela.
4. **Baku, volta 36: 16 "paradas" que não são paradas** (safety car mandou todos pelo pit lane). Estão em `gold_season_pit_stops`.

## Parte A. Regras de tratamento

"R" = 23 corridas, "S" = 6 sprints. A ordem importa: aplicar 1 a 4 antes de calcular qualquer coisa.

| # | Problema | Linhas e onde | Regra |
|---|---|---|---|
| 1 | Relógio do LEC deslocado +19,57 s | 55 voltas, só `bahrain-r`. Prova: a entrada no box dele fica 19,6 s fora do padrão nas 4 paradas; na chegada, 26,84 s medidos contra 7,258 s oficiais | Subtrair **19,57** de `session_time`, `lap_start`, `pit_in` e `pit_out` do LEC e refazer `position` por rank do tempo em cada volta. Validado: a ordem final bate com a oficial para os 19 que terminaram. Inversões de ordem envolvendo LEC (fora de voltas de box) caem de 36 para 12; refazer `gold_position_changes` dessa corrida (hoje 39 das 136 trocas em pista envolvem LEC) |
| 2 | Corrida sem o final | `mexico-city-r`: dados até a volta 56 (14 carros) ou 55 (5 carros), de 71 | `lastDataLap=56`. Replay e gráficos param ali com o aviso "cronometragem disponível até a volta 56"; depois mostra o resultado oficial. Voltas na liderança, volta mais rápida (HAM, volta 50), pneus e paradas são parciais: marcar. Fora de qualquer estatística de "volta final" |
| 3 | Buraco de tempo na bandeira vermelha | 4 corridas. Vermelha até a primeira saída do box: Holanda 1.657 s (volta 2), Itália 1.885 s (volta 3), Mônaco 2.100 s (volta 68). México: buraco de 2.219 a 2.307 s antes da volta 46. Formato A (Holanda, Itália, México): `lap_start` ≠ fim da volta anterior (20, 21 e 14 linhas). Formato B (Mônaco voltas 67/68, México volta 45): a volta "dura" até 2.295 s | Relógio de replay sem o buraco: cortar de `última entrada no box após a vermelha + 5 s` (os carros levam 96 a 144 s para chegar) até `primeira saída de box da relargada − 10 s`, e mostrar um marcador "corrida interrompida N min". `t_vermelha` = `epoch(message_time) − (epoch(lap_start_date) − lap_start_seconds)`; esse deslocamento é constante por sessão. Na busca da saída, exigir `> t_vermelha + 600 s` (no México há uma parada normal às 4.560 s; a primeira saída real é às 6.782,9 s, dos carros com volta a menos). Fim de volta que caia dentro do corte (só ALO v3 e LEC v2 em Monza) vai para a borda. Nunca calcular ritmo nem diferença por volta aqui |
| 4 | Volta de abandono inventada | 43 voltas `is_reconstructed` (39 R, 4 S), posição nula, sem setores; em 36 o fim foi preenchido com exatamente 150 s | Não desenhar até a linha. O carro segue no ritmo da volta anterior e some com fade até no máximo 60% da volta; marcador de abandono. Posição = nula, não "último". Nunca contar em `laps` (`laps_completed` já exclui: 1 a menos) |
| 5 | Tempo de volta nulo | 181 R, 136 S. Sprint: volta 1 nula em todos os carros (130 linhas, 6 sprints). R: relargadas (Itália 49, Holanda 30, México 19, Mônaco 23), Bahrein volta 2 (15) | Para replay e diferença: usar `session_time − lap_start`, que nunca falta. Para ritmo: descartar. Sprint volta 1: exibir `session_time − lap_start − 0,25` com "aprox." |
| 6 | Volta 1 sem setor 1 | 493 R + todas as S. Nulos em geral (R): S1 632, S2 44, S3 94 | Se faltar setor, dividir a volta pela fração mediana da pista (voltas `is_representative`). Ex.: Monza S1 32,8%, S1+S2 67,0%; Suzuka 36,8% e 81,0%. S1+S2+S3 = volta em 100% dos casos completos |
| 7 | Largada do Bahrein | `lap_start` da volta 1 (8.760,7 s) está 19,3 s **depois** da largada implícita nos tempos de volta (21 carros; o do LEC só parece certo porque o relógio dele está deslocado) | Usar `t0 = 8.741,4 s` como largada de todos, já com a regra 1 aplicada. Só o início muda, os fins de volta estão certos. Nas outras corridas `lap_start` da volta 1 está ~0,24 s antes: ignorar |
| 8 | Entrada no box antes ou depois da linha | Bahrein (Sepang) 69 de 73 e Holanda 46 de 68: o carro cruza a linha e **depois** registra a entrada (−13,2 s e −0,4 s) | Não supor `pit_in < fim da volta`. Tratar box como intervalo absoluto `[pit_in, pit_out da volta seguinte]`, que pode atravessar a linha. Toda entrada tem saída, exceto quando o carro abandona (56 casos, todos na última volta do piloto) |
| 9 | Passagem pelo box sem parar | Baku volta 36: 16 carros, ~15 s (15 deles sem troca de pneu detectável), "ALL CARS THROUGH THE PIT LANE" | Excluir de paradas e de estratégia e unir os dois stints. Manter no replay. Não usar "idade do pneu continuou" como regra geral: há 54 casos fora de Baku e o dado não separa jogo usado de passagem sem troca. Mônaco volta 72 (RUS) é drive-through |
| 10 | Tempo de box impossível | Holanda: COL 12,1 s (volta 8) e LIN 12,2 s (volta 5), mediana 18 s. Miami: BOT 17,0 s (volta 30) | Fora de rankings de parada quando delta < −5 s. Continua contando como parada |
| 11 | Carro parado na garagem e que volta | Austrália ALO v13 (1.070 s) e STR v34 (1.168 s), Barcelona ALB v35 (862 s), sprint da Holanda HUL v6 (1.352 s) | Volta > 240 s sem bandeira vermelha: esconder o carro entre `pit_in` e `pit_out` e mostrar "nos boxes". Limitar o eixo Y dos gráficos de ritmo a 115% da mediana |
| 12 | Ordem da última volta ≠ resultado | 22 carros na volta do líder com tempo final diferente do medido, sem contar o México (21 punições de 5, 10 ou 20 s + LEC/Bahrein); abandonos também deslocam posições | Replay termina na ordem **da pista**; depois anima "punições aplicadas" até a oficial. `penaltySeconds = oficial − medido`, se > 1 s. Posição final sempre de `gold_race_classification` |
| 13 | Não largaram | 11: Austrália PIA, HUL; China PIA, NOR, BOR, ALB; Canadá LIN; Vegas ALB; São Paulo BOT; sprint de Miami HUL, LIN | Sem nenhuma volta: fora do replay e dos gráficos, no fim da tabela como "Não largou". A posição de grid existe, mas não entra em "posições ganhas" |
| 14 | Desclassificado | 1: BOR, sprint de Miami (posição nula) | Mostrar "Desclassificado" sem número |
| 15 | Abandonou, mas classificado | 10 em corridas (ex.: ANT 16º em Barcelona, VER 20º em Silverstone) | Mostrar posição **e** "abandonou". Não contar como duelo perdido. `Lapped` com `classified_position='R'` (3 casos) não terminou: usar `classified_position`, não `status` |
| 16 | Diferença para carros com volta a menos | `time_behind` deles é resto de volta, `gap_to_winner` é nulo | Exibir "+N volta(s)" por `laps_down` |
| 17 | Largada do box | 27 casos de `pit_out` na volta 1 (16 R, 11 S). PER na sprint da Holanda saiu 202 s depois; LAW em Vegas (156 s) foi ao box | No replay, `pit_out` na volta 1 = parte do pit lane nesse instante. Fora do ganho na largada |
| 18 | Pneu desconhecido | 84 voltas (texto `None`): Bahrein HAD v32-44, BEA v39-55, LEC v29-43, ALO v32-45; Hungria PER v22-46. `UNKNOWN`: 7 em Q. `tyre_life` nulo: 373 | Faixa cinza hachurada "não informado"; fora de percentuais. Idade nula: contar voltas do stint e não mostrar vida |
| 19 | Empate no campeonato | PER, BOT, CAM, STR com 0 ponto; TSU e HIR com 1 | Contagem de resultados em GP (sem sprint): **STR (12º), BOT (13º), PER (14º), CAM (15º)**; TSU (10º, 11º, 14º) à frente de HIR (só um 10º) |
| 20 | Tabela sem linha para ausentes | HAD 20 de 23, OCO 18, CAM 4, TSU 3, HIR 1 | Grade piloto × etapa com total carregado (`ffill`) e resultado "não correu". A tabela final tem 25 pilotos, não 22 |
| 21 | Duelos de classificação sem tempo | 8 pilotos sem tempo: Austrália STR, VER, SAI; México LAW; Miami e Singapura HAD; Madri STR, BEA | Quem marcou tempo vence. Muda: SAI 18 a 5 ALB, ALO 21 a 2 STR, VER 13 a 7 HAD, BEA 13 a 5 OCO. Os outros placares não mudam |
| 22 | Classificação molhada | São Paulo Q (302 voltas de WET); Bahrein R e Singapura S com intermediários | Fora de médias de ritmo e radar; ícone de chuva |
| 23 | Posição nula em Q | 100% das 7.669 voltas | Não há "posição por volta" em classificação: derivar do melhor tempo acumulado até o instante, ignorando voltas excluídas |
| 24 | Radar e clima | Velocidade em volta com falha (VER Austrália 169 km/h, BEA Vegas 224). Sensor de pista falho em 17 leituras de 14 sessões | Radar: mediana, nunca média. Clima: ignorar `track_temp_sensor_failed` |

### Como mover o carro no mapa

`progresso = voltas completas + fração`. Âncoras por volta: início (0), fim do S1 (`f1`), fim do S2 (`f2`), fim da volta (1), com
interpolação linear entre elas. `f1` e `f2` são as frações medianas de tempo da pista (regra 6), já que não há a posição física dos setores.
A ordem fica certa na linha e aproximada no meio da volta: a tela deve dizer "posição estimada a partir dos setores".
Diferença para o líder na volta N = `session_time(carro,N) − session_time(líder,N)`.

## Parte B. Achados (do mais forte ao mais condicional)

Pontos usados nos cálculos: 25-18-15-12-10-8-6-4-2-1. Etapa 20 fora de tudo que usa volta de classificação.

1. **Verstappen fez mais pontos que o campeão na segunda metade.** Da etapa 12 à 23: VER 232, ANT 223, NOR 156, RUS 134. Até a 11ª ele tinha
   109 e era só o 6º. *Ressalva:* o corte na etapa 12 é o meio do calendário, outro corte muda a margem. *Consulta:* total na 23ª − total na 11ª, `gold_season_driver_standings`.
2. **O título foi decidido no México, com 4 etapas de sobra.** Depois da 18ª, ANT tinha 123 de vantagem com 125 em jogo; depois da 19ª, 119 com 100 em jogo.
   *Consulta:* diferença 1º−2º por etapa contra `25 × GPs restantes + 8 × sprints restantes`.
3. **Verstappen venceu Abu Dhabi liderando só as 2 últimas voltas.** Liderança: ANT 1-15, RUS 16-18, PIA 19-34, HAM 35, NOR 36-51, PIA 52-56, VER 57-58.
   Outras vitórias com pouca liderança: ANT em Monza (9 de 53, largando em 19º) e em Madri (10 de 57). *Consulta:* voltas com `position=1`.
4. **Russell liderou 275 voltas e ganhou 3 corridas (92 por vitória); Verstappen, 183 e 5 (37); Antonelli, 491 e 10 (49).** Leclerc: 151 para 1.
   *Ressalva:* México só até a volta 56. *Consulta:* `position=1` por piloto ÷ vitórias.
5. **A Mercedes guarda desempenho para o Q3.** Do Q2 ao Q3 ela melhora 0,24 ponto percentual a mais que o rival típico (IC −0,32 a −0,16; 38 de 43
   tentativas). Ferrari −0,07, McLaren −0,01, Red Bull −0,02. *Ressalva:* mostra o padrão, não a causa (motor, pneu ou combustível). *Consulta:* SQL 1.
6. **Largar em 2º é pior negócio que largar em 3º.** Na volta 1, quem sai em 2º perde 1,1 posição em média (IC 0,4 a 2,0) e o 3º ganha 0,45; diferença
   1,6 (IC 0,4 a 2,8; n=21). O pole só fecha a volta 1 em primeiro em 13 de 23, e o 3º assume a ponta mais vezes (6) que o 2º (3). *Ressalva:* o efeito
   "lado limpo" no grid inteiro não se confirma (+0,5, IC −0,1 a 1,2). *Consulta:* grid (só quem largou do grid) − `position` na volta 1.
7. **O safety car quase zera o preço da parada.** Três voltas depois de parar, o piloto perdeu em média 2,6 posições em bandeira verde (n=456), 1,1 sob VSC (134)
   e 0,2 sob SC (132). O SC foi mais barato em 9 de 10 corridas com os dois casos. *Ressalva:* a perda em verde é em parte recuperada
   quando os outros param. *Consulta:* `position` na volta +3 menos na volta −1, por `neutralisation`, sem Baku v36.
8. **As 4 voltas depois do safety car ou da vermelha têm cerca de 6 vezes mais trocas de posição em pista**: 4,3 por volta contra 0,7 (42 voltas,
   maior em 11 de 11 corridas). *Ressalva:* Monza puxa a média (16 por volta); em Holanda e Suzuka o efeito é pequeno. Refazer Bahrein após a regra 1.
   *Consulta:* `gold_position_changes.is_on_track` × `gold_track_state`, após a volta 5.
9. **Grid vale tudo onde a corrida não é interrompida.** Correlação largada × chegada: 0,91 na mediana das 11 corridas sem SC ou vermelha, 0,71 nas 12 com.
   Extremos: Madri 0,98, Catar 0,96, Barcelona 0,94; São Paulo 0,38, Vegas 0,50. Mônaco dá 0,70, e não por trocas em pista (0,18 por volta, a
   menor do ano): foi corrida com SC, vermelha e 4 punições somadas na chegada. *Ressalva:* só quem recebeu a bandeirada. *Consulta:* Spearman `grid_position` × `finishing_position`.
10. **Ferrari e Williams são carros de corrida; Racing Bulls, Alpine e Audi são carros de sábado.** Diferença entre o atraso na classificação e o da corrida,
    contra a equipe típica: Ferrari +0,27 pp (IC 0,15 a 0,41), Williams +0,24 (0,10 a 0,38), Audi −0,22 (−0,39 a −0,04), Alpine −0,28 (−0,43 a −0,15),
    Racing Bulls −0,44 (−0,61 a −0,26). n=22 etapas. *Consulta:* `quali_gap_pct − race_gap_pct`, centrado na mediana da etapa, `gold_season_team_pace`.
11. **O pelotão encostou, e a Red Bull e a Aston Martin foram as que mais evoluíram.** Atraso em ritmo de corrida, etapas 1-11 → 12-23: Aston Martin 4,61% → 3,10% (IC da queda
    0,7 a 2,3), Red Bull 0,79% → 0,32% (0,1 a 0,8). Racing Bulls, Haas e Audi também caem ~0,5. Mercedes, Ferrari e McLaren não mudam de forma
    distinguível de zero. *Ressalva:* as pistas de cada metade são diferentes. *Consulta:* média de `race_gap_pct` por metade.
12. **O carro mais veloz na reta é a Alpine, o mais lento é a Aston Martin, e isso diz pouco sobre o tempo de volta.** Radar na melhor volta: Alpine +4 km/h (IC 1,5 a 6),
    Aston Martin −8 (−12 a −6), as outras entre −1 e +2. A correlação radar × tempo de volta é em média −0,19: forte em Monza (−0,73), invertida no
    Bahrein (+0,46). *Consulta:* SQL 2.
13. **Ferrari perde terreno na classificação em pista rápida; a Mercedes não tem pista ruim.** Por terço de velocidade média (pole ÷ comprimento do traçado):
    Ferrari 0,26% nas lentas e 0,77% nas rápidas; Aston Martin 3,2% e 4,4%; Mercedes 0,14%, 0,04% e 0,01%. Correlação já descontada a época do ano: Ferrari
    0,49, Aston 0,53 (n=22). *Ressalva:* na corrida a Ferrari não mostra isso (0,17%, 0,30%, 0,27%); 7 ou 8 pistas por grupo. *Consulta:* melhor volta de Q por equipe × `length` do geojson.
    Lentas: Mônaco, Singapura, México, Hungria, Bahrein, Baku, Austin, China. Rápidas: Austrália, Suzuka, Silverstone, Spa, Monza, Catar, Vegas. Médias: as outras.
14. **Quebrar na frente custou 58 pontos à Mercedes**, somando os 3 abandonos na posição em que estavam: RUS líder no Canadá (25) e 3º no Bahrein (15), ANT 2º em
    Barcelona (18). Ferrari 38, McLaren 32, Red Bull 25. Aston Martin: 23 abandonos, zero pontos perdidos. RUS perdeu 40 e terminou 47 atrás do vice.
    *Ressalva:* supõe que a posição seria mantida; a Ferrari inclui LEC 3º na volta 1 de Monza (sem ele, 23). *Consulta:* SQL 3.
15. **Andar colado atrapalha em Mônaco e Madri e ajuda em Monza e Vegas.** Voltas com carro a menos de 1 s contra voltas do mesmo stint com 3 s livres:
    Mônaco +1,05 s, Madri +0,58; Monza −0,44, Vegas −0,46 (21 a 25 stints cada, erro-padrão 0,09 a 0,30). *Ressalva:* na média da
    temporada o efeito não se distingue de zero; quem está colado pode estar colado por ser mais rápido. Mostrar como "por pista", nunca como lei geral.
    *Consulta:* `is_representative AND is_green`, 4+ voltas após neutralização, tempo − mediana da volta, por stint.

Curiosidades menores: ANT é quem mais teve voltas de corrida excluídas por limite de pista (34, contra 8 do LEC); LEC perdeu 11 pontos com punições na chegada (Vegas −7, Miami −4) e
mais 2 em São Paulo, compensados em parte por punições alheias; GAS caiu de 3º a 7º em Mônaco (−9) por punições.

**Descartado por falta de robustez (não publicar):** quem poupa pneu por piloto (não se repete entre metades das etapas, r=0,33, intervalos sobrepostos);
sensibilidade à temperatura (só Williams passa de 0,5 em 11 testes); melhor largador (r=0,25 entre metades; só BOT −1,8 e HUL −1,5 têm IC longe de zero);
undercut (n=60, troca de posição em 48%, só 2 pistas com 6+ casos); volta ideal por setores (melhor de cada setor pode vir de fases diferentes; perda mediana ≤ 0,11 s).

### SQL dos achados

```sql
-- 1. Q2 para Q3 por equipe (negativo = melhora mais que o típico)
WITH r AS (SELECT session_slug, team_name, 100*(q3_seconds/q2_seconds-1) AS p FROM gold_qualifying_result
  WHERE q3_seconds IS NOT NULL AND q2_seconds IS NOT NULL AND session_slug NOT LIKE '%sao-paulo%'),
m AS (SELECT *, p - median(p) OVER (PARTITION BY session_slug) AS rel FROM r)
SELECT team_name, avg(rel), count(*), sum((rel<0)::int) FROM m GROUP BY 1 ORDER BY 2;
-- 2. Radar na melhor volta de classificação, relativo à mediana da sessão
WITH b AS (SELECT session_slug, team_name, speed_trap_kph FROM silver_laps WHERE session_slug LIKE '%-q'
  AND session_slug NOT LIKE '%sao-paulo%' AND lap_time_seconds IS NOT NULL AND NOT coalesce(is_deleted,false)
  QUALIFY row_number() OVER (PARTITION BY session_slug, driver_code ORDER BY lap_time_seconds)=1)
SELECT team_name, median(d) FROM (SELECT *, speed_trap_kph - median(speed_trap_kph) OVER (PARTITION BY session_slug) AS d FROM b) GROUP BY 1;
-- 3. Pontos na posição da última volta completa antes do abandono (corridas)
SELECT l.team_name, count(*), sum(coalesce([25,18,15,12,10,8,6,4,2,1][l.position],0)) FROM gold_race_classification c
JOIN silver_laps l ON l.session_slug=c.session_slug AND l.driver_code=c.driver_code AND l.lap_number=c.laps_completed
WHERE c.status='Retired' AND c.session_slug LIKE '%-r' GROUP BY 1 ORDER BY 3 DESC;
```

## Campos que o exportador deve gerar

Tempos em segundos com 3 casas; ausência = `null`, nunca 0 nem "None". Toda métrica parcial leva `partial: true`.

- **`#temporada`**: grade piloto × etapa (`points, total, pos, status`: correu, não largou, não correu), igual para equipes; `clinch {round, gp, lead, remaining}`;
  pontos por metade; vencedor, pole, volta mais rápida e margem por GP (só `-r`); voltas na liderança e por vitória; ritmo por equipe × etapa (`quali_gap, race_gap, wet`);
  índice "sábado × domingo" (achado 10); pontos perdidos por abandono; recordes.
- **`#corridas`** (por GP): `slug, round, date, circuitId, length_km, wet, sprint`, `flags {sc, vsc, red}` só da corrida; pódio; `gridCorr`; `onTrackPerLap`; `leadChanges`; `speedClass`
  (lenta, média, rápida); `lastDataLap`.
- **`#corrida-<gp>`** (arquivo por GP, com bloco `R` e, se houver, `S`):
  - `replay {t0, cuts:[[de, até]], f1, f2, lastDataLap}`; por carro `end[]`, `s1[]`, `s2[]` (absolutos, já corrigidos), `pit [[entrada, saída|null]]`,
    `pitLaneStart`, `retired {lap, tMax}`, `garage [[de, até]]`.
  - por carro: `lapTime[]`, `pos[]` (corrigida), `gap[]` para o líder, `rep[]` (volta representativa), `stints [{compound|null, from, to, ageStart|null}]`, `stops [{lap, seconds, state, excluded}]`.
  - `track [{from, to, state}]`, `penalties [{driver, seconds, lap, reason}]`, `roadPos`, `finalPos`, `penaltySeconds`, `lapsDown`, `status`; `leaders [{driver, from, to}]`;
    clima por volta; classificação com `q1, q2, q3, best, eliminatedIn, gridPos`.
- **`#piloto-<cod>`**: totais (GP e sprint separados), `lapsLed`, `lapsLedPerWin`, duelos (regra 21), diferença mediana de ritmo, ganho na volta 1 com `n` e sem largada do box,
  pontos perdidos em abandonos e punições, voltas excluídas por 100, melhor resultado.
- **`#ano-<cod>`** (por etapa): `team` (LAW e TSU trocam), grid, volta 1, chegada, `status`, pontos GP e sprint, posição no campeonato, atraso para a pole, atraso para o companheiro
  (Q e ritmo), voltas lideradas, paradas, `roadPos` se diferente da oficial.
- **`#equipe-<slug>`**: ritmo por etapa e por metade, por `speedClass`, radar relativo (mediana), ganho Q2→Q3, pontos por piloto, abandonos e pontos perdidos,
  mediana de parada em bandeira verde (regras 9 e 10), índice sábado × domingo.
- **`#previsao`**: insumos por equipe e piloto: ritmo da segunda metade (etapas 12-23, sem 20) com IC, taxa de abandono por equipe, dispersão entre etapas, efeito do SC (achado 9) como
  fonte de sorte. Não usar México após a volta 56 nem Bahrein sem a regra 1.
