# Cynos 

[Website](https://www.averlon.ai/cynos)

## Process
- Signed in with GitHub, used the promo code
- Good that promo does not need CC if the value is 0
- Followed the getting started docs. Ran the first curl request, and then added the MCP server.
- Used it mainly for Cynos Scan in Cursor Cloud on the Grok 4.7 High model.

## Feedback

- Could show filters categories (providers like Meta) in the Models section
- After billing, auto redirect to the 'Getting Started' section so that the users nows what to do
- nit: Could consider the product tagline to be something like the _auto mode for cyber agents_ OR _Cursor Router for Cyber Security_
- I was confused with what to do first. In my opinion, if a user has read the product page and then come to the dashboard, its probably a better idea show the 'Build your own' section _before_ the 'Try an Agent' section. Try an agent is only like a static demo so it could be just rephrased to examples and moved down.
- Another way to look at it: I thought, 'Try an Agent' would allow me connect to GitHub, import my project and then run one of the pre-defined agents. But these were only static examples so they don't serve much purpose to the user as its not running on their data. It could be static data as well, how would the customer know
- Since Cynos Scan is using the inference API under the hood, its possibly a good idea to include this as a trial agent as well (or the only example). This (at least to me) was the simplest use case of the inference API instead of the other more complex examples. This also fits in with what Averlon already does so explaining this becomes much easier. (Again, this is from my experience and if enterprise things otherwise then cool).  _Edit: After testing I understood why this is not an example. It does take up a very long time and a lot of tokens so perhaps not a good idea to do so._

    - I also liked that the scan comes with a CLI which is again more intuitive with a simple command for both humans and agents.
    - Better if it comes with the same connect your project from GitHub experience as mentioned earlier. I connect, scan runs on its own, and sends me a report or a PR, whichever preferred. Can be automatically converted into a CI that runs everytime a new push happens to keep them up to date. Essentially becomes my go to security scanner in CI. 
    - Good example to look at would be the PostHog setup experience. After connecting my project, the posthog wizard automatically reads my project, adds relevant analytics code to the repo and opens up a PR.
- The first request using curl can take time - would be good if there is some indication with logs / similar. The request may also timeout.
- Good to have a direct 'Add to Claude Code', 'Add to Codex', 'Add to Cursor' etc button for MCP config
- Since its a read only MCP server, can just convert them into skills and allow someone to add the skills instead. The MCP server seems to be exposing only read-only functions to fetch data which could be converted into a re-useable skill. Easier to invoke using a `/` or `$` command if its a skill only when needed.



### UI
- Dark mode's billing section does not follow the dark theme

![](./Screenshot%202026-12-06%20at%2010.19.49 PM.png)

## Scan results

Full scans with `cynos scan . --headless` (`@averlon-ai/cynos` 0.3.2). Times are the CLI totals. Token counts are rounded from the CLI summary. The link is that run's `report.md`, copied unchanged.

On the dashboard after these scans, overall spend is **$14.77**, with **41% saved**. **79M** tokens, **8.3K** requests, **99.8%** success rate.

### [bindu](https://github.com/mittal-parth/bindu) (`e0b7dca00944`)

- **Result:** 5 findings (2 medium, 2 low, 1 informational)
- **Time:** 40m 55s total (scan phase 39m 10s)
- **Tokens:** scan about 12.8 million in (10.4 million cached), 607 thousand out (533 thousand reasoning); review about 2.1 million in (1.9 million cached), 29 thousand out. Knowledge base $0.15
- **Full analysis:** [bindu-report.md](./bindu-report.md)

### [sadak](https://github.com/mittal-parth/sadak) (`4bbdf7e9e5e9`)

- **Result:** 14 findings (2 high, 3 medium, 7 low, 2 informational)
- **Time:** 33m 32s total (scan phase 31m 15s)
- **Tokens:** scan about 9.6 million in (7.6 million cached), 328 thousand out (258 thousand reasoning); review about 2.4 million in (2.2 million cached), 39 thousand out. Knowledge base $0.24
- **Full analysis:** [sadak-report.md](./sadak-report.md)

### [claude-clan](https://github.com/mittal-parth/claude-clan) (`319a78b664a4`)

- **Result:** 20 findings (3 high, 9 medium, 6 low, 2 informational)
- **Time:** 57m 12s total (scan phase 53m 24s)
- **Tokens:** scan about 31.9 million in (29.2 million cached), 1.1 million out (925 thousand reasoning); review about 5.2 million in (5.0 million cached), 36 thousand out. Knowledge base $0.20
- **Full analysis:** [claude-clan-report.md](./claude-clan-report.md)
