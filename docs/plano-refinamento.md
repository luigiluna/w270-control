# Plano de refinamento pré-lançamento — W270 Control

> Só planejamento: nada abaixo foi implementado ainda. Base analisada: `main` (56eeb59) e o
> modo simulação que estava em andamento no working tree (`ffb.rs`, card `#card-sim`, `sim.*` no i18n).

## Resumo

Quatro frentes, nesta ordem:

1. **Fundação de skins:** tirar as cores fixas do CSS e criar o sistema de skins + menu "Aparência".
2. **Skin nova ("Apex") como padrão.** A atual vira "Clássico", ainda disponível no menu.
3. **Tooltips explicativos** (componente próprio e acessível), começando pelo modo simulação.
4. **Refinos de UI/usabilidade**, separados em P1 (antes do lançamento) e P2 (depois).

Depois disso: QA visual, revisão de código e screenshots novos para o README.

---

## Fase 0: terminar o modo simulação primeiro

O modo simulação está sendo escrito agora no working tree (`main.js`, `styles.css`, `i18n.js`,
`index.html`, `ffb.rs`, `lib.rs`). As fases 1 e 2 mexem em quase todo o `styles.css`, então:

- termine e teste o modo simulação no hardware e faça o commit dele **antes** de começar;
- só então abra uma branch `refino-ui` para o resto.

Assim não tem conflito entre as duas frentes.

---

## Fase 1: fundação de skins

### 1.1 Tokenizar as cores fixas
Hoje a maior parte do visual já usa variáveis, mas ainda há cores fixas que quebrariam outra skin:

| Onde (`styles.css`) | Valor fixo | Novo token |
|---|---|---|
| `.preset` fundo | `#1b1f29` | `--preset-bg` |
| `.preset.custom` gradiente | `rgba(255,77,46,.35)`, `#2a2f3d`, `#171a22` | `--preset-custom-bg` |
| `.preset .current` | `#33d17a` / `#04381c` | `--ok` / `--ok-ink` (já existem) |
| `.preset .del:hover` | `#c8243a` | `--danger-strong` |
| `body` brilho radial | usa `--accent-soft` | `--body-glow` (a Apex não usa brilho) |
| sombras `rgba(0,0,0,.3)` dos thumbs | fixo | `--thumb-shadow` |
| `.gauge-fill` drop-shadow | glow do accent | `--gauge-glow` (`none` na Apex) |
| raios 16/14/12/10/9/7 px | espalhados | `--r-lg`, `--r-md`, `--r-sm`, `--r-pill` |

Também vale tokenizar a fonte dos números (`--font-num`) e a fonte dos títulos (`--font-display`).

### 1.2 Mecanismo
- Atributo `data-skin="apex" | "classic"` no `<html>`, combinado com o `data-theme` que já existe
  (`dark` / `light` / sistema). As regras ficam assim: `:root[data-skin="apex"]` e
  `:root[data-skin="apex"][data-theme="light"]`, além do `@media (prefers-color-scheme)` para "sistema".
- **A CSP bloqueia script inline** (`script-src 'self'`). Para não piscar a skin errada na
  abertura, crie um `skin.js` pequeno, carregado **síncrono no `<head>`**: ele lê
  `localStorage["w270.skin"]` e `["w270.theme"]` e aplica os atributos antes do primeiro paint.
- Padrão: `apex` + tema do sistema. "Clássico" fica disponível no menu.
- Modo demo: aceitar `#skin=classic|apex` no hash, igual `lang=` e `theme=`, para gerar screenshots.

### 1.3 Menu "Aparência" (organiza a topbar)
Hoje a topbar tem o seletor de idioma solto e **nenhum controle de tema** (só via hash). Proposta:
um botão de engrenagem/paleta na topbar que abre um popover com:
- **Skin:** Apex · Clássico (com miniatura de cor);
- **Tema:** Sistema · Escuro · Claro;
- **Idioma:** EN · PT;
- link **Sobre** (ver 4.1).

Deixa a topbar mais limpa (marca à esquerda, conexão e ⚙ à direita).

---

## Fase 2: skin nova "Apex" (padrão)

A skin atual (grafite azulado, laranja-avermelhado, texto branco sobre o accent, botões em pílula,
brilho no gauge) lembra muito o app original. A Apex muda **cor, forma e tipografia**, não só a cor.

### Direção recomendada: "Apex" (telemetria/pit wall)

| Aspecto | Clássico (atual) | Apex (proposta) |
|---|---|---|
| Fundo | grafite azulado + brilho laranja | grafite neutro `#0b0d10`, sem brilho (no máximo um degradê neutro no topo) |
| Cards | `#1a1e27`, raio 16, sombra grande | `#14171c`, raio 10–12, borda fina, sombra mínima |
| Accent | laranja-vermelho `#ff4d2e`, texto **branco** | âmbar `#ffb020`, texto **escuro** `#1a1200` (inverte a lógica do original) |
| Accent no claro | — | gráfico `#e69500`, texto accent `#8a5200`, preenchimento continua âmbar com texto escuro |
| Abas | segmentado em pílula | sublinhado com barra âmbar de 2 px |
| Números | system-ui 800 | fonte condensada embutida (ex.: *Saira Semi Condensed* ou *Barlow Semi Condensed*, OFL, woff2 local), tabular |
| Gauge de rotação | arco liso com glow | arco com marcas a cada 90° (estilo conta-giros), sem glow, ponta do arco destacada |
| Sliders | trilho 6 px, thumb branco com aro | trilho 4 px, thumb quadrado-arredondado âmbar |
| Status "ocupado" | amarelo `--warn` | o próprio accent pulsando. O `--warn` vira laranja `#ff8a3d` para não brigar com o âmbar |
| Pedais | verde / vermelho / azul | **iguais** (são semânticos: acelerador/freio/embreagem) |

Por que âmbar: não colide com as cores dos pedais (verde, vermelho, azul), é a cor do marcador
de centro que já está no ícone e se distancia bem do vermelho do app original.

**Alternativas** para o protótipo comparar:
- **"Paddock":** índigo/violeta `#7c6cff` sobre grafite frio. Mais "app", menos "carro".
- **"Box":** claro primeiro (light-first), branco quente com accent âmbar escuro. Diferente de todo app de volante.

### Ícone (decisão sua)
O ícone atual (degradê vermelho) combina com o Clássico. Para a Apex virar identidade, sugiro
recolorir para quadrado grafite com volante branco e marcador âmbar (mesma geometria do SVG). É só
trocar 2 cores em `app/assets/icon.svg` e regenerar com `tauri icon`.

### Contraste (obrigatório validar)
Medir, nos dois temas: texto sobre card, `--muted` sobre card, texto escuro sobre âmbar, âmbar como
texto sobre card claro (por isso existe o `--accent-ink`), e o foco `--focus` sobre âmbar.
Mínimo 4.5:1 para texto e 3:1 para gráficos e bordas de controle.

---

## Fase 3: tooltips

### 3.1 Componente (não usar `title=` nativo)
O `title` nativo demora a aparecer, não tem estilo, não abre pelo teclado e não funciona em
touchpad/toque. Proposta de um componente próprio pequeno em `main.js` + CSS:

- Gatilho: `<button type="button" class="info" data-tip="chave.i18n" data-i18n-aria-label="common.moreInfo">`
  com um ícone "i" de 16 px, ao lado do título ou do rótulo.
- Um único `<div role="tooltip" id="tip">` reaproveitado, posicionado por JS
  (`getBoundingClientRect`), que abre abaixo e vira para cima se faltar espaço, sem sair da janela,
  com largura máxima de 320 px.
- Abre com hover (atraso de 250 ms) ou foco. **Clique fixa ou solta** (para touch), `Esc` fecha e
  clicar fora fecha.
- Enquanto está aberto, o gatilho recebe `aria-describedby="tip"`.
- O texto vem do i18n e é retraduzido no `I18N.onChange`.
- Sem Popover API nem CSS anchor positioning: o WebKitGTK das distros LTS pode não ter.
- Respeita `prefers-reduced-motion`.

Variante **badge**: um selo "≈ Aproximação" no cabeçalho do card de simulação, que é ao mesmo
tempo aviso visível e gatilho do tooltip. Aviso importante não pode ficar só escondido no hover.

### 3.2 Onde colocar e o texto (rascunho PT; escrever o EN junto)

| # | Local | Texto (pt-BR) |
|---|---|---|
| 1 | **Simulação**, badge "≈ Aproximação" | "A simulação usa efeitos genéricos em força máxima. Cada jogo envia os seus próprios efeitos, com intensidade, combinação e ritmo diferentes, e vários simuladores calculam quase tudo como força constante. Então a sensação **varia de jogo para jogo**: use isto como ponto de partida e faça o ajuste fino dentro do jogo." |
| 2 | Simulação, rótulo "Efeitos" | "Liga e desliga cada efeito só durante a simulação. Não altera nada gravado no volante." |
| 3 | Simulação, chip "Vibração" | "Vibração leve e contínua, parecida com zebra ou motor. Nos jogos ela muda de força e de ritmo o tempo todo." |
| 4 | Simulação, "Empurrão" | "Um tranco curto, como uma batida ou a traseira escapando. Bom para sentir a força geral e conferir se a direção está certa (ver 'Inverter')." |
| 5 | **Efeitos do jogo**, título | "Esses valores ajustam os efeitos que o jogo envia. Se um jogo não usa algum deles, mexer nesse controle não muda nada naquele jogo. Por isso o mesmo ajuste parece diferente de um jogo para outro." |
| 6 | Force feedback, título | "Limite geral da força do motor. A força configurada no jogo também conta: as duas se combinam. Se estiver forte demais, baixe em um dos dois." |
| 7 | "Inverter direção da força" | "Use só se o volante puxar para o lado errado no jogo. A maioria dos jogos não precisa." |
| 8 | Rotação, título | "Use o mesmo valor do jogo. Se o jogo ajusta a rotação de cada carro sozinho (soft lock), deixe aqui no máximo e deixe o jogo limitar." *(confirmar com testes antes de publicar)* |
| 9 | Perfis oficiais, título | "Valores sugeridos pelo fabricante para cada jogo. São um ponto de partida: o resultado depende também das configurações dentro do jogo." |
| 10 | Badge de origem dos perfis | online: "baixados agora"; cache: "última cópia baixada"; embutido: "cópia que vem com o app, usada sem internet". |
| 11 | Selo "Atual" no card | "Os ajustes atuais do volante são iguais aos deste perfil." |
| 12 | Pedais, botão "Zona morta 5%" | "Ignora os primeiros 5% do curso. Útil se o jogo registra pedal pressionado sem você pisar." |
| 13 | Pedais, "Progressiva" e "Agressiva" | Progressiva: "Mais controle no começo do curso (bom para freio)." Agressiva: "Resposta forte já no começo." |
| 14 | Conexão, texto do modo (ex.: "PC DirectInput") | "Os ajustes valem para o modo atual do volante. Se você trocar de modo no volante, confira de novo." |
| 15 | Teste ao vivo, nota | "Enquanto esta aba está aberta, o volante transmite a posição dos controles para o app." |

Regra: o tooltip **complementa** o texto visível. O que é essencial (ex.: "precisa de cabo USB")
continua na descrição do card.

---

## Fase 4: refinos de UI e usabilidade

### P1: antes do lançamento

| # | Problema hoje | Proposta |
|---|---|---|
| 4.1 | Não há "Sobre", versão nem aviso legal no app | Diálogo **Sobre**: versão (`app.getVersion()` do Tauri), link do GitHub e das Releases, licença GPL, aviso de "sem relação com PCYES/PXN/Lite Star" |
| 4.2 | Cada slider solto gera um toast ("Rotação: 900°", "Efeitos atualizados"…), o que é barulhento | Mostrar **"Salvando… → Salvo ✓"** no próprio card (o `.sync` já existe) e deixar o toast só para erros |
| 4.3 | Aplicar perfil sempre pede confirmação | Aplicar direto e mostrar toast com **"Desfazer"** (reaplica os ajustes anteriores). Precisa de toast com botão de ação e duração maior |
| 4.4 | Na aba Ajustes não aparece qual perfil está ativo | Chip no topo: "Perfil: F1 2023", que vira "Perfil: F1 2023 · modificado" ao mexer em algo |
| 4.5 | Perfil próprio não pode ser renomeado nem atualizado | Menu "⋯" no card próprio: Renomear · Atualizar com os ajustes atuais · Excluir |
| 4.6 | Os botões excluir/duplicar ficam invisíveis até o hover | Deixar visíveis com opacidade baixa em vez de 0 (ajuda a descobrir que existem) |
| 4.7 | Tela de conexão sem ajuda quando não encontra o volante | Bloco expansível **"Não encontrou?"**: Bluetooth do PC ligado · app do celular fechado · volante ligado · Linux: serviço `bluetooth` ativo · Windows: adaptador BLE |
| 4.8 | Toda abertura do app exige procurar de novo | Lembrar o último volante e mostrar o botão "Conectar ao W270 (último usado)" |
| 4.9 | Erros do backend aparecem crus (`String(e)`) | Mapa de erros conhecidos para mensagens i18n, como já foi feito com `usb-not-found`. Levantar as strings de `ble.rs` e `lib.rs` |
| 4.10 | Pedais: curva alterada sem como descartar | Botão **"Descartar"** quando há "não salvo" e um ponto na aba Pedais se houver curva não salva |
| 4.11 | Curvas sem eixos rotulados (`.curve .axis` existe no CSS mas não é usado) | Rótulos "Pisada %" (X) e "Saída %" (Y), com 0 e 100 |
| 4.12 | Simulação: badge de status | Quando ligada, um ponto pulsando "● Simulando" no cabeçalho do card e na aba "Ajustes", para ficar claro que há força ativa |
| 4.13 | Topbar com idioma solto e sem tema | Menu Aparência (Fase 1.3) |

### P2: depois do lançamento
- **Marcador ao vivo sobre a curva do pedal:** com o modo teste ligado na aba Pedais, um ponto
  mostra onde o pedal está agora. É o que mais ajuda a acertar zona morta.
- Clicar no valor (ex.: "80%") para digitar um número exato.
- Atalhos `Ctrl+1..4` para as abas.
- Reconexão automática quando a conexão cai, com overlay "Reconectando…" em vez de voltar para a tela inicial.
- Exportar e importar perfis próprios (JSON).
- Aviso de nova versão (opcional, ligado só se o usuário quiser; consulta a API de releases do GitHub).

---

## Fase 5: QA, revisão e lançamento

1. **QA visual:** abrir o modo demo (`index.html#demo=<aba>&skin=<s>&theme=<t>&lang=<l>`) e
   capturar cada aba × 2 skins × 2 temas × 2 idiomas, **na janela mínima 900×620** e na padrão
   1180×760. Pontos a conferir: o card de simulação cabe sem rolagem estranha, o PT (textos maiores)
   não quebra os layouts, e tooltips perto da borda da janela.
2. **Hardware:** testar no W270 real o modo simulação, desfazer perfil e salvar/descartar curva.
3. **Teclado e leitor de tela:** Tab em todos os tooltips, `Esc`, e popover Aparência navegável.
4. Revisão de código (padrões + spec) e limpeza.
5. Screenshots novos do README em Apex (manter um do Clássico, se quiser) e atualizar a lista de
   funcionalidades (simulação, skins).
6. Versão `0.2.0` nos 5 arquivos listados no README e criação da tag.

---

## Skills a usar em cada etapa

| Etapa | Skill / ferramenta | Para quê |
|---|---|---|
| Fase 2: escolher a skin | `prototype` | Página descartável com as 3 direções (Apex, Paddock, Box) lado a lado na aba Ajustes, para escolher olhando |
| Fase 2: paleta | `dataviz` (validador de cor) | Checar contraste e distinção das cores dos pedais contra o novo accent nos dois temas |
| Fases 3 e 4 | `tdd` (opcional) | Só se for extrair lógica testável (ex.: posicionamento do tooltip, mapa de erros) |
| Fase 5: QA visual | `run` + `claude-in-chrome` | Subir o modo demo, tirar screenshots de todas as combinações e inspecionar |
| Fase 5: revisão | `code-review` e depois `simplify` | Revisar a branch contra `main` e limpar |
| Fase 5: PR | `pr` | Corpo do PR |

---

## Decisões em aberto (com minha recomendação)

1. **Direção da skin:** Apex (âmbar) ✅ recomendada · Paddock · Box. Decidir depois de ver o protótipo.
2. **Recolorir o ícone para a Apex?** Recomendo que sim, senão a identidade fica dividida.
3. **Fonte embutida para números** (~40–80 KB, OFL)? Recomendo que sim, só na Apex.
4. **Aplicar perfil sem confirmação, com Desfazer?** Recomendo que sim: é mais rápido e o desfazer cobre o erro.
5. **Tooltip 8 (soft lock):** testar em 2 ou 3 jogos antes de publicar o texto.
6. **Escopo do lançamento:** P1 inteiro, ou só 4.1, 4.2, 4.7, 4.9, 4.12 e 4.13 para sair mais rápido.

## Estimativa grosseira

| Bloco | Esforço |
|---|---|
| Fase 1 (tokens, skins, menu Aparência) | médio |
| Fase 2 (protótipo + Apex + ícone) | médio |
| Fase 3 (componente + 15 textos × 2 idiomas) | pequeno a médio |
| Fase 4 P1 | médio a grande (4.3, 4.5 e 4.8 são os maiores) |
| Fase 5 | médio (a maior parte é captura e conferência) |
