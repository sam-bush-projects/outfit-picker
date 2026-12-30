# Outfit Picker

Takes the decision out of getting dressed. Save outfits you like as photos, and each morning the app picks one that suits today's weather and occasion.

**Status:** being built. All five parts of its first version are built: save outfits, get a suggestion, use today's weather, add old photos, and open it offline from the home screen. "Outfit Picker" is a working name.

## How it's built

- A TypeScript web app for your phone, hosted as static files on Cloudflare. No server, database or accounts: photos stay on the phone.
- Built by AI coding agents under human review. The harness (specs, checks, agents and rules) comes from [ai-bootstrap](https://github.com/sam-bush-projects/ai-bootstrap).

## Work on it

1. Run `pnpm install`, then `pnpm check`. It needs Node 26, pnpm and `jq`.
2. Do the human setup in [`docs/setup.md`](docs/setup.md) before the first feature.
3. Add the project's own sensitive paths to `.github/security-paths.txt`. A change to a listed path needs a security review before the push.
4. Start your first feature by describing it. A new idea starts with the `grill-me` interview, unless you say skip, and `write-spec` then drafts the spec from the agreed brief.

- What it is and why: [`docs/briefs/outfit-picker.md`](docs/briefs/outfit-picker.md)
- Rules for agents: [`AGENTS.md`](AGENTS.md)
- Specs: [`docs/specs/`](docs/specs/README.md)
- Harness decisions: [`docs/harness-plan.md`](docs/harness-plan.md)
