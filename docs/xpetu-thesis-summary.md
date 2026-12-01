# Win Probability Estimation for Strategic Decision-Making in Esports — Summary

- **Title:** *Win probability estimation for strategic decision-making in esports*
- **Author:** xPetu (Master’s Thesis in Mathematics and Operations Research — Major: Systems and Operations Research, August 26, 2024, 38 pages)
- **Source:** [Thesis_xPetu.pdf (Google Drive)](https://drive.google.com/file/d/1CkYW0JdMfXXcczFvqjXcfp64D8eMIq1d/view)
- **Core Goal:** Formalize **Win Probability Added (WPA)** in a general, game-agnostic mathematical framework to move esports analytics from *descriptive* stats to *prescriptive* strategy optimization, demonstrated through a *League of Legends* (LoL) itemization case study.

---

## 1. Problem & Motivation (Chapters 1–3)

Simple aggregate metrics like **win rate** are unreliable for comparing strategic choices in esports because of four core challenges:

1. **Action selection bias:** Players pick certain options when already ahead ("win-more" choices, inflating win rate) or as a default/desperation choice when behind (deflating win rate).
2. **Variance and external factors:** In 5v5 games, teammates and opponents heavily obscure any single player's choice.
3. **Complex, delayed action effects:** Many choices (e.g., stacking items like *Mejai’s Soulstealer*) pay off unpredictably over long horizons and don't fit simple Markov state-to-state transition tables.
4. **Game state representation:** High-dimensional, partially observable states constrained by public game APIs.

The background review bridges traditional sports win-probability metrics (baseball win values, NBA End-of-Game Tactics Metric, NFL random forests, soccer Bayesian models and Added Goal Value) with esports outcome prediction (Do et al., White & Romano, Silva et al., Kim et al., Maymin) and game-playing AI (AlphaGo/AlphaZero, AlphaStar, OpenAI Five — noting that OpenAI Five bypassed itemization by defaulting to popular builds, and that sampling independent states per match prevents temporal correlation overfitting).

---

## 2. Methodology: Contextualized Action Evaluation (Chapter 4)

For a two-team zero-sum game with no draws, the thesis assumes a well-calibrated win-probability estimator $w(x) \approx \Pr(y = 1 \mid x)$, evaluated using **Accuracy**, **Expected Calibration Error (ECE)**, and **reliability diagrams**.

Given a historical dataset of actions $D = \{d^{(1)}, \dots, d^{(N)}\}$, each datapoint $d^{(i)} = (a^{(i)}, x^{(i)}, z^{(i)})$ records:
- $a^{(i)}$: the discrete action taken (e.g., purchasing an item)
- $x^{(i)}$: the initial game state when the action takes effect
- $z^{(i)}$: the final game state when the action's effect ends (e.g., item sold/upgraded, or the terminal state of the match)

From these, the thesis defines two per-instance metrics:
- **Initial Win Probability:** $W(d^{(i)}) = w(x^{(i)})$
- **Win Probability Added (WPA):** $\Delta W(d^{(i)}) = w(z^{(i)}) - w(x^{(i)})$

To reduce noise and isolate context, both are averaged across all instances of action $a$ taken in a set of similar game states $X$:
- **Mean Initial Win Probability** $W_X(a)$: quantifies **selection bias** (>50% means the action is mostly chosen when ahead; <50% when behind).
- **Mean Win Probability Added** $\Delta W_X(a)$: quantifies the **debiased average impact** of the action in context $X$. By the law of large numbers, as sample size $K \to \infty$ and $X \to \{x\}$, $\Delta W_X(a)$ converges to $\Pr(y = 1 \mid x, a) - \Pr(y = 1 \mid x)$, allowing a player to approximate the optimal action as $\arg\max_{a \in A} \Delta W_{X^*}(a)$.

---

## 3. League of Legends Case Study (Chapter 5)

### A. In-Game Win Probability Model
- **Data:** 400,000 Ranked matches from Patch 14.15 via the Riot API (350,000 train / 50,000 test; 5,653,687 test game states). One game state is sampled uniformly per 5-minute interval to avoid correlated-state overfitting and event-frequency skew.
- **Model & Features:** A single-state Deep Neural Network (DNN) following a Markovian assumption (no historical momentum features). Inputs are 10× per-player features (2D map coordinates, level, gold, damage dealt/taken, kills, assists, deaths), per-team objectives (Voidgrubs, Dragons, Barons, Turrets, Inhibitors), in-game time, and average Rank. **Items are intentionally excluded** from the state features.
- **Performance:** **75.9% aggregate accuracy** and **0.90% ECE** ($M = 20$ bins), outperforming prior LoL literature in accuracy (e.g., Kim et al.'s calibrated DNN at 73.8% accuracy / 0.57% ECE; Silva et al.'s RNN at 63.9%–83.5%).
  - Accuracy rises from **55.8%** in 0–4 min to a peak of **84.8%** in 24–28 min, then drops slightly past 30 min (fewer late-game samples plus higher variance from Elder Dragon and long death timers).
  - Calibration is tightest early (0–10 min ECE: 0.67%) and degrades slightly later (20–30 min ECE: 1.59%).

### B. Contextualized Evaluation of Shen’s First Legendary Item
To avoid the combinatorial explosion of full 6-item builds ($107!/101! \approx 1.3 \times 10^{12}$), the case study evaluates Shen's **first legendary item** in the top lane across 8,206 purchases of his four most popular options:

| Item | Overall $\Delta W$ / $W$ / Win Rate ($K$) | vs. Physical Damage $\Delta W$ / $W$ ($K$) | vs. Magic Damage $\Delta W$ / $W$ ($K$) |
| :--- | :---: | :---: | :---: |
| **Titanic Hydra** | **+1.46%** / 51.41% / 51.94% (2,189) | **+1.94%** / 51.49% (1,696) | -0.21% / 51.16% (493) |
| **Heartsteel** | +0.66% / 53.66% / **54.15%** (1,411) | +0.23% / 53.49% (1,107) | **+2.24%** / 54.26% (304) |
| **Sunfire Aegis** | -0.51% / 50.53% / 49.10% (3,004) | -0.68% / 50.34% (2,791) | +1.75% / 53.04% (213) |
| **Hollow Radiance** | -0.84% / 52.76% / 51.25% (1,602) | -0.71% / 53.01% (400) | **-0.88%** / 52.67% (1,202) |

**Key Findings:**
- **Raw win rate is deceptive:** Overall, *Heartsteel* has the highest raw win rate (54.15%), but its high $W$ (53.66%) reveals heavy selection bias — players buy it when already snowballing. *Titanic Hydra* actually generates more than double the win probability added (+1.46% vs. +0.66%).
- **Vs. Physical Damage (73% of matchups):** *Titanic Hydra* clearly dominates ($\Delta W = +1.94\%$), covering Shen’s waveclear weakness and synergizing with his Q. *Sunfire Aegis* is over-bought as a default item ($K = 2,791$, lowest $W$), likely hurting its $\Delta W$.
- **Vs. Magic Damage (27% of matchups):** Strikingly, the most popular choice — *Hollow Radiance* (54.5% of purchases) — performs the **worst** ($\Delta W = -0.88\%$). *Heartsteel* leads ($\Delta W = +2.24\%$), and *Sunfire Aegis* also performs well ($\Delta W = +1.75\%$, likely bought when ahead to itemize against enemy AD threats rather than the lane opponent). The author notes the magic-damage subgroup findings are tentative due to smaller sample sizes.

---

## 4. Limitations & Conclusions (Chapter 6)

- **Specificity vs. sample-size trade-off:** Narrowing the game-state context $X$ makes recommendations more tailored, but rapidly shrinks sample size $K$ and reliability. Finding the optimal state-grouping $X$ is highlighted as key future work.
- **Scope limits:** The thesis omits the exact DNN architecture details (focusing on methodology rather than model engineering) and restricts the case study to one champion's first legendary item.
- **Takeaway:** WPA ($\Delta W$) paired with initial win probability ($W$) reveals actionable, counterintuitive insights that raw win rate hides, though domain expertise and human judgment remain essential to interpret the numbers properly.
