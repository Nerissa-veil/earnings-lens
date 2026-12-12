# AI summary: test log

How the AI summary was checked against real earnings filings, what went wrong, and what was changed.

**Read this first.** Only three filings have been tested. The prompt was improved using the AMD and Microsoft filings, so those two are not independent tests. Bank of America was the first filing the prompt had not been tuned on. Manual reading time has not been measured yet, so no time-saving figure is claimed.

## What is checked for each filing

| # | Check | How |
|---|---|---|
| 1 | Numbers are correct | Compare each explanation with the quoted sentence: figures, units and signs must match |
| 2 | Key facts are the right ones | Revenue, profit and guidance should be there if the filing has them |
| 3 | Bad news is not missed | Search the filing for `decrease`, `decline`, `down`, `lower`, `loss`, `charge` and compare |
| 4 | Tone label is fair | "Mostly good / Mostly bad / Mixed" matches a careful reader's view |
| 5 | AI time | From pressing *Analyse* to the summary appearing |
| 6 | Manual time | Time for a person to find the same facts and risks without the tool (not yet measured) |

## Results

### AMD, Q3 2025 (PDF, 14 pages)

| | |
|---|---|
| Date | 2026-12-11 |
| AI time | About 20 seconds |
| Numbers | All correct |
| Tone | Mostly good: fair |
| Points removed by the quote check | 1 |
| Missed | Before the prompt change: two pieces of bad news (Embedded revenue down 8%; no MI308 revenue from China). After: none |
| Note | Used to improve the prompt, so not an independent test |

### Microsoft, quarter ended 30 September 2026 (Microsoft's fiscal Q1 2027; saved web page)

| | |
|---|---|
| Date | 2026-12-12 |
| Numbers | All correct. One wrong Chinese term: "operating income" was translated as a revenue term instead of a profit term |
| Tone | Mostly good: fair |
| Found | Devices and Consumer revenue down 3%, Windows OEM and Devices down 22%, Xbox down 2%. Ignored the adverts saved with the page |
| Missed at first | Net income growth of 32% was largely due to a loss on OpenAI investments a year earlier (18% without it). Capital spending doubled ($39.4bn vs $19.4bn) and cash and short-term investments fell ($76.8bn to $64.5bn); these appear only in the tables |
| Note | Used to improve the prompt, so not an independent test |

### Bank of America, Q3 2026 (PDF, 19 pages)

| | |
|---|---|
| Date | 2026-12-12 |
| AI time | 36 seconds, including the portfolio analysis |
| Numbers | All correct in a spot check |
| Tone | Mixed: fair |
| Points removed by the quote check | 1 |
| Found | A $1.2bn regulatory settlement charge, sales and trading revenue down 5% (FICC down 17%), CET1 capital down $3.2bn |
| Missed | **Net income fell year over year ($6.9bn vs $8.3bn; EPS $0.91 vs $1.04)**, the most important point. Noninterest expense up $2.4bn. Investment banking fees down 11% was listed as a key fact instead of a risk |
| Other | The last 2 pages (notes) were beyond the length limit and not read. The publication date was not detected and was entered by hand |
| Note | **First filing the prompt was not tuned on** |

## Changes made

| Date | Problem found | Change | Result on re-test |
|---|---|---|---|
| 2026-12-11 | AMD: missed two pieces of bad news and quoted the CEO's praise instead | Ask for bad news and risks as a separate list; never use executives' opinions | Both found |
| 2026-12-12 | Microsoft: "operating income" given a revenue term in Chinese | Give the model a glossary of financial terms | Correct terms used |
| 2026-12-12 | Microsoft: did not explain why net income grew much faster than revenue | When profit moves much more than revenue, name any one-off item and give figures with and without it | Both figures shown and the OpenAI investment named |
| 2026-12-12 | Numbers that exist only in tables could not be used | Allow a whole table row as the quote | AMD used the revenue and operating income rows |
| 2026-12-12 | AMD: two correct MI308 points were removed by the quote check | Treat ™ and "TM" as the same, and allow a sentence split across two PDF lines | Both kept; an invented sentence is still removed |
| 2026-12-12 | The AI service was sometimes unreachable | Retry up to 3 times | No failures since |
| 2026-12-12 | Saved web pages include menus and adverts | Read only the main content when the page marks it | Microsoft page went from 422 to 288 passages; capital spending was then found |
| 2026-12-12 | Explanations of table rows just repeated the row | Ask for the item, the two periods and the change | "Additions to property and equipment were $39.4bn, up from $19.4bn" |
| 2026-12-12 | Headline called Microsoft's fiscal Q1 2027 "Q1 2026" | Do not name the period in the headline (the page shows it) | Not seen again |
| 2026-12-12 | Bank of America: "3Q26" not recognised; a date was taken from a footnote | Recognise "3Q26"; take the date only from the dateline, otherwise leave it blank | Quarter correct; date left for the reviewer |

**Still open**

- Bank of America: the fall in net income was not pointed out. This is why a person reviews every summary.
- Results vary between runs of the same filing (for example, the OpenAI note sometimes appears and sometimes does not).
- More unseen filings are needed before saying how accurate the summary is.

## Error handling

| Case | How | Expected | Result |
|---|---|---|---|
| Wrong API key | Enter an invalid key in Settings | "Key rejected, not saved"; the saved key keeps working | Passed (2026-12-11, against a mock AI service) |
| Unsupported stock | Add `TSLA,10,USD` to the holdings | Message that the stock is not supported | Passed (2026-12-11) |
| No network | Analyse a filing while offline | "AI could not be reached"; the keyword results still show | Not tested yet |
