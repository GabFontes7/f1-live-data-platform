# Regras comuns para quem monta páginas

- Leia: BRIEF.md, DESIGN.md, GRAFICOS.md, CONTRATO.md (só suas seções). Uso do replay: topo de js/replay.js.
- Seus arquivos: só os de `src/f1platform/site/assets/js/pages/` indicados. CSS próprio via `F1.css(id, ...)` com prefixo.
  Se precisar mudar core/base/charts/replay ou um exportador, NÃO mude: contorne e relate.
- Ambiente: crie `/tmp/<seu-papel>/site` com links simbólicos para `index.html`, `css`, `js`, `fonts`, `img` de
  assets e `data` -> `/tmp/site/data` (dados reais completos). Abra por file:// com hash.
- Os dados já dizem a verdade: não invente números nem texto que não saia deles. Títulos de seção são frases com a
  conclusão, geradas a partir do dado da entidade (e corretas para TODAS as entidades, não só para o campeão: teste os extremos).
- Só acrescente bloco se ele responde algo. Nada de repetir o mesmo número em três lugares.
- Os dados dos outros agentes aparecem como link: piloto -> `#piloto-`, equipe -> `#equipe-`, GP -> `#corrida-`.
- Capriche no primeiro ecrã e na variação de ritmo: a página não pode parecer um relatório nem uma pilha de cartões.
- Teste: todas as entidades da sua rota abrem sem erro de JS e sem rolagem horizontal em 1440 e 390 px (script
  que percorre tudo); olhe de verdade capturas de 3 casos diferentes, inteiras, e refine pelo menos uma rodada.
- Português do Brasil correto, sem travessão, sem jargão, gênero neutro para pilotos quando der.
