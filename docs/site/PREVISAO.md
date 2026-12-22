# Previsão 2027

`f1platform.site.forecast.build(conexao)`: estatística comum, sem IA, semente fixa, cerca de 12 s para
20 mil temporadas em cada cenário. Consulta de grid e calendário em 2026-12-22.

## Resultado (inverno central, 27%)

| Piloto | Equipe | Título | Top 3 | Pontos | Faixa 10-90% |
|---|---|---|---|---|---|
| Kimi Antonelli | Mercedes | 38,4% | 71,3% | 369 | 234-495 |
| Max Verstappen | Red Bull Racing | 21,3% | 52,6% | 318 | 191-451 |
| Charles Leclerc | Ferrari | 11,4% | 37,2% | 280 | 156-412 |
| Lando Norris | McLaren | 9,1% | 31,4% | 263 | 142-392 |
| George Russell | Mercedes | 6,3% | 38,1% | 284 | 159-410 |
| Lewis Hamilton | Ferrari | 6,0% | 25,9% | 252 | 132-380 |
| Oscar Piastri | McLaren | 4,1% | 19,7% | 232 | 118-357 |
| Isack Hadjar | Red Bull Racing | 2,8% | 19,7% | 234 | 118-357 |
| Pierre Gasly | Alpine | 0,2% | 1,8% | 108 | 30-202 |
| Liam Lawson | Racing Bulls | 0,2% | 1,1% | 93 | 23-180 |

Os outros 12 pilotos somam 0,1%.

| Equipe | Título | Top 3 | Pontos | Faixa 10-90% |
|---|---|---|---|---|
| Mercedes | 43,4% | 86,9% | 652 | 412-877 |
| Red Bull Racing | 22,1% | 73,2% | 551 | 329-786 |
| Ferrari | 19,5% | 68,9% | 531 | 307-770 |
| McLaren | 14,5% | 61,7% | 495 | 278-728 |
| Alpine | 0,2% | 4,1% | 174 | 49-331 |
| Racing Bulls | 0,2% | 3,6% | 168 | 45-322 |
| Audi | 0,0% | 1,4% | 122 | 25-247 |

| Inverno muda | ANT | VER | LEC | NOR | RUS | HAM | Mercedes |
|---|---|---|---|---|---|---|---|
| 0% | 61,5% | 17,6% | 5,8% | 3,3% | 7,9% | 2,1% | 74,1% |
| 15% | 48,5% | 20,5% | 9,1% | 6,2% | 7,1% | 4,3% | 55,3% |
| 27% (central) | 38,4% | 21,3% | 11,4% | 9,1% | 6,3% | 6,0% | 43,4% |
| 45% | 28,9% | 20,4% | 12,1% | 11,0% | 5,3% | 7,0% | 33,2% |
| 60% | 22,6% | 18,4% | 11,2% | 11,0% | 4,4% | 6,7% | 26,2% |
| 80% | 15,1% | 14,7% | 8,9% | 9,0% | 3,4% | 5,2% | 17,8% |
| 100% | 8,0% | 9,3% | 5,3% | 5,8% | 1,8% | 3,2% | 9,3% |

A escala do inverno: 0% mantém os carros do fim de 2026, 100% sorteia as forças de novo com a mesma
dispersão entre as equipes. O tamanho da mudança cresce em linha reta com o controle.

## Método

1. Carro: diferença percentual para os rivais, 75% classificação e 25% ritmo de corrida, com peso caindo
   pela metade a cada 6 etapas. Sessões com mais de 10% de pista molhada ficam fora do ritmo.
2. Piloto: só pela diferença para o companheiro, encolhida para zero conforme a quantidade de provas.
3. Corrida: ritmo + sorte do carro no fim de semana + sorte do piloto + 20% de chance de uma prova com
   problema (perde cerca de 2% de ritmo). Valores escolhidos prevendo cada etapa só com as anteriores.
4. Abandono: taxa do piloto encolhida para a equipe e a equipe para a média. Metade da diferença passa
   pelo inverno, por escolha nossa: fora Aston Martin e Cadillac, a taxa das etapas 1 a 12 não previu a
   das etapas 13 a 23 (correlação -0,30).
5. Inverno central de 0,462% de volta por equipe: média (em variância) entre a mudança
   dentro de 2026, descontado o ruído (0,190%), e a do inverno de 2022 para 2023, último segundo
   ano de regulamento (0,625%, inclui o ruído de uma corrida só). A combinação é uma
   escolha de bom senso, não um ajuste. Conferência: entre 2010 e 2014 a mudança anual das nove equipes
   estabelecidas foi de 0,45% a 0,90%.

## Validação

Treino só com as etapas até o corte, previsão das demais. "Pontos" = chance proporcional aos pontos
atuais; "frequência" = repetir a taxa de vitórias e pódios até ali. Menor é melhor.

| Treino até | Log-loss vitória: modelo / pontos / frequência | Brier pódio: modelo / frequência | Brier top 10: modelo / frequência | Erro em pontos: modelo / pontos | Chance dada ao campeão |
|---|---|---|---|---|---|
| 6 | 2,006 / 2,225 / 3,301 | 0,081 / 0,090 | 0,157 / 0,174 | 26,8 / 35,2 | 91,1% |
| 9 | 2,033 / 2,219 / 3,463 | 0,084 / 0,089 | 0,143 / 0,153 | 27,3 / 25,2 | 76,6% |
| 12 | 1,964 / 2,162 / 3,208 | 0,084 / 0,082 | 0,133 / 0,137 | 16,9 / 17,0 | 91,6% |
| 15 | 2,045 / 2,175 / 4,120 | 0,082 / 0,079 | 0,124 / 0,126 | 14,2 / 13,5 | 98,6% |
| 18 | 1,824 / 2,092 / 1,974 | 0,088 / 0,087 | 0,121 / 0,123 | 9,0 / 10,2 | 100,0% |

- Ganha das duas referências em quem vence a corrida (log-loss) nos 5 cortes, e no top 10 nos 5.
- NÃO ganha no pódio: perde da frequência em 3 de 5 cortes. Na ordem dos pilotos pelos pontos das etapas restantes, perde dos pontos
  atuais em 3 de 5. No erro em pontos, ganha em 3 de 5, por pouco em um deles.
- As vantagens são pequenas, os cortes se sobrepõem (não são 5 testes independentes) e o líder nunca mudou
  depois do primeiro corte, então acertar o campeão de 2026 prova pouco.
- A chance de "prova com problema" entrou depois de ver uma primeira validação ruim (o modelo aproximava
  demais o meio do grid da ponta). A memória de 6 etapas e o teto de 75% para a classificação também
  foram definidos depois de olhar 2026. A validação é, portanto, um pouco otimista.
- A virada de ano, que é a maior incerteza, não pôde ser testada.

## Limitações

- Há só uma temporada deste regulamento: a força do inverno é uma estimativa, não uma medida.
- O talento é medido contra o companheiro; se os dois são ótimos, o crédito vai para o carro.
- Não entram contratações técnicas, orçamento, testes, nem o novo equilíbrio entre motor a combustão e elétrico de 2027, que pode mudar a ordem mais do que o previsto.
- Câmara tem só quatro corridas na categoria, então a faixa dele é mais incerta.
- O modelo supõe os mesmos dois pilotos por equipe o ano todo, sem lesões nem trocas.
- A validação testa etapas de 2026 previstas a partir de 2026; a virada de ano não pôde ser testada com estes dados.

## Fontes

- grid: https://www.formula1.com/en/latest/article/2027-f1-line-ups-confirmed-in-full-who-is-on-the-grid-for-next-season.4CSw0BzYUotJ459iJ8jEGX (2026-11-26)
- grid: https://www.crash.net/f1/feature/1088707/1/f1-2027-grid-every-teams-confirmed-driver-line (2026-11-26)
- calendario: https://www.formula1.com/en/latest/article/everything-you-need-to-know-about-the-2027-f1-calendar.B8HW7bYE1DhRm4Ib1nlqT (2026-09-16)
- calendario: https://www.crash.net/f1/news/1104728/1/f1-reveals-24-round-2027-calendar-10-sprint-races-including-monaco (2026-09-16)
- inverno 2022-2023: https://the-race.com/formula-1/gary-anderson-f1s-biggest-winter-performance-swings/ (2023-03-08)
- diferenças de 2010 a 2014: https://www.racefans.net/?p=287463

As 22 vagas constam na lista oficial da F1 de 26/11/2026. A Crash, na mesma data, confirma 20 e trata
Alonso e Stroll como "esperados". Calendário aprovado: 24 GPs e 10 sprints.

Regulamento de 2027 (não entra no cálculo, só no contexto):

- Motor a combustão sobe de 400 para 420 kW e o elétrico cai de 350 para 300 kW: divisão de 53/47 para 58/42. Situação: ratificado (2026-06-23). https://www.formula1.com/en/latest/article/agreement-reached-on-proposed-f1-regulatory-changes-for-2027-and-2028.dlv3dZcWoXsXGbhw2WWyb https://www.formula1.com/en/latest/article/fias-wmsc-ratifies-f1-regulatory-changes-for-2027-and-2028.ACyRcPvBKo8LRiOleCSJU
- Pequenos ajustes de aerodinâmica e carroceria para reduzir a carga total. Situação: acordado na Comissão da F1; detalhe das peças não confirmado (2026-06-02). https://www.planetf1.com/news/fia-statement-f1-commission-changes-2027-season
- Pré-temporada passa de três para quatro dias. Situação: ratificado (2026-06-23). https://www.formula1.com/en/latest/article/fias-wmsc-ratifies-f1-regulatory-changes-for-2027-and-2028.ACyRcPvBKo8LRiOleCSJU https://www.planetf1.com/news/fia-statement-f1-commission-changes-2027-season
- Corridas mais curtas, de 305 para 290 km. Situação: aprovado na Comissão da F1; ratificação não verificada (2026-09-21). https://www.tsn.ca/motorsports/formula-1/article/f1-races-to-be-15-km-shorter-from-2027-after-fia-agrees-reduction-n1-49999414/
