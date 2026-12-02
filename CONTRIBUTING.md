# CONTRIBUTORS

Check this one https://github.com/firstcontributions/first-contributions

So if you want to help me with code, I will be really happy.
On first version it's always very dirty. I planned first versions like proof of concept, and we
can use AI first time. But from v2.X i planned use my classic coding style.

# Setup local Dev Environment

## Docker

- You can use a compose.yml for quick setup or install dependencies manually
- Use env.example (has root env and env for every app in `/apps` directory)

## Manual

- Install the latest version of [BUN](https://github.com/oven-sh/bun/releases)
- Install `bun i` and `bun dev` for running turborepo (all apps will be executed, so read about
  TurboRepo manuals)

# Unit test

- We are using biome for lint, format files. If you are using Jetbrains IDEA, i recommended turn
  on auto format in biome settings of your IDE
- `bun run test` for testing. Use bun/elysia tests or vitest if no this one

# Pull Request Guidelines

Recommended to use `develop` branch as a base to work on.

### General Recommendation

- Please kindly verify that you have run test suite before request a review from maintainers with
  `bun run test`
- AI generated pull request without human interaction, review and supervision may result in close without further notice or ban from future contribution

### Contributor terms

PleiadesOrchestra is offered under the AGPL and also under a [commercial license](COMMERCIAL.md), so a contribution can be merged only if its author accepts these terms. Accept them by writing `I accept the contributor terms` in the pull request.

By submitting a contribution (code, documentation or other material) you:

1. confirm that you wrote it or otherwise have the right to submit it under these terms, including any permission your employer's rights require, and that you point out any part that is someone else's, with its license;
2. grant Danil Golota a worldwide, perpetual, irrevocable, non-exclusive, royalty-free license, with the right to sublicense, to use, copy, modify, publish, distribute and license it under any terms, including commercial ones;
3. grant, to Danil Golota and to everyone who receives the software, a worldwide, perpetual, irrevocable, royalty-free patent license for any of your patents the contribution necessarily infringes;
4. keep your copyright. The contribution is also published under the license of the part of the repository it goes into.

You provide the contribution as is, without warranties.

### Adding New Features

- tag `francyfox (hellizart)`, provide reason

### Fixing Bug

- When opening a pull request fixing existing issue, please kindly include the issue link or id in the description
- Provide a detailed description of the bug in the PR (screens, logs +++)

### Thanks

All, I really appreciate this.
