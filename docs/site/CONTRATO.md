# Contrato de dados (gerente)

Arquivos `site/data/<chave>.js` = `(window.F1=window.F1||{}).data=F1.data||{};F1.data["<chave>"]={...};`
Tempos em segundos (3 casas), ausência = null, frações 0..1 para porcentagens, cod minúsculo, equipe = slug
(`redbullracing`, `haasf1team`...), pneu em inglês maiúsculo ou null, datas `AAAA-MM-DD`. Métrica parcial: `parcial:true`.
Nomes de GP/país em português. Quem exporta pode ACRESCENTAR campos (documente aqui), não renomear.
Regras de tratamento: ANALISE.md parte A (Bahrein: subtrair 19,57 s do LEC na corrida toda; vale essa, não a do METRICAS.md).

## base (analytics engineer)
{ano, atualizado, equipes:{slug:{nome,pontos,pos}}, pilotos:{cod:{nome,sobrenome,numero,equipe,equipes:[],pontos,pos,pais}},
 gps:[{gp,etapa,nome,pais,cidade,data,sprint:bool,vencedor,equipeVencedora,pole,molhada}]}
Acréscimos: `gerado` (dia do build), `atualizado` = data da última corrida; em `gps`: `nomeCurto`. `pilotos.equipe` = última equipe do ano;
`equipes` = todas, em ordem. `molhada` = choveu em alguma parte da corrida ou na classificação (só ícone; ver `molhadas` abaixo).
## circuitos (engenheiro) — um arquivo só
{<gp>:{nome,km,path:"M..Z" em viewBox 0 0 1000 1000 já centrado, pts:[[x,y]...] ~200 pontos igualmente espaçados, início = linha de
 largada do geojson, sentido correto da pista se verificável, aprox:true}}

Acrescentado: `sentido:"horario|antihorario"`; `pts` tem 240 pontos (índice i = i/240 da volta, a partir da largada). Conferido: sentido dos 23
(Singapura invertida em relação à fonte); largada corrigida em Mônaco e Silverstone; demais largadas são as da fonte. Crédito MIT obrigatório: `circuits.CREDIT`.

## temporada (analytics)
{campeao:{cod,pontos,vitorias,podios,poles,vantagem,gpTitulo,etapaTitulo}, campea:{equipe,...}, capitulos:[editorial],
 classificacao:[{cod,equipe,pos,pontos,vitorias,podios,poles,fases:[p1,p2,p3,p4],porEtapa:[total acumulado x23],pontosEtapa:[x23]}],
 construtores:[{equipe,...mesmos campos, porPiloto:[{cod,pontos}]}], fases:[{nome,etapas:[a,b]}],
 etapas:[{gp,etapa,vencedor,pole,voltaRapida,margem,margemSobSC,nota,componentes:{},sc,vsc,vermelha,molhada,manchete}],
 ritmo:{equipe:{quali:[x23],corrida:[x23]}} (fração atrás do melhor), perdidos:[{cod,equipe,pontos,casos:[{gp,volta,pos,pontos}]}],
 lideranca:[{cod,voltas,vitorias}], recordes:[{titulo,valor,cod?,gp?,detalhe}], achados:[{titulo,texto,valor,unidade,ressalva}]}
Acréscimos e definições:
- `campeao`/`campea`: `vice`, `voltasLideradas`, `vantagemNoTitulo`, `emJogoNoTitulo` (pontos na etapa do título); `campeao.equipe`.
- `classificacao`/`construtores`: `posEtapa` [posição após cada etapa, null antes da estreia], `voltasRapidas`, `voltasLideradas`, `corridas` (largadas; nas equipes
  soma os dois carros), `abandonos`, `naoLargou`; pilotos têm `statusEtapa` [status do GP ou "ausente"]. Desempate por contagem de resultados em GP, sem sprint.
- `etapas`: `voltaRapida` é o cod; `voltaRapidaTempo`; `parcial`; `sc`/`vsc`/`vermelha` são QUANTIDADES de acionamentos (0 = não houve), em `corridas` também;
  `margemSobSC` null quando faltam as voltas finais; `componentes` = os mesmos percentis 0..1 do arquivo do GP (`trocas, lideranca, disputa, recuperacao, chegada`).
- `molhadas`: números das etapas fora das médias de ritmo (só a 20); os valores continuam em `ritmo`, para desenhar em contorno.
- `perdidos.casos`: `etapa`, `equipe`, `primeirasVoltas` (abandono com menos de 2 voltas completas: não soma, `pos` null), `parcial` (posição da última volta com dados).
  Regra: melhor posição nas duas últimas voltas completas, menos o que somou. `volta` = volta em que parou.
- `lideranca`: `porVitoria`; `liderancaParcial` true = México só até a volta 56. `recordes`: `numero`, `unidade` (o `valor` já vem formatado).
- `achados`: `valor` numérico na `unidade` escrita (inclusive "ponto percentual", que não é fração); `cod`, `equipe`, `gp` opcionais; o do safety car tem `comparacao:{verde,vsc,sc}`.
## corridas (analytics)
[{gp,etapa,nome,data,vencedor,podio:[3],pole,manchete,nota,trocasPorVolta,trocasLider,sc,vsc,vermelha,molhada,sprint,km,
  velocidade:"lenta|media|rapida",margem,correlGrid,recuperacao:{cod,de,para},voltas,ultimaVoltaDados}]
Acréscimos: `nomeCurto`, `pais`, `cidade`, `margemSobSC`, `parcial`. `velocidade` = terço da velocidade média da pole (km ÷ tempo), "media" na etapa molhada.
`recuperacao` = maior ganho grid → chegada entre os 10 primeiros, null se ninguém ganhou posição. `correlGrid` só com quem terminou.
## gp-<gp> (engenheiro)
{gp,etapa,nome,oficial,data,cidade,pais,km,voltas,ultimaVoltaDados,avisos:[texto],manchete,momento,voltaMomento,nota,componentes,
 clima:{ar,pista,chuva:[[deVolta,ateVolta]],frase}, corrida:SESSAO, sprint:SESSAO|null, quali:QUALI}
SESSAO = {voltas, resultado:[{cod,equipe,pos,classificado:bool,status:"terminou|abandonou|nao_largou|desclassificado",grid,largouDoBox,
   pontos,tempo,atras,voltasAtras,naLinha,punicao,melhorVolta,melhorVoltaN,paradas,ritmo,posRitmo}],
 pilotos:{cod:{equipe, tempo:[por volta], pos:[por volta], gap:[por volta], limpa:[0/1], stints:[{pneu,de,ate,idade,novo}],
   paradas:[{volta,segundos,estado,ignorada}]}},
 pista:[{de,ate,estado:"sc|vsc|vermelha|chuva"}], lideres:[{cod,de,ate}], voltaRapida:{cod,tempo,volta,pneu}, margem, margemSobSC,
 trocas:{total,porVolta,pares:[{de,para,volta,pos}]}, undercuts:[{tipo,cod,rival,volta,ganhou}],
 momentos:[{volta,tipo:"sc|vsc|vermelha|punicao|abandono|lider|chuva|largada|incidente",cods:[],texto}] (6 a 12, em português),
 replay:REPLAY}
REPLAY = {t0, fim, f1, f2, cortes:[{de,ate,min}] (relógio absoluto), pilotos:{cod:{fim:[absoluto por volta], s1:[], s2:[],
   box:[[entrada,saida|null]], boxNaLargada:bool, abandono:{volta,t}|null, garagem:[[de,ate]]}}}
QUALI = {molhada, resultado:[{cod,equipe,pos,q1,q2,q3,melhor,atras,caiuEm:1|2|null,gridReal,pneu,setores:[s1,s2,s3],vmax,ideal}],
 melhoresSetores:[{cod,tempo}x3], corte:{q1:{cod,margem},q2:{...}}, evolucao:[{cod,t,tempo,fase,valida}], nota:texto|null}

### Acrescentado em gp-<gp> e detalhes (engenheiro)
- Raiz: `nomeCurto`, `circuito`. Nota e componentes: `export_gp.ratings(con)` devolve todos os GPs; usar a mesma função em `temporada` e `corridas`.
  `componentes` = {trocas, lideranca, disputa, recuperacao, chegada}, percentis 0..1.
- SESSAO: `ultimaVoltaDados`, `parcial` (só México). `margemSobSC` null se parcial. `voltaRapida.parcial`.
- `grid` de quem largou dos boxes é o fim do pelotão, mesmo que a fonte guarde a vaga original (LAW em Las Vegas, BOR em Mônaco).
- `resultado`: `voltas` completadas; `pos` null para quem não largou ou foi desclassificado; quem abandonou tem `pos` e `classificado` pode ser true;
  `ritmo` = segundos por volta atrás do mais rápido em ritmo corrigido; `atras` null para retardatário (usar `voltasAtras`); `naLinha` e `punicao` null no México;
  `paradas` conta só paradas de verdade.
- `pilotos.<cod>`: vetores com índice 0 = volta 1, só voltas completas; podem ser VAZIOS (abandono na 1ª volta). Quem não largou não aparece.
  `tempo` null em voltas de bandeira vermelha e relargada; `gap` já desconta o tempo parado da vermelha.
  `paradas[].tipo` = parada | garagem | passagem (todos mandados pelos boxes) | penalidade (drive-through, stop-and-go) | vermelha; só as duas primeiras têm
  `ignorada:false`. `pneu` = composto na saída. `estado` = verde | sc | vsc | vermelha.
- `trocas`: `porVolta` é a média; `serie` é o total por volta. `undercuts` lista tentativas; `ganhou` diz se deu certo.
- `momentos`: até 12 na corrida, até 8 na sprint; a sprint calma pode ter só 2 (não há mais fatos no banco).
- REPLAY: `pilotos.<cod>.ini` = {"volta": instante} quando a volta começa depois do fim da anterior (relargada): entre um e outro o carro fica parado.
  `saidaDoBox` = instante de saída de quem largou do box. Relógio da tela = tempo menos os `cortes`; `min` = minutos de paralisação.
  `abandono.t` = instante em que o carro some.
- QUALI: `corte.<q>.cod` = primeiro eliminado, `salvo` = último a passar, `margem` = diferença entre eles; `caiuEm` pela posição (10 no Q3, resto dividido em dois).
  `evolucao[].t` = segundos desde a primeira saída, `fase` 1..3; só voltas até 107% (115% na chuva). `vmax` null se o radar falhou.

## pilotos (analytics)
[{cod,equipe,equipes,pos,pontos,vitorias,podios,poles,voltasLideradas,abandonos,porEtapa:[acumulado]}]
## piloto-<cod> (analytics)
{totais:{pontos,pontosGP,pontosSprint,pos,vitorias,podios,poles,voltasRapidas,voltasLideradas,corridas,abandonos,melhor,mediaGrid,mediaChegada},
 frase (gerada por regra, verdadeira), pontosEtapa:[x23], duelos:[{rival,equipe,etapas:[a,b],quali:[ele,rival],corrida:[ele,rival],
   ritmo,qualiDif,pontos:[ele,rival]}], etapas:[{gp,etapa,grid,chegada,status}], ritmoResultado:{ritmoMedio,chegadaMedia,n,etapas:[{gp,posRitmo,chegada}]},
 conversao:{poles,poleVitoria,top3Grid,top3Podio,podioDeTras}, perdidos:{pontos,casos:[]}, melhorFim:{gp,texto}, piorFim:{gp,texto},
 perfil:{quali,corrida,...}  (percentis 0..1 entre pilotos com >=10 GPs, só métricas que o ANALISE/METRICAS aprovou, com valor bruto e rótulo)}
Acréscimos e definições (`pilotos`: `corridas`, `melhor`):
- `totais`: `naoLargou`, `melhorVezes`; `mediaChegada` só das corridas terminadas. `duelos`: `rodadas` (etapas juntos, pode ter buraco), `ritmo` e `qualiDif` em SEGUNDOS, negativo =
  este piloto foi mais rápido, `ritmoN`. `qualiDif` compara a última parte da classificação em que os dois marcaram tempo. Duelo de corrida só quando os dois terminaram.
- `etapas`: `ordem` (posição na tabela oficial, sempre existe), `chegada` (null quando não classificado), `largouDoBox`, `equipe`. `status` pode ser "ausente".
- `conversao`: `primeiroGrid`, `primeiroGridVitoria` (largou em 1º, diferente de ter feito a pole).
- `melhorFim`/`piorFim`: `etapa, grid, chegada, status, pontos`; `piorFim` null com uma corrida só.
- `perfil`: {quali, corrida, chegada, qualiCompanheiro, ritmoCompanheiro}, cada um {percentil 0..1 (1 = melhor), valor, unidade:"fracao|posicao", nome, rotulo, n, entre}.
  Vazio para quem tem menos de 10 corridas. Só métricas que se repetem entre etapas ímpares e pares.
## ano-<cod> (analytics)
{etapas:[{gp,etapa,correu,equipe,posQuali,atrasPole,grid,volta1,chegada,naLinha,status,pontosGP,pontosSprint,sprintPos,total,posCampeonato,
  ritmoAtras,posRitmo,atrasCompanheiroQuali,companheiro,liderou,paradas,pontosPerdidos,molhada,texto}], fases:[...], sequencias:[{titulo,texto}]}
Acréscimos: `ordem`, `largouDoBox`, `atrasPole` e `ritmoAtras` em FRAÇÃO (`atrasPoleS` e `ritmoAtrasS` em segundos), `atrasCompanheiroQuali` e `atrasCompanheiroRitmo` em
segundos (negativo = mais rápido), `punicao` (s), `voltas`, `parcial`, `liderou` = nº de voltas. `correu` false para "ausente" e "nao_largou". `fases`: [{nome, etapas:[a,b], pontos}].
`sequencias`: `n`, `etapas:[a,b]`.
## equipes / equipe-<slug> (analytics)
equipes:{lista:[{equipe,pos,pontos,vitorias,podios,poles,pilotos:[{cod,pontos}],qualiMedio,corridaMedio,sabadoDomingo,vmax,abandonos,perdidos,
  boxe:{mediana,p25,p75,n}}], ritmo:{equipe:{quali:[],corrida:[]}}, molhadas:[etapas]}
equipe-<slug>: {frase,totais,pontosEtapa,porEtapa,pilotos:[{cod,pontos,etapas}],ritmo:{quali,corrida,metades:{...}},porVelocidade:{lenta,media,rapida},
  q3Extra,abandonos:[{gp,cod,volta,pos,pontos}],boxe,melhorFim,piorFim}
Acréscimos e definições:
- `sabadoDomingo` = atraso na classificação menos o da corrida, contra a equipe típica da etapa (fração; positivo = melhor na corrida); `sabadoDomingoIntervalo` [95%]. Em
  `equipe-` é {valor, intervalo, n}.
- `vmax` = km/h acima (ou abaixo) do carro típico no radar, na melhor volta de classificação; `vmaxMediana` = km/h. Em `equipe-` é {relativa, mediana, n}.
- `boxe` = segundos em relação à mediana da etapa, tempo total de pit lane, só bandeira verde. Nunca chamar de "tempo de troca".
- `equipe-`: `nome`, `posEtapa`, `ritmo.metades` {quali:[1ª,2ª], corrida:[1ª,2ª], etapas:[[a,b],[a,b]]}, `ritmo.molhadas`, `porVelocidade.<tipo>` = {quali, corrida, n}, `q3Extra` fração
  (negativo = melhora mais que as outras; null com menos de 5 casos) e `q3ExtraN` [vezes que melhorou mais, casos]; `pilotos.etapas` = lista de etapas; `melhorFim`/`piorFim` {gp, etapa, pontos, texto}.
## previsao (analytics, só embrulha forecast.build + grid_2027.json)
Saída de `forecast.build` (campos em PREVISAO.md e no próprio módulo) com cod minúsculo e equipe em slug em todas as listas, mais `calendario` de 2027. Campos `_pct` são porcentagem
da volta, não fração. Sem o arquivo (`--sem-previsao` numa pasta nova), a página deve dizer que a previsão não foi gerada.
