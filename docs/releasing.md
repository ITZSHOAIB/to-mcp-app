# Releasing

Releases use [changesets](https://github.com/changesets/changesets) and npm trusted publishing (OIDC). No npm token is stored in the repo.

## Normal release

1. A pull request that changes what users get adds a changeset: `corepack pnpm changeset`.
2. When it merges, the Release workflow opens or updates the **Version packages** pull request. It bumps the version and writes `CHANGELOG.md`.
3. Merging that pull request runs Release again, which builds and publishes to npm with provenance.

For a pre-release line, run `corepack pnpm changeset pre enter <tag>` in a pull request: versions then come out as `x.y.z-<tag>.N` on the `<tag>` dist-tag, and `corepack pnpm changeset pre exit` ends it. Until a package has had one normal release, changesets publishes its pre-releases to `latest` as well. `0.1.0-beta.0` went out that way (#21), and `0.1.0` (#40) left pre mode.

## One-off bootstrap

npm sets up a trusted publisher in the package's settings, so the package must exist before CI can publish it. The first version went out by hand, once. Steps 1 to 3 were done on 2026-12-23 for `0.1.0-beta.0`; steps 4 and 5 come with the first version CI publishes.

1. Merge the pull request that added this file. Release opens **Version packages (beta)**, bumping to `0.1.0-beta.0`.
2. Check out that branch, then publish it from your machine:

   ```sh
   git fetch origin changeset-release/main && git switch changeset-release/main
   corepack pnpm install --frozen-lockfile
   corepack pnpm build
   npm login
   npm publish --tag beta --access public
   ```

   The first publish also points `latest` at this version; npm always needs a `latest`. It moves to `0.1.0` when that ships.
3. Merge **Version packages (beta)**. Release sees `0.1.0-beta.0` already on npm and skips it.
4. Right before merging the next version pull request (the first one CI publishes), open the package on npmjs.com, **Settings → Trusted publishing**, and add GitHub Actions: owner `ITZSHOAIB`, repository `to-mcp-app`, workflow `release.yml`, no environment. Allow direct publishing with `npm publish`, not only staged publishing. A new setup expires unless it publishes within 2 days, so don't add it earlier.
5. Once CI has published, under **Publishing access** require two-factor authentication and disallow tokens.
