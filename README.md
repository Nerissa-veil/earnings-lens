# EarningsLens

EarningsLens is a prototype that helps a brokerage employee review a company's earnings filing and decide whether it matters for a client.

The employee uploads a filing. The tool answers three questions, then a person approves or returns the result:

1. **What does the filing say?** An AI model lists the key facts and, separately, the bad news and risks. Every quoted sentence is checked against the filing by code.
2. **Does it affect the client?** How much of the client's portfolio is in this company and its industry.
3. **What would a fall cost?** The loss if that industry fell by a percentage the reviewer chooses.
4. **Decision.** The reviewer approves or returns the analysis (with a reason). Every decision is saved to an audit log.

> Status: working prototype that runs on one computer. It is not deployed and has been tested on three filings (AMD, Microsoft, Bank of America). See [Limitations](#limitations).

## Screenshots

**1. Add a filing.** Upload a PDF or a saved web page. The company, quarter and date are filled in from the file for the reviewer to check.

![Upload a filing](docs/screenshots/1-upload.png)

**2. What does the filing say?** Key facts and, separately, bad news and risks. Each point shows the exact sentence or table row it is based on, checked by code, with links to that spot in the filing and on the company's website.

![AI summary with verified quotes](docs/screenshots/2-ai-summary.png)

**3. Client impact and the decision.** Exposure, a "what if" loss, and approve / return next to the source document.

![Client impact and decision](docs/screenshots/3-impact-and-decision.png)

**4. Review log.** Every decision is saved with its time, impact and reason, and can be exported to CSV. A returned review must say why.

![Review log](docs/screenshots/4-review-log.png)

<sub>Screenshots 1–3: Microsoft's earnings release for the quarter ended 30 September 2026, with a sample portfolio. Screenshot 4: three demonstration reviews entered by a script, so the review time shown is not a real measurement. Prices are synthetic.</sub>

## Why

Reading a filing, checking which clients hold the stock, and writing a short note is repeated work. This prototype automates the reading and the arithmetic, while keeping a person responsible for the final decision.

| Before (manual) | After (this prototype) |
|---|---|
| Read the whole filing to find the key numbers and risks | AI lists key facts and risks, each linked to its sentence in the filing |
| Look up the client's holdings and work out the exposure | Calculated automatically |
| Write a note and record the decision by hand | Approve / return in one click; saved to a log with time and reason |

### Process before and after

The "before" flow is a typical manual process, written as an assumption for this prototype rather than a description of any particular firm.

**Before: manual**

```mermaid
flowchart LR
  A[Filing published] --> B[Analyst reads<br/>the whole filing]
  B --> C[Picks out key numbers<br/>and risks]
  C --> D[Looks up which clients<br/>hold the stock]
  D --> E[Works out exposure<br/>in a spreadsheet]
  E --> F[Writes a note]
  F --> G{Manager<br/>checks}
  G -->|OK| H[Decision recorded<br/>by email or spreadsheet]
  G -->|Not OK| B
```

**After: this prototype**

```mermaid
flowchart LR
  A[Reviewer uploads<br/>the filing] --> B[Read file, fill in<br/>company / quarter / date]
  B --> C[AI lists key facts<br/>and risks]
  C --> D[Code checks every<br/>quote against the filing]
  B --> E[FinSentinel works out<br/>exposure and loss]
  D --> F{Reviewer checks<br/>against the source}
  E --> F
  F -->|Approve| G[(Saved to audit log)]
  F -->|Return, with reason| G
  classDef person fill:#fff4d6,stroke:#b7791f,color:#000
  classDef auto fill:#e6effc,stroke:#2b59c3,color:#000
  class A,F person
  class B,C,D,E,G auto
```

Yellow steps are done by a person; blue steps are automatic. The person still makes every decision; the tool removes the reading and the arithmetic.

## How it works

```mermaid
flowchart LR
  U[Reviewer in browser] --> W[Web app<br/>Node.js]
  W -->|filing text + holdings| F1[n8n workflow:<br/>filing review]
  F1 --> FS[FinSentinel API<br/>exposure and scenario]
  F1 -->|waits for decision| H{Approve / return}
  H --> L[(n8n Data Table<br/>audit log)]
  W -->|filing text only| F2[n8n workflow:<br/>AI summary]
  F2 --> AI[LLM<br/>DeepSeek-V3 via SiliconFlow]
  F2 -->|quotes checked<br/>against the filing| W
```

- **Web app** (`frontend/`): upload PDF, HTML or text; read PDFs in the browser with pdf.js; show the source next to each AI point; English / Chinese.
- **n8n workflows** (`workflow/`):
  - `filing-review-web.json`: sends the filing to FinSentinel, returns the result, then **pauses until a person decides** (n8n Wait node) and writes the decision to a Data Table.
  - `filing-ai.json`: asks the AI model for key facts and risks, then removes any point whose quote does not appear word for word in the filing.
  - `filing-review.json`: an earlier, form-only version of the same review flow.
- **FinSentinel** ([ChenYilyc/FinSentinel](https://github.com/ChenYilyc/FinSentinel)) does the portfolio and filing analysis. It was built by a friend and is used here with permission, through its HTTP API only. None of its code is copied into this repository.

## AI safeguards

- **Quotes are verified by code.** The model must quote a sentence or a table row from the filing for every point. If the quote is not found in the filing, the point is dropped and the page says how many were dropped.
- **Risks are asked for separately.** Companies present results favourably. A first test missed two pieces of bad news in an AMD filing, so the prompt now asks for unfavourable facts as a separate list. If none are found, the page says this does not mean there are none.
- **The model sees the filing only**, never the client's holdings.
- **The API key never reaches the browser.** It is saved encrypted on the computer (Windows DPAPI) and added by the local server when n8n calls the model, so it is not stored in n8n's execution history.
- **A person makes the decision.** Returning an analysis requires a reason.

## What I built

FinSentinel (the analysis API) is my friend's work. I built everything in this repository:

- the review process design and the n8n workflows, including the human approval step and audit log
- the web app: file upload and PDF reading, AI summary with quote checking, client exposure view, review history with CSV export
- the AI prompt and the verification step, and the tests described below

## Limitations

- Supports the 10 stocks FinSentinel knows (AMD, BAC, CRM, CVX, JNJ, JPM, MSFT, NVDA, PFE, XOM) plus cash. Prices are **synthetic**, for demonstration.
- The loss figure is a "what if" for a decline the reviewer enters. It is not a forecast.
- The AI summary has been tested on three filings so far, and the prompt was improved using two of them, so only the Bank of America test was unseen. In that test it found a $1.2 billion regulatory charge but did not point out that net income fell from a year earlier. Details are in [evaluation/ai-test-log.md](evaluation/ai-test-log.md).
- Runs on one computer (`127.0.0.1`). It has no user accounts and is not meant to be exposed to the internet.
- Scanned (image-only) PDFs are not supported.
- Not investment advice.

## Run it locally

Requirements: Node.js 20.11 or newer, and FinSentinel's own requirements (Python and uv; see its README). Saving the AI key in the web page needs Windows; on other systems set `AI_API_KEY` instead.

1. **Get and start [FinSentinel](https://github.com/ChenYilyc/FinSentinel)** on port 8000, following its README:
   ```bash
   uv run --no-sync python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
   ```
2. **Start n8n** on port 5678:
   ```bash
   npx n8n start
   ```
   Then in n8n, import the three files in `workflow/` and publish them. Tested with n8n 2.49.
3. **Start the web app** on port 5500:
   ```bash
   node frontend/server.mjs
   ```
4. Open http://localhost:5500. To turn on AI summaries, go to **Settings** and paste a SiliconFlow API key.

Optional environment variables for the web app: `AI_API_KEY`, `AI_BASE` (any OpenAI-compatible endpoint, default `https://api.siliconflow.cn/v1`), `AI_MODEL` (default `deepseek-ai/DeepSeek-V3`), `PORT`.

## Credits

- **[FinSentinel](https://github.com/ChenYilyc/FinSentinel)** by [ChenYilyc](https://github.com/ChenYilyc) is the analysis backend this project depends on: portfolio exposure, the industry scenario, filing keyword evidence, the market forecast page and the synthetic price data. It is used with the author's permission, through its HTTP API only; none of its code is included here. To run this project you need a copy of FinSentinel (see [Run it locally](#run-it-locally)).
- **[pdf.js](https://github.com/mozilla/pdf.js)** by Mozilla (Apache-2.0) reads PDFs in the browser. It is included in `frontend/public/vendor/` with its licence file.
- **[n8n](https://n8n.io)** runs the workflows. **DeepSeek-V3**, served by **SiliconFlow**, writes the AI summaries.

## License

The code in this repository is released under the [MIT License](LICENSE).

This licence covers only this repository. [FinSentinel](https://github.com/ChenYilyc/FinSentinel) is a separate project by its own author and is not covered by it. pdf.js in `frontend/public/vendor/` keeps its own Apache-2.0 licence.
