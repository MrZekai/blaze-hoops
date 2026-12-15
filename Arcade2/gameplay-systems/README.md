# Blaze Hoops — isolated gameplay systems v2

Reference: 0a7fce5092087b4e18655954f15276682611854e. This directory is the only permitted change. No scene integration, graphics or existing demo modifications. No dependencies or SDK.

Run the independent suite from the repository root with Node.js 18+:

```sh
node Arcade2/gameplay-systems/run-tests.mjs
git diff --stat 0a7fce5..HEAD
git diff --exit-code 0a7fce5..HEAD -- . ':(exclude)Arcade2/gameplay-systems/**'
```

See [INTEGRATION.md](INTEGRATION.md) for the v2 event contract, config fields and handoff. See [test evidence](evidence/test-results.json) for the individual cases and seeded simulations. V2 supersedes the earlier v1 APIs; the environment branch and reference commit are preserved. No production UI or local save from v1 has been integrated by this work.
