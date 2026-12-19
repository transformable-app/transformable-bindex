# iOS simulator CLI port — thread handoffs

Use these in **T3 → New thread** (or `t3_thread_launch`) on each repo. Reference implementation: `transformable-bindex` (`apps/mobile/scripts/run-ios-simulator.sh`, `AGENTS.md` → **Mobile iOS Simulator Build**).

**Repos that still need this work**

| Repo | Why |
|------|-----|
| `~/Projects/transformable-trellis` | `AGENTS.md` section is icons+prebuild only; no `ios:sim` script; Podfile lacks iOS 15.1 Pods clamp (has fmt patch). |
| `~/Projects/transformable-wanderwheel` | Long `AGENTS.md` xcodebuild section but no `run-ios-simulator.sh` / `pnpm ios:sim`; no Device Hub booted-sim flow. |

**Already done:** `transformable-bindex`

**Out of scope (no `apps/mobile` monorepo pattern / no stub section):** `transformable-mobile`, `nodesui-mobile`, `splashcalc`, `3twenty9cms-*` — use existing `pnpm ios` or project-specific `docs/validation.md`.

---

## Thread: transformable-trellis

**Title:** Trellis: ios:sim + AGENTS iOS docs

```
Port the Bindex mobile iOS simulator CLI workflow from transformable-bindex into this repo.

Reference:
- /Users/nicks/Projects/transformable-bindex/apps/mobile/scripts/run-ios-simulator.sh
- /Users/nicks/Projects/transformable-bindex/AGENTS.md — "Mobile iOS Simulator Build (Command Line)" and "### Mobile app (`apps/mobile`) & iOS Simulator"

This repo (transformable-trellis):
- apps/mobile: bundle ID app.transformable.trellis, URL scheme trellis://, Xcode scheme Trellis, workspace ios/Trellis.xcworkspace, product Trellis.app
- Add apps/mobile/scripts/run-ios-simulator.sh (adapt Bindex script: SCHEME, BUNDLE_ID, .app name, workspace)
- Add package.json: "ios:sim": "bash scripts/run-ios-simulator.sh"
- Expand AGENTS.md "Mobile iOS Simulator Build" to Bindex depth (pnpm ios, pod install, Device Hub env vars, Metro, manual xcodebuild)
- Podfile: add post_install clamp IPHONEOS_DEPLOYMENT_TARGET to at least 15.1 for all Pod targets (Bindex Podfile pattern); fmt patch already present; plugins/withTrellisFmt.js exists for prebuild

Do not commit unless asked. Mention AGENTS.md edits in the final reply.
```

---

## Thread: transformable-wanderwheel

**Title:** Wanderwheel: ios:sim + Device Hub docs

```
Align Wanderwheel mobile iOS terminal/Device Hub workflow with transformable-bindex.

Reference:
- /Users/nicks/Projects/transformable-bindex/apps/mobile/scripts/run-ios-simulator.sh
- /Users/nicks/Projects/transformable-bindex/AGENTS.md — "Mobile iOS Simulator Build (Command Line)"

Add:
1. apps/mobile/scripts/run-ios-simulator.sh — Wanderwheel.xcworkspace, scheme Wanderwheel, bundle app.transformable.wanderwheel, Wanderwheel.app; same SIM_UDID / DEVICE_HUB / booted-sim behavior as Bindex
2. package.json: "ios:sim": "bash scripts/run-ios-simulator.sh"
3. Update AGENTS.md Mobile iOS section: lead with pnpm ios:sim and Device Hub; keep existing manual xcodebuild + IPHONEOS_DEPLOYMENT_TARGET=15.0 notes where useful (Podfile already clamps to 15.1)

Do not commit unless asked. Mention AGENTS.md edits in the final reply.
```