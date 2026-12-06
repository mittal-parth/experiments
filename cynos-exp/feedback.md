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
- Since Cynos Scan is using the inference API under the hood, its possibly a good idea to include this as a trial agent as well (or the only example). This (at least to me) was the simplest use case of the inference API instead of the other more complex examples. This also fits in with what Averlon already does so explaining this becomes much easier. (Again, this is from my experience and if enterprise things otherwise then cool). 
> Edit: After testing I understood why this is not an example. It does take up a very long time and a lot of tokens so perhaps not a good idea to do so._
    - I also liked that the scan comes with a CLI which is again more intuitive with a simple command for both humans and agents.
    - Better if it comes with the same connect your project from GitHub experience as mentioned earlier. I connect, scan runs on its own, and sends me a report or a PR, whichever preferred. Can be automatically converted into a CI that runs everytime a new push happens to keep them up to date. Essentially becomes my go to security scanner in CI. 
    - Good example to look at would be the PostHog setup experience. After connecting my project, the posthog wizard automatically reads my project, adds relevant analytics code to the repo and opens up a PR.
- The first request using curl can take time - would be good if there is some indication with logs / similar. The request may also timeout.
- Good to have a direct 'Add to Claude Code', 'Add to Codex', 'Add to Cursor' etc button for MCP config
- Since its a read only MCP server, can just convert them into skills and allow someone to add the skills instead. The MCP server seems to be exposing only read-only functions to fetch data which could be converted into a re-useable skill. Easier to invoke using a `/` or `$` command if its a skill only when needed.



### UI
- Dark mode's billing section does not follow the dark theme

![](./Screenshot%202026-12-06%20at%2010.19.49 PM.png)




