# Validation record

## Current view and ball boundaries

The resting opening now splits the difference between the earlier permanent-base
and full-opening views. Each end baseline is 3 mm plus one quarter of the height
above the capped reference. The bar travel cap continues to limit displacement
using that same reference height. The default reference is 160 cm; the former
60 cm and 120 cm saved defaults migrate once, while custom caps remain unchanged.
With the default two balls and flight setting, full travel rises from 39.21 cm to 53.21 cm
per end where enclosure height permits. Native geometry tests
check travel and flight against the same reference at every supported height.
`box-depth.spec.mjs` checks actual live balls at both screen edges after viewport
changes. Native tests cover each of the nine banks, moving side planes, source
pigments, invalid inputs and exact replay. The browser supplies its actual camera
frustum planes; it does not clamp rendered ball positions. Protocol 28/report v14
record the planes with all other fixed-tick inputs. The selected depth and the
top/bottom bar surfaces still constrain physical motion.

Collision updates use the balls' conservative reach, not the width of empty
visible banks. The worker recomputes that range after each contact step and
retains twice the substep velocity/moving-surface reach and a whole outer tick
of force prediction padding.
Disabled posts use the current scroll phase when the worker bounds contact
speeds. Native tests retain all nine banks, fast impacts and source pigments.
The changed solver ordering can change trajectories; older reports require the
matching historical engine. Current reports must replay exactly at 30/60/120 Hz.

The approved temporary frame requirement is 30 FPS, p95 at most 37 ms and fewer
than 1% of submitted intervals over 50 ms. The shared `hardwareFrameBudget` in
`physics/performance.js` supplies the long-capture, recovery and lighting gates.
This changes acceptance only; it does not cap rendering or relax physics/audio
limits. The later policy section in the active-gap specification supersedes the
historical 59 FPS values below. Older failed captures keep their original verdicts.

## Current active-gap acceptance

The [active-gap specification](active-gap-spec.md) and
[automated performance procedure](physics.md#automated-performance-acceptance)
supersede older mandatory phone operation, human listening and smooth-motion
confirmation for SKI-1240 throughout this historical record. Keep their numerical
thresholds. No owner product-use task or manual sign-off is a completion gate.
Physical-device claims remain unavailable from desktop emulation.

`just validate` runs CPU/build and offline regression checks locally.
The GitHub GPU job adds `active-gap.spec.mjs` and three two-minute hardware-rendered
acceptance cases (15-second warmup, repeating real generated PCM, diagnostics
off). The validation gate requires the GPU job and all three measured cases
to pass against the same verified build. The ordinary browser inventory excludes
the long GPU-only cases.
One worker, zero retries and serial startup/crash checks remain in both configs.
Linux software browser jobs also set `LP_NUM_THREADS=1`. Mesa's default uses
the visible core count, which can exceed the guest's two-CPU quota. One
llvmpipe rendering thread leaves CPU time for audio and physics. This changes
the CI driver thread pool; it does not change application rendering, scene
settings, test coverage or timing limits. See the
[Mesa setting](https://docs.mesa3d.org/envvars.html#envvar-LP_NUM_THREADS).

Each routine case uses the `standard` profile: 15 seconds of warmup followed by
120 seconds of measurement. The shared timing contract controls the collector,
deadline, report metadata and numeric gate. At least 119,000 ms of submitted
frame intervals is required. Early worker completion cannot pass. This reduces
the three measurement windows from 15 minutes to six minutes; other CI work is
unchanged. FPS, p95, slow-frame, debt, drift, snapshot-age, audio and evidence
requirements remain unchanged.

For a periodic endurance check or targeted investigation, run the same three
cases on an idle hardware-rendered host with the already-built artifact:

```sh
PATH="$PWD/.tools/bin:$PATH" ACTIVE_GAP_PROFILE=endurance .tools/bin/node validation/node_modules/@playwright/test/cli.js test --config validation/playwright.gpu.config.mjs validation/tests/active-gap-performance.spec.mjs
```

The `endurance` profile keeps the 15-second warmup, 300-second measurement and
299,000 ms minimum submitted intervals. Unknown profiles fail before capture.
The optional phone-report UI keeps this five-minute endurance profile. Endurance
runs use the same collector, workload, acceptance limits, one worker, zero retries
and failure exports. Short standard captures do not establish endurance acceptance.
No recurring job or automatic rerun is added.

The three measured views retain the seeds from the failed NUC1 captures in
`active-gap-workload.mjs`, so runners use the same per-view initial seed.
Tests check the application seed before capture and the worker seed afterward.
Each result attaches the full replayable report, source/build digest identity,
collector hash, renderer and browser version, including failing numeric results.
Each capture also saves `active-gap-performance.json` beside its process log
before cleanup or acceptance assertions. An interrupted capture records
`complete: false` and its error; it cannot pass numeric acceptance.
Fullscreen collection saves each raw browser/cap capture before deriving transition windows.
A missing preceding frame or empty window records an incomplete result and its
error, retains the samples and prior captures, and fails acceptance. Latency collection
saves each browser/cap case before startup and after completion. A failed case
keeps its error, any collected raw samples and all earlier cases, even if
validation or browser cleanup fails. Each cost,
fullscreen and latency command also retains a separate native process log before,
every ten seconds during, and after execution, including command failures.

GPU reports upload on success and failure. One pooled Intel/NVIDIA CI job
runs the hardware browser cases one at a time. It also runs
`just validate-active-gap` and `just validate-tilt` if the compiled site verified,
even if a browser case failed.
The active-gap timing collectors verify the served build and apply the bounded
transition recovery policy.
Software frame timing is reported without a blocking FPS, p95 or slow-frame
limit under the [2026-11-01 approval](active-gap-spec.md#software-fullscreen-timing-policy-2026-11-01).
The [2026-11-02 recovery policy](active-gap-spec.md#fullscreen-transition-recovery-policy-2026-11-02)
allows a one-second transition, then requires two complete seconds at the existing
steady-state hardware frame limits. Both renderers use the normal catch-up rule:
peak debt below 100 ms, final debt below `2 * 1000/120 ms`, first-to-last ten-sample
mean growth at most `1000/120 ms`, and snapshot age below 100 ms. Isolated debt
peaks can pass if the scene catches up. Fullscreen FPS
counts the existing submitted-frame hook; skipped animation callbacks do not count.
The collector closes its audio configuration, scrolls the scene into view and
waits for fresh submitted frames before marking the first transition.
Full transitions
remain reported, bounded to debt/age below 100 ms and frame intervals below
100 ms on hardware or 1,000 ms on software. The first frame crossing the end
boundary is included; missing recovery coverage fails. This changes transition
acceptance, not application speed or steady-state capture limits.
Both paths retain live-audio, error and discarded-time checks.
Linux WebKit launches use one llvmpipe thread, including the software backend
inside GPU collectors. This leaves CPU time for audio and physics under the
two-CPU runner quota. Chromium keeps its hardware launch options.
Linux WebKit classification includes native software-renderer thread evidence;
its masked `Apple GPU` string alone does not establish hardware rendering. Any failure
blocks the existing validated-site/Pages barrier.

Failed performance captures retain timestamped audio session transitions, the
final audio continuity state, and the first state associated with each
invalidation. Per-second render counters distinguish animation callbacks,
submitted frames, GPU backpressure and submission delay. These counters observe
the existing loop; only actual submitted frames enter FPS acceptance. A live cap
edit invalidates both the phone performance verdict and automated performance
capture, including when the original cap is restored. The recording and physics
continue for replay; saving an unchanged cap does not invalidate the run.
`performance-processes.jsonl` records native process/thread CPU and runnable-queue
counters, wait states, VM CPU/steal counters, load and cgroup limits/pressure before, every ten seconds during,
and after the same capture. Each sample is saved immediately, including its own
sampling duration. Unreadable kernel fields remain explicit errors in the
evidence. Use these artifacts with the existing server request log to diagnose
the failing operation; do not infer that audio gaps and slow frames share a cause
from timing summaries alone. The collector's added sources are included in its
provenance hashes. No resource limits, workload settings or acceptance thresholds
change when collecting this evidence.

GPU jobs preload `validation/runner-network.cjs` after checkout. It records the
actual Node/libc DNS lookup start, duration, returned address families and errors
for external hosts during dependency downloads and artifact transfers. Resolver
configuration, routes and native UDP counters accompany the first lookup and
failures; unreadable files are explicit errors. `RUNNER_NETWORK` JSON lines go
directly to job stderr so an artifact upload outage cannot lose this evidence.
The recorder adds no DNS probes, timers, retries or resolver changes. Local app
traffic is excluded. It cannot observe action acquisition before checkout or
non-Node clients, and it does not establish why a remote resolver dropped a
request. Correlate it with the failing transfer's existing error log before
changing runner networking. Missing browser downloads or artifact uploads still
fail the job and the validated-site/Pages barrier.

The `gpu-runner-network.yml` check makes an HTTPS GET for the checkout archive
on the qualified Intel/NVIDIA GPU runner pool. It has no remote actions,
checkout or package installation: the runner's
[initialization downloads remote actions before steps execute](https://github.com/actions/runner/blob/v2.338.1/src/Runner.Worker/JobExtension.cs).
This observes a transfer without depending on checkout. The inline Python
probe logs the actual libc lookup, returned families or error number, elapsed
time, resolver configuration, routes and UDP counters, plus native thread wait
states during the transfer. Logs go directly to the job output; no artifact
upload is required. If the server closes the connection before an HTTP response,
the check logs the failure and makes one new request within the same deadline.
Other errors, a failed second request, or exceeding the deadline fail the job.
The probe keeps the native resolver and proxy settings. The tooling tests run
the same payload with injected DNS and transfer failures. This is a separate Python/libc request on
the GPU runner pool, not a trace of the earlier .NET runner request or proof of
a network repair. Successful probes cannot replace GPU/browser acceptance.

The approved integrated lighting comparison retains hardware shading ≥59 FPS
and p95 ≤18.5 ms. Software uses its matched same-run baseline with no absolute
FPS floor. A shading slowdown over 10% in both orders fails on either renderer;
regressions accept matched software 5/8/25 FPS and reject repeatable 20% slowdowns.
This resolves the earlier software-floor question without changing the gate.

The shared `physics/performance.js` evaluator retains frame/debt/drift/age limits
and also rejects missing samples or truncated captures. The diagnostic UI keeps
its optional device declarations and human feedback; automation bypasses neither
by inventing metadata. Instrumented packet latency is separate from diagnostics-off
FPS. Production verification remains a later automated delivery step after merge.

## Website deployment

Website validation builds physics, the worklet and Leptos once. The build job
runs the offline harness and records the complete browser test inventory. Three
self-hosted K3s jobs download the same compiled bundle. The planner balances
estimated test duration across jobs and keeps each project's spec files intact.
It assigns the longest files first, using mean test durations from the complete
three-group reports in [run 49051777959](https://github.com/BlinkyStitt/musical-lights-rs/actions/runs/49051777959).
The optional `_group_overhead_ms` entry in `validation/browser-case-ms.json`
reserves time for work after a group's tests. Software-2 includes the 206 seconds
measured for its software tilt collector in that run. The planner balances the
combined estimate while keeping each project's spec files intact.
New project and file pairs use a 7,500 ms estimate per test.
Each job retains the serial startup and crash checks, one worker, and zero retries.
The final job compares all three reports with the inventory. Missing, duplicate,
incomplete, or failed tests stop publication.
Core, native physics tests/Clippy and the Criterion correctness smoke checks run
in the existing native job alongside the build and browser jobs. That job remains
required by the final validation barrier. The build job runs physics WASM checks,
the worklet and Leptos; native physics and benchmarks do not delay its artifact.
The local `physics` target still runs both phases. CI uses `physics-native` and
`physics-wasm` to schedule the same checks once each. Loudness-reference checks
retain their independent job.

The artifact contains `musical-leptos/dist`, both compiled WASM packages, the
test inventory, and file digests. Its provenance records the Git source tree,
workflow digest, runner platform, producer image, run/attempt and source commit.
Consumers verify the same source, workflow recipe and OS/architecture. The workflow
pins the build runner; its ambient image label remains a producer receipt rather
than an input taken from the browser container.
PRs always perform fresh validation. On manual dispatch, the plan
can reuse an unexpired artifact only from a successful same-repository PR run
of this workflow with all required validation jobs passed. It verifies the
source tree, build inputs, producer/commit relationship and every file digest.
Fork artifacts, failed or incomplete runs, changed inputs, corrupt files and
expired artifacts cannot replace validation. A miss performs the complete
pinned build and checks. Reuse does not modify the tested files or relabel their
embedded build identity: the deployment run records its own main commit and
links to the original producer. This reuses the complete successful PR validation,
including fullscreen recovery, latency and tilt acceptance on one GPU.
The manual run does not repeat GPU timing on reused bytes. To debug a runner
transfer failure, manually run GPU runner network evidence on `main`. It uses
the shared pool and runs without action downloads. The validation barrier
requires every fresh validator to succeed, or every reused validator to be
explicitly skipped with an identified trusted producer and verified build.
Missing, failed, canceled or duplicate producer validators reject reuse. This
preserves the performance thresholds, one worker, zero retries and all required
coverage; it does not establish more repeatable hardware frame times.

A push to main builds the affected website from the exact merged revision
and uploads its `dist` for Pages after checking the entry page. It runs no
browser, GPU, or native test suite. Manual deployments keep their validation
barrier. Pages verifies current main before publishing. Publishing stays
serialized and the latest-main check prevents stale queued publication.
Deployment notifications retain failure, cancellation and superseded-run rules.
Only Pages receives Pages/OIDC permissions; artifact lookup/download uses read
permissions. See the GitHub
[artifact deployment workflow](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

Pull requests run the full website validation, including all browser groups,
on each update. Only pushes to main trigger the website push workflow. Use
manual dispatch to validate a branch before opening a pull request.

Independent consumers remain separate: `other-apps.yml` validates terminal,
Dioxus and standalone WASM; `firmware.yml` validates Feather, STM32, ESP Embassy
and ESP-IDF. A change selector runs only affected consumers. Core, shared
validation/build tooling and pinned Cargo configuration changes reach all
consumers. Manual dispatch includes every target. Browser-only test changes do
not rebuild unrelated firmware or terminal applications.

The native job uses the workspace `target` for core, physics and benchmarks,
with all three lockfiles and Rust inputs in its cache key. The reference job
retains the workspace target and root lockfile. The site job caches only its
standalone physics, worklet and Leptos target directories.
Keys include platform, pinned toolchain, lockfiles and Rust/build inputs, so
JavaScript/test-only commits do not create new copies of identical Rust caches.
Restores prefer matching lockfiles, then the same platform and pinned toolchain.
Cargo rebuilds changed inputs and keeps locked dependency checks. Tool caches
remain separated by site, demos, ESP installers and the pinned actionlint checker. Locked Python
reference downloads and npm downloads are also cached. ESP jobs cache the
installed Xtensa toolchain by platform, exact version, target and installer
recipe. The pinned installer reuses that toolchain and regenerates its exports
in each job. When the toolchain recipe changes on `main`, the cache-only
`Warm Xtensa CI cache` workflow seeds the shared cache. Dispatch that workflow
on `main` to rebuild a cache that GitHub has evicted. Missing caches take the
normal pinned installation/build path. Test failures are never retried or ignored.
Closed same-repository PRs remove only their `refs/pull/<number>/merge` caches.
They do not remove default-branch caches.

The website build caches the Rust registry and each package target directory
separately. Each archive retains the pinned toolchain, lockfile and source keys.
This avoids one failed large transfer discarding every package's reusable build
outputs. Main warms the complete validation build outputs in an independent
workflow. Validation and release-only builds use separate cache profiles, so a
release-only entry cannot hide missing Clippy outputs behind an exact cache hit.
The warmer checks its exact event revision and does not gate Pages. Verify the
restore logs and archive sizes; a lookup hit alone does not prove that a cache
was restored.

Temporary build and Pages artifacts last one day. Fully validated bundles last
seven days, successful browser reports two days, and failed reports seven days.
Website browser groups use the official Playwright 1.65.1 Noble image, pinned
by manifest digest in the workflow, with the matching locked SDK. Its bundled
browsers and system libraries avoid per-run OS dependency installation. Keep the
SDK and image versions synchronized when updating them. The groups retain every
scheduled test and the final complete-coverage barrier. The GPU runners read
the matching browser binaries from a verified archive. The durable copy is a
content-addressed CI prerelease in this repository. It has no automatic expiry
and does not become the latest application release. Its tag includes the pinned
image digest and the complete archive digest. `validation/browser-archive.json`
locks the image, platform, complete SHA256 and size, and four part digests and
sizes. Packaging normalizes entry order, timestamps, ownership and gzip headers.

An exact-SHA256 Actions cache fronts the durable archive. The preparation job
seeds it before GPU assignment. GPU jobs verify the cached digest before
extraction. A verified hit skips downloads. After eviction, jobs fetch the four
durable release parts in parallel, verify each part and the complete archive,
and restore the cache. Public downloads receive no GitHub token. Network errors
or mismatched release bytes fail validation. Cache step success alone is not a
verified hit; use the digest log and actual restore time.

The main-only `gpu-browser-archive.yml` workflow packages the locked bytes,
uploads a draft release, verifies all six asset sizes and server digests, then
publishes a non-latest prerelease. It reads the manifest and all four parts back
through public URLs before seeding the default-branch cache. It never overwrites
an existing asset. Draft lookup uses authenticated release metadata and numeric
release IDs because a draft might not have a published tag. New browser pins can
use four temporary run artifacts until the main publisher creates their durable
archive. These artifacts are bootstrap
transport, not durable storage. The publisher checks its repository, main ref,
exact event revision and unchanged tracked source before writing.

To update Playwright, change the SDK lock and both workflow image pins together.
In the new pinned Linux x64 image, run
`python3 validation/browser_archive.py package --update-lock --image <immutable-image>`
from the repository root. Review and commit the resulting archive lock. Ordinary
packaging must reproduce it exactly; it cannot silently replace expected digests.
The stability workflow uses the image pinned by the validated site source.

On macOS, the native crash guard reads each new browser IPS report. Actual crashes
and unreadable reports fail validation. Apple marks nonfatal diagnostic snapshots
as simulated; the guard retains and logs these separately. A simulated report can
precede a process quit, so it does not replace Playwright's startup and page-crash
checks. See [Apple's report fields](https://developer.apple.com/documentation/xcode/examining-the-fields-in-a-crash-report).

The workspace Cargo configuration keeps test code and dependencies at optimization
level 2 even when a user-wide profile sets level 0. The test profiles retain debug
assertions and overflow checks.

For local checks, `just validate` runs workflow lint, pinned Python lint,
format and type checks, tooling regressions, the native/WASM feature matrix and
app builds, benchmark smoke cases and the offline harness. It needs no physical
GPU and no published branch. After the site is built,
`just validate-gpu` runs the renderer and pixel checks in Chromium on a verified
hardware WebGL2 renderer. It fails if the browser selects software rendering.
GitHub runs the complete software browser suite and one hardware GPU job for
each fresh website validation. The Musical Lights runner pool accepts only
qualified Intel or NVIDIA nodes.
Chromium startup also rejects renderers outside those two vendors in CI.
Local hardware validation still accepts the host GPU.
The hardware GPU job must pass before the website barrier can succeed or its
artifact can be reused. `python3 validation/validate.py browser`
remains available to run the full software browser suite locally.
`just check` runs `just validate`, the complete local software browser suite
(including demos), both orders of the software tilt comparison, the hardware
browser suite and both orders of the hardware tilt comparison. Run it on an idle
GPU host; all phases are serial and any missing tool or failed check fails the
recipe. Timing artifacts and provenance are written to `.ci/tilt-lighting/`.
It needs no published branch. A CPU-only host cannot complete this acceptance
recipe; `just validate` remains the CPU/build/harness entry point.

CI samples tilt lighting in the software-2 browser shard and the GPU browser
job. The validation barrier requires both samples from the same compiled site
and Chromium version. In each order, shipped tilt shading must meet the
hardware frame budget in `musical-leptos/src/physics/performance.js`.
A shading throughput loss over 10% relative to the fixed-light baseline on
the same runner fails when it occurs in both orders on either renderer.
The candidate shadows are measured for reference. The report remains
available when the performance gate fails. These checks use a host browser
at an 844 × 390 viewport. Physical-phone acceptance requires device tests.

The hardware limits use the existing smooth-motion target. Software rendering
has no absolute FPS floor: the same artifact measured about 25 FPS on `nuc3`
and 5 FPS on `nuc1`, including its fixed-light baseline. The
[post-merge comparison](https://github.com/BlinkyStitt/musical-lights-rs/actions/runs/41157035812)
measured shading changes of −1.6%/−8.8% on software and approximately 60 FPS on
hardware. A host-independent software floor incorrectly rejected that run.
The relative gate checks the extra cost of tilt within a run. Its baseline
uses the same build, so it cannot detect a slowdown shared by both modes.
Reassess the hardware limits if the workload or GPU capability changes.

`just check-ci` retains the delivered-CI verification and local demo checks.
It requires a clean worktree with an open same-repository pull request at the
exact commit. It waits for all isolated website browser groups and the complete
coverage barrier, then verifies the source tree, commit and artifact digests.
It runs the offline harness and demo browser project locally with pinned tools.
GitHub access is required; missing, failed or stale CI cannot pass the check.
`npm run test:site` and `npm run test:demos` retain their complete local subsets.
Run from the repository root with pinned tools and macOS host access. To check
workflow syntax, install the pinned checker with
`python3 validation/install_tools.py ci`, then run
`.tools/bin/actionlint .github/workflows/*.yml`.
The `ci` installer also provides uv `0.10.5`, matching the reference CI pin.
`just validate` and `just check-ci` run that installer automatically when either
local `.tools/bin/actionlint` or `.tools/bin/uv` is missing or not executable.
Installation errors stop the recipe; workflow lint still runs on every invocation.
Run provenance, coverage, change-selector, installer and publication regressions
with `python3 -m unittest discover -s validation/tooling -v`.
`python3 validation/validate.py python` installs the locked reference environment
and runs Ruff lint, Ruff format checks and ty on the shared Python source list.
`just validate`, `just check-ci` and the CI `reference` target use these same
checks. A failed check stops validation before the builds.

## Investigating intermittent browser failures

The manual `Browser stability investigation` workflow repeats a native case on
one worker with zero retries and the normal serial startup guard. Select an
immutable source ref that already has a successful website validation artifact.
The workflow resolves the ref once, requires the existing trusted producer and
checks its exact source inputs and file digests before it runs. It does not build
or publish a replacement site. The default cases target the native rotation
sample clock and the iPhone-profile WebKit startup failure.

For example, dispatch the workflow from an investigation branch with
`gh workflow run browser-stability.yml --ref <investigation-branch> -f source_ref=<validated-commit> -f scenario=rotation-clock -f repetitions=50`.
The `rotation-group` and `webkit-group` scenarios run the complete canonical
`chromium-5` and `webkit-2` diagnostic selections from the selected artifact, including their
normal browser reuse and test order. Use 1, 5 or 10 repetitions for groups. An
isolated case does not check resources left by preceding cases in the same group.
Each repetition must pass its original assertions. This diagnostic result does
not replace the normal complete, unique browser-coverage gate. Keep the failed
run, source commit, native trace and before/after repetition results when reporting
a repair. A successful rerun alone does not identify or fix the cause.

## CI test ownership and scheduling

Pure fullscreen lifecycle and compiled-WASM worklet checks run in the Node offline
harness before the browser jobs. They do not need a browser process. The worklet
suite retains steady-state convergence, acoustic fixtures, channel selection,
calibration and bounded-memory checks. Host CPU performance belongs in the
standalone Criterion benchmarks, not a wall-clock assertion on a shared CI runner.

Browser tests cover actual rendering, native input, audio output and lifecycle
integration. All viewport/theme combinations retain geometry and audio checks.
Synthetic-clock tests of scene matrices and lighting uniforms call
`PhysicsView.updateScene`, which prepares state without submitting GPU work.
Production `draw` still prepares and renders a frame. Pixel probes retain real
draws and readback. Do not flood the GPU with synchronous synthetic draws outside
the animation loop's two-frame queue: that work can stall the next test's renderer.
The complete 24-band hover sequence and common-control keyboard order run once;
other layouts check edge and center readouts. The existing keyboard tests still
visit every band. Route tests own route content checks. The short-landscape test
creates its own mobile context and runs once per engine, rather than twice in
WebKit. Acceptance tests cover each distinct audio transition and require its
specific rejection reason, plus a transition after warmup. They do not repeat
every transition at both stages of the same rejection path.

Before this cleanup, Linux run 37880898598 spent 16.7 and 8.1 minutes in its two
Chromium groups and 12.6 minutes in WebKit. These are Playwright report durations,
excluding browser installation and compilation. The Chromium file groups now
use those measured costs instead of test counts. New files enter the second
group by default. The final inventory barrier still requires complete, unique,
successful test results across all three runners. Installation and test execution
have separate CI steps so their costs can be compared independently.

## Controls and embedded musical motion (2026-10-03)

The [current evidence and previews](musical-motion-results/README.md) document
shared controls, independent microphone/digital playback, opt-in song recognition,
and tempo-driven motion with illuminated surfaces and contact pigments. Reusable
tempo, idle-wave, bar-motion, scroll, drag and pigment calculations live in
`musical-lights-core`; platform packages contain their Web, Rapier and rendering
adapters. Both Cortex-M0 and Cortex-M4 `no_std`/`libm` checks pass without
flashing hardware.

Pinned core, worklet, physics, Leptos, reference audits and offline harness checks
pass locally. Complete trace comparisons preserve raw loudness, filtered targets
and attack events. Browser functional tests and separate diagnostics-off exercise
timing are recorded in the linked report. Music previews and diagnostic recording
do not qualify as phone FPS acceptance. Live AudD, human listening, physical-phone
acceptance, CI and deployment are reported separately.

## Earlier validation records

The 2026-09-25 source-band update and 40 ms strokes are documented in the
[historical measurement and performance report](partial-loudness-results/README.md).
It retains the ISO/MoSQiTo checks and adds the pinned MGB1997/GM2002 oracle,
center/boundary/sweep selectivity before and after mapping, session/acceptance
regressions, and normalized exercise-PCM checks. That earlier reference target built independent C++ stages with `clang++`.
The current reference target checks the shared ISO calculation and its official oracle.
Physical-phone acceptance and the existing production deployment gate remain.

The subsequent calmer-motion and closed-ceiling revision passes 48 core tests
in each of four feature configurations, all 26 physics tests, the Clippy matrix,
worklet/Leptos builds, pinned reference comparisons, and all 159 Chromium/WebKit
checks with one worker and zero retries. New regressions cover symmetric shared
filtering, modulated sustains without repeat flashes, articulated attacks,
masked weak targets, small release hops, and full-height stack compression at
four enclosure heights and four starting conditions. Raw ISO and partial values
remain bit-identical to `76af307` across five production-WASM fixtures. See the
[historical report](partial-loudness-results/README.md) for separate diagnostics-off
FPS/debt measurements and instrumented latency boundaries.

The functional browser suite now uses one worker. Real-time AudioContexts and
offline WASM stress tests must not compete for the same CPU budget: callback
gaps correctly stop capture, as confirmed during the follow-up to the initial
parallel Linux failure. This preserves every assertion, the serial startup guard, and zero
retries. Dedicated diagnostics-off FPS/debt runs and the warmed worklet CPU
budget remain separate performance checks with unchanged thresholds.

The current measurement contract and its limits are in [Audio, loudness, and light](loudness.md). The former empirical Bark processor and its 20 ms window are removed. Its previous test counts and timing measurements do not validate this implementation.

## Reproduce

Use the pinned tools in the README, including Nextest for native Rust tests. The ISO validator requires Python 3.13 or newer and uv (tested with 0.10.5). On macOS, load the ESP toolchain environment and provide SDL2's library path for the terminal examples. Browser validation installs and runs both Chromium and WebKit.

```sh
python3 validation/validate.py all
```

Individual targets are `core`, `worklet`, `physics`, `terminal`, `leptos`, `dioxus`, `wasm`, `feather`, `stm32`, `esp-embassy`, `esp-idf`, `python`, `reference`, and `browser`. Build the three web applications before running browser tests. `reference` installs its locked Python environment, checks the validation tools, builds `loudness_trace`, and runs the ISO and MoSQITo comparisons.

The current [rigid-body prototype and phone acceptance](physics.md) replace the
older custom-ball solver results below. Its local browser checks do not certify
the required physical iPhone 16e runs.

For Codex on macOS, run `python3 validation/validate.py browser` with approved host access (`sandbox_permissions: "require_escalated"`). The filesystem sandbox can block browser service registration even when network access is enabled. Keep normal commands in `workspace-write` and permit approval requests with `approval_policy = "on-request"`; disabling the sandbox for the whole session is unnecessary. Project configuration cannot override a managed session policy. See [Codex approvals and security](https://learn.chatgpt.com/docs/agent-approvals-security). A sandbox launch error alone does not establish that browser tests are unavailable: request host access and report its actual result.

Run these commands from the repository root with `.tools/bin` on `PATH`:

```sh
python3 validation/install_tools.py nextest
export PATH="$PWD/.tools/bin:$PATH"
python3 validation/validate.py leptos
python3 validation/validate.py browser
```

For a focused browser check, use host access with this command. Add test files,
`--grep`, or `--project` after the configuration path:

```sh
.tools/bin/node validation/node_modules/@playwright/test/cli.js test --config validation/playwright.config.mjs
```

Browser diagnostics are retained under `validation/test-results/browser-processes/`.
The server records timestamped HTTP request, response-finish and connection-close
events in `server-requests.jsonl`, without headers or bodies. On Linux, navigation
or page creation lasting five seconds triggers `stalled-steps.jsonl`: the current
runner's native descendants and thread wait locations, syscalls and kernel stacks.
Unavailable wait, syscall and stack reads retain their error codes. These samples run
before the test deadline and browser teardown, without restarting a browser or
changing the serial startup guard. Correlate their UTC timestamps with the HTTP
log and `process-exits.log`; an empty action trace's network file alone does not
prove that no request reached the server when DOM snapshots are disabled.

The main app and deployment fixture use the ordinary document policy served by
GitHub Pages: no COOP or COEP headers. Only the standalone shared-memory demo on
port 8103 requires isolation. This avoids adding a WebKit process-switch boundary
to every main-app navigation; route checks verify the policy and the standalone
demo still requires `crossOriginIsolated`.

Rotation continuity checks use the analyzed-frame timestamp in ordinary worklet
packets. The produced-WASM harness verifies that this is exactly the sample index
of the last diagnostic row across callback sizes and a nonzero sample origin, and
that missing input cannot advance it. Enabling 472-value diagnostic rows every
2 ms solely to observe that timestamp adds unnecessary work to native playback.
The rotation cases count the PCM blocks from the generated microphone fixture.
The cases require fresh analysis after every click, non-silent PCM, zero missing
or overlapping samples, advancing video frames, and retained resources. The audio
recovery cases exercise discontinuities in the native capture clock.

The repository's `.codex/config.toml` selects `workspace-write`, `on-request`,
and network access. `.codex/rules/browser-tests.rules` allows the two browser
command prefixes above outside the sandbox. Rules match command tokens; run
from the repository root so the relative paths select this repository's tools.
The Python prefix also matches extra validation targets after `browser`.

Codex loads trusted project configuration and rules at startup. Restart Codex
after changing them. Existing session or CLI overrides and managed restrictions
can still take precedence. See [configuration precedence](https://learn.chatgpt.com/docs/config-file/config-basic)
and [project rules](https://learn.chatgpt.com/docs/agent-configuration/rules).
Check the command matches without launching a browser:

```sh
codex execpolicy check --rules .codex/rules/browser-tests.rules -- python3 validation/validate.py browser
codex execpolicy check --rules .codex/rules/browser-tests.rules -- .tools/bin/node validation/node_modules/@playwright/test/cli.js test --config validation/playwright.config.mjs --project webkit-spectrum
```

The rule file includes matching and nonmatching examples. Codex checks these
examples when it loads the file. Unrelated Python, Node, and shell commands do
not receive host access from these rules.

The browser and preview suites check startup serially before test workers start.
Each selected project must launch its configured browser, open a blank page,
and close the browser. A failure stops the run with a nonzero exit status and
the original browser error. This limits a startup failure to one failed launch
per invocation. The browser still needs the OS permissions described above.
`npm test` first runs harness regressions with a small executable that exits
unsuccessfully; these tests verify failure handling without crashing a browser.

## Software checks

All ten package validation targets passed on 2026-09-11, including formatting, Clippy, host tests and release links. The final suite passed 38 core tests in each of four feature configurations, eight terminal tests, one Leptos host test, two profile-tool tests, and 38 browser/worklet checks with the standard three-worker configuration. Additional core feature combinations passed Clippy. The release builds include both ESP-IDF binaries.

The full run initially stopped because `ty` selected the system Python environment. The runner now selects the locked reference environment explicitly and checks its own source too. The remaining `reference browser` targets then passed. Both review regressions failed against the reviewed implementation before the fixes.

The subsequent iPhone fullscreen repair passed the Leptos validation target and all 41 browser/worklet checks with three workers on 2026-09-11. The browser suite now includes WebKit with an iPhone 13 device profile. The new regression reproduced the disabled button against the prior release build. It checks touch entry and exit, portrait and landscape viewport sizes, uninterrupted live audio, scroll restoration, route cleanup, and a rejected native fullscreen request. Chromium checks still require actual native fullscreen entry and browser-driven exit. Python lint, format and type checks for the changed runner also passed.

Fullscreen expands the same graph into a lights-only page view on every browser. Where supported, the native API also hides browser chrome. Tap the visible Exit button at the top of the view, or press Escape; downward swipe or drag remains available where the browser delivers that gesture. The entry hint disappears after three seconds. On iPhone Safari, the page cannot remove browser chrome through the unsupported element Fullscreen API; see [WebKit issue 206854](https://bugs.webkit.org/show_bug.cgi?id=206854). The published fullscreen repair passed the iPhone WebKit check with 24 live bands, entry and exit, uninterrupted audio, and capture cleanup. The synthetic microphone source uses the `MediaDevices` prototype because an instance override did not survive the live page's load in WebKit. These WebKit tests run on the Mac. They do not verify a physical iPhone, Safari's address bar, or device safe-area insets.

The later mobile-controls and shorter-glow update passed the `core`, `worklet`, `leptos`, `terminal`, and `esp-idf` validation targets on 2026-09-11. Core ran 39 tests in each of four feature configurations. All 43 browser/worklet checks passed. A tapped band now has one readout above the graph with a matching color square and a fresh three-second timeout. Tests cover replacement and expiry, repeated taps, route cleanup, normal and fullscreen placement, keyboard access to Exit, downward drag, and rejected short, sideways, canceled and multi-touch gestures. The new glow test checks the damped decay curve and callback partitioning; the existing flash-limit and live-floor checks still pass. Timer tests use native browser timers: Playwright Clock's synthetic IDs exceed the Web IDL signed 32-bit timer handle and cannot test cancellation through the WASM binding.

The reported swipe failure exposed a gap in those 43 checks: the mobile helper dispatched untrusted pointer events directly to the graph. It bypassed browser touch processing, hit testing on bars, pointer capture, and cancellation. A browser-generated touch stream reproduced the premature frequency readout. The repaired handler owns both taps and swipes, captures the active pointer, and exits at 80 CSS pixels of predominantly downward movement without waiting for release. A completed touch with no movement beyond 10 pixels selects a band; dragging, scrolling, or cancellation cannot become a tap. The graph declares its touch behavior directly, retaining pinch zoom; see the [Pointer Events rules for capture and touch actions](https://www.w3.org/TR/pointerevents3/).

`touch-screen.spec.mjs` uses Chromium's browser input protocol to produce trusted touch events on a live bar, and checks exit before release, capture, uninterrupted audio, tap/drag separation, normal page scrolling, cancellation, and multi-touch. WebKit's Playwright transport supports touch taps but not touch drags; its tests now use real mouse drags for capture instead of fabricated touch events. WebKit still checks actual touch taps and three-second expiry. The Leptos validation target and all 47 browser/worklet checks passed on 2026-09-11. These checks do not replace testing on a physical iPhone.

Linux CI exposed a separate input-harness issue after the successful swipe: Chromium received the immediately injected Stop tap but suppressed its click. Waiting for the button result did not fix it. An isolated Linux image with the pinned Node and Playwright versions reproduced this on a plain HTML button and drag area without application code. A 200 ms gap between the swipe release and the next tap delivered the click; slower swipe movement alone did not. The regression allows 250 ms to lift and move the finger before tapping Stop once, then still requires the Start button and an ended microphone track. It does not retry the tap or bypass touch input. The corrected tests passed five consecutive Linux runs (20 touch checks), all 42 Linux Chromium checks, and all 47 Mac browser/worklet checks.

## Continuous browser spectrum

The 2026-09-12 change renders 240 accessible meters in 24 fixed color groups.
The core suite passed 48 tests in each of four feature configurations, plus all
feature-matrix Clippy checks. The worklet and Leptos validation targets passed,
including 27 Leptos host tests and release builds. Terminal tests (8), Clippy,
and release binaries/examples passed with the installed SDL2 library path.
Dioxus, standalone WASM, Feather M0, STM32, ESP Embassy, and ESP-IDF validation
and release builds passed. ESP validation used its installed compiler path,
Python 3.14, and libclang; ESP-IDF required host access for its component
manager process query. No firmware was flashed. All 72 browser/worklet checks
passed with the pinned tools and standard three-worker configuration. The suite
covers accessibility roles and labels, contrast, touch and keyboard readouts,
independent motion, grouped attack edges, malformed transport, 24-region sphere
physics, stronger gravity, and audio/route/fullscreen cleanup.

The [release comparison and screenshots](spectrum-results/README.md) record
actual desktop Chromium and Mac iPhone-profile WebKit frame delivery, transport,
decode/effects cost, memory, and delayed-UI recovery against PR #4. A separate
100-second release-WASM comparison confirms bit-identical aggregate output.
These results do not establish physical-device timing or production deployment.

### Browser startup crash investigation

The 2026-09-12 review rerun produced macOS crash notices before the application
loaded. Chromium's saved launch log reports `bootstrap_check_in` with
`Permission denied (1100)`, followed by `SIGTRAP`. WebKit aborted during macOS
application registration. These match the command sandbox restriction above.
The test runner then launched new browsers for subsequent tests despite the
same startup failure. With a controlled failing executable, the original
configuration made six launch attempts for six tests. The startup check now
stops after the first attempt, retains the error, and starts no test workers.
Separate regressions check selection of Chromium and WebKit with `--project`.

After the change, all three harness regressions, all 72 browser/worklet checks,
and the share-image preview check passed with the pinned tools. The browser
and preview runs used approved host access on the Mac. No new Chromium or
WebKit crash reports appeared during verification. These checks cover the
existing release builds; this change modifies the validation harness only.

### Spectrum keyboard access and Codex project rules

The 2026-09-12 keyboard fix passed pinned Leptos validation, including 27 host
tests, Clippy, formatting, and the release build. All 84 browser/worklet checks
and three startup harness regressions passed with host access on macOS. The
new Tab-stop regression first failed in Chromium and WebKit against the prior
release: it found 240 Tab stops instead of one.

Both engines now check all 240 samples in both arrow directions, direct Tab
exits, remembered focus, Home/End, endpoints, modified keys, visible focus,
mouse/touch readouts, fullscreen exit, and route cleanup. Screenshot checks
cover light and dark modes at 375 and 1440 CSS pixels. No new browser crash
reports appeared during validation.

Codex CLI 0.154.0 passed all 17 rule examples with `execpolicy check`. A fresh
local app-server session loaded the trusted project layer and confirmed
`on-request`, `workspaceWrite`, and network access without session overrides
or a model turn. These are local results; CI and deployment have separate
status.

## 24 rounded browser bars

The 2026-09-13 change returns the browser to the shared 24-band display and
doubles the decorative spheres from 12 to 24. The curved collision surfaces
use the same quarter-width corner radius as CSS. Collision substeps include
bar rise, so a fast attack cannot pass through a sphere. A full white overlay
uses the existing attack envelope and covers the colored baseline too.

Pinned `core`, `worklet`, `leptos`, and `wasm` validation passed locally. Core
ran 41 tests in each of four feature configurations and passed its Clippy
feature matrix. Leptos passed 29 host tests, host and WASM Clippy, formatting,
and its release build. New physics regressions reproduced vertical-only
corner rebounds and bars crossing spheres before the fixes.

All 92 browser/worklet tests passed with host access and the standard three
workers. Chromium and WebKit both check 24-bar geometry, full-height glow,
keyboard access, readout labels, fullscreen exit, and route cleanup. The suite
also checks 24 sphere bodies, separation against rendered rounded corners,
mouse and sensor input, touch gestures, and the three-second readout timeout.
No new macOS browser crash reports appeared during these checks.

A 100-second deterministic release-WASM comparison against PR #6 checked
37,500 snapshots and total sones. All 146 shared motion values remained
bit-identical. The browser now transfers only those 146 f64 values (1,168 bytes).
The 240 internal loudness samples remain part of the acoustic model.

The [release measurements](rounded-bars-results/current.json) used five seconds
of warmup and 30 seconds of real AudioWorklet input per browser. Desktop Chromium
delivered 60.00 animation frames/s; Mac WebKit with an iPhone 13 profile delivered
60.49. The 95th-percentile callback cost through queued microtasks was 4.24 ms
and 6.72 ms respectively. Both recovered after a deliberate 300 ms UI stall
with only one old packet. These are Mac measurements, not physical iPhone
measurements. The [desktop](rounded-bars-results/desktop.png) and
[mobile](rounded-bars-results/mobile.png) screenshots show the release app;
their FPS labels include the deliberate stall after the measurement window.
The share-image renderer also passed.

Linux CI exposed a test-fixture failure in the added WebKit audio checks:
garbage collection can discard an override on the native `MediaDevices`
instance. An explicit browser collection reproduced both startup failures
locally. Those fixtures now override `MediaDevices.prototype`, as the existing
iPhone checks do, and collect garbage before capture to preserve the regression.

These results describe local validation. CI and deployment have separate status.

## White inner-border correction

The follow-up on 2026-09-13 replaces the solid white fill from the preceding
release with a 1-pixel inner border. White follows the rounded top, both sides,
and bottom edge; the center keeps its rainbow color even at peak opacity.
The attack envelope, bar geometry, and sphere physics stay unchanged.

The new browser regression failed against the previous release because its
center was opaque white. After the CSS fix, all eight focused Chromium/WebKit
checks passed across light/dark themes and normal/Reduced Motion, both in the
page and fullscreen. They check transparent centers, fixed fill colors, all
four border widths and colors, matching corner radii, and unchanged dimensions.
The [desktop](inner-border-results/desktop.png) and
[mobile-size fullscreen](inner-border-results/mobile-fullscreen.png) screenshots
show the corrected release build at a test-injected attack peak. Both browsers
ran on macOS; the screenshots above this section show the earlier solid fill.

Pinned `core` validation passed 41 tests in each of four feature configurations
and its Clippy matrix. Its luminance regression now samples the side border,
moving top edge, colored center, and bottom baseline. Pinned `leptos` validation
passed all 29 host tests, formatting, host/WASM Clippy, and the release build.
The full host browser suite passed all 92 tests. No new browser crash reports
appeared. These are local results; CI and deployment have separate status.

The first Linux CI run then passed 91 browser tests and failed one peak-opacity
assertion: the wall clock had advanced past the hold before WebKit read the
synthetic frame. Deployment remained blocked. A deliberate 500 ms read delay
reproduced that failure locally. The fixture now advances its synthetic audio
clock explicitly through peak, fade, and rest, while retaining that delay.
All 92 browser tests passed locally after the repair; production timing is unchanged.

## Compact chart and compressible balls

The 2026-09-13 follow-up replaces headroom based on chart width with 5% of
chart height. LOUD, the top grid line, and the maximum bar height share that
inset in normal and fullscreen views. The normal chart no longer adds a second
area for large balls. The 24 bars, 24 balls, and 1-pixel white inner border remain.

Contact pressure changes a ball's width and height. It draws and collides as a
rounded capsule, then recovers its round shape as space opens. Contact response
also moves neighboring bodies. A compressed ball can pass through a real gap;
bar impacts still control color changes. WebKit rounded percentage centering
transforms, so the renderer now positions each body's exact bounds directly.
A visible minimum compression size could exceed a bar gap. The size floor now
serves only numerical stability. Pressure causes a smaller shape change as a
ball gets thinner.

Pinned `leptos` validation passed formatting, host/WASM Clippy, all 33 native
tests, and the release build. The native checks cover full-height bar pressure,
shape recovery, all 24 bars with narrow gaps, and 10,000 steps of bounded motion.

All 119 browser/worklet checks passed locally with three workers. The WebKit
project now includes the full ball suite. Checks cover 5% headroom, contact
geometry, compression and recovery at 375/1440 pixels in both motion settings,
mouse and sensor input, color persistence, keyboard access, labels, the inner
border, fullscreen exit, and audio/route cleanup. Mouse checks compare the same
crowd with and without input. Sensor fixtures dispatch their public event fields
in both engines; they do not depend on native constructors that WebKit forbids.

The [release measurement](compact-balls-results/release.json) ran five seconds
of warmup and 30 seconds of real AudioWorklet input per browser. Chromium and
the WebKit iPhone profile both held 60 FPS. Animation callback p95 was 2.03 ms
and 3.10 ms respectively; including queued microtasks gave 2.03 ms and 3.12 ms.
Both acknowledged every measured snapshot and recovered from a 300 ms page
stall with one old packet followed by current state. The 1,168-byte transport
and worklet memory size remained unchanged. No new browser crash reports
appeared during the local runs. The release screenshots follow the forced
stall, so their FPS labels include that interruption. These are local results;
CI and deployment have separate status.

Saved pressure and recovery images show the [desktop chart under pressure](compact-balls-results/desktop-compressed.png),
[desktop recovery](compact-balls-results/desktop-recovered.png),
[mobile WebKit pressure](compact-balls-results/mobile-webkit-compressed.png), and
[mobile WebKit recovery](compact-balls-results/mobile-webkit-recovered.png).
These are Mac browser checks, including an iPhone profile, rather than measurements
on a physical phone.

### Compressed-body stepping

Linux CI passed the builds and 116 of 119 browser checks, then blocked Pages
because three narrow-screen audio checks timed out. The microphone was still
running. A Mac reproduction with fourfold CPU throttling recorded animation
callbacks lasting several seconds. A compressed extent had made the solver
select thousands of integration steps for the next frame.

Integration now uses resting body sizes. Collision checks follow each pair's
relative path through the capsule shape, including straight sides and rounded
corners, so thin bodies cannot cross between steps. The 375-pixel layout checks
retain their audio assertions and run with CPU throttling plus a collection
pause before capture. All six repeated throttled cases passed after the fix.
The longest measured callback in that diagnostic fell from 17.67 seconds to
0.52 seconds under fourfold throttling and three concurrent workers.

Pinned Leptos validation passed all 35 native tests, formatting, host/WASM
Clippy, and the release build. The full local browser/worklet suite passed all
119 checks. The measurement tool now records startup callback costs before
its steady-state window. The [new release measurement](ball-stepping-results/release.json)
recorded 60.00 FPS in Chromium and 59.89 FPS in the WebKit iPhone profile on Mac.
Those timings cover the normal page view. That version of the tool took
fullscreen screenshots but did not time fullscreen animation.
Startup callback maxima were 29.07 ms and 18.94 ms; steady callback p95 was
1.84 ms and 1.98 ms. Both recovered from the 300 ms page stall with one old
packet followed by current state. CI and deployment remain separate from these
local results.

### Fullscreen physics performance

An iPhone 16e report prompted measurements of actual fullscreen animation on
2026-09-13. The earlier tool measured the normal page and only photographed
fullscreen. The extended tool times normal, portrait fullscreen, and landscape
fullscreen views. It also measures repeated beats and fourfold CPU throttling.

The baseline CPU profile put most animation time in collision distances.
The release WASM used software floating-point helpers for general-purpose
`hypot` calls. Collision coordinates are bounded, so squared-distance rejection
and square roots replace those calls. Bar checks first reject separated bounds.
Velocity limiting normalizes before squaring to retain finite results for very
large sensor inputs. The same contact solver still compresses, pushes, and
recovers all 24 balls within the existing 5% headroom.

The renderer caches each ball's style handle and last color. It encodes and
writes a color only after it changes. A browser regression counted 1,440
unnecessary color writes over 60 idle frames before this change, and zero
afterward. Existing impact tests still require color changes on bar impacts.
In the steady profiles, total CSS writes fell from about 139 to 116 per frame.

The Rust and WASM release optimizers now use level 3 instead of size level `z`.
See [Cargo's optimization settings](https://doc.rust-lang.org/cargo/reference/profiles.html#opt-level).
The main WASM grows from 497,051 to 823,628 bytes, or from 196,299 to 257,354
bytes with gzip. This trades about 61 KB of compressed download for less work
during animation. The separate audio worklet is unchanged.

The [measurement files and reproduction steps](ios-performance-results/README.md)
record the baseline, intermediate, and final builds. Each profile warms for five
seconds and measures thirty seconds of actual AudioWorklet transfer and ACK
traffic. The beat input supplies two pulses per second. A separate 300 ms page
stall checks that the next ACK releases current state without a backlog.

The final release produced these fullscreen results. Frame work is the 95th
percentile of the combined application animation callbacks for each frame:

| Profile and input | Baseline FPS | Final FPS | Baseline frame work | Final frame work |
| --- | ---: | ---: | ---: | ---: |
| WebKit portrait, steady | 60.1 | 60.2 | 5.08 ms | 0.72 ms |
| WebKit portrait, beats | 47.5 | 60.1 | 50.86 ms | 3.78 ms |
| Chromium fourfold throttle, steady | 27.3 | 60.0 | 86.41 ms | 4.74 ms |
| Chromium fourfold throttle, beats | 18.8 | 57.1 | 194.12 ms | 22.73 ms |

Desktop, normal phone, and landscape WebKit profiles also held about 60 FPS.
The throttled beat case still misses some frames. All profiles retained 24
meters, matched each worklet message with an ACK, recovered from the page stall,
and reported no page errors. See [final results](ios-performance-results/final.json),
[steady baseline](ios-performance-results/baseline.json), and
[beat baseline](ios-performance-results/baseline-beats.json).

These tests run on an Apple M4 Max Mac. WebKit uses the iPhone browser profile;
Chromium's CPU throttle supplies a slower comparison. Neither measures a
physical iPhone 16e. FPS counts delivered animation callbacks, and callback
timings exclude GPU presentation. Physical phone performance remains a device
check.

A game-engine migration is unnecessary for these measured gains. The costly
code was collision math. [PixiJS](https://pixijs.com/8.x/guides/concepts/performance-tips)
focuses on rendering, and [Rapier rigid bodies](https://rapier.rs/docs/user_guides/rust/rigid_bodies/)
do not deform. Either migration would still need work to retain the current
compression behavior. No new dependency or reduced ball count is used here.

Pinned Leptos validation passed 36 native tests, formatting, host and WASM
Clippy, and the release build. All 127 local browser/worklet checks passed in
Chromium and WebKit. They cover the thin white border, rounded contacts,
compression and recovery, keyboard focus, mouse and touch input, fullscreen
exit, and route cleanup. No new browser crash reports appeared. CI and Pages
deployment have separate status from these local results.

## Measurement evidence

The unchanged ISO supplementary archive has SHA-256 `d17b2c6d66a28550ed145c3e1ae5af6ee5917b90e584358285686b1fc61edca7`. All twenty time-varying reference cases (6–25) passed the reference comparison. Every compared point was inside the inner tolerance. The largest total-loudness error was 0.017017 sone, in case 6. The comparisons against the separate MoSQITo Python implementation for cases 6, 10, 13 and 15 passed, including all 240 specific-loudness bins. Their largest total error was 0.023393 sone in case 15.

The checked-in [ISO report](loudness-results/iso.json), [MoSQITo report](loudness-results/mosqito.json), and plots for [cases 6](loudness-results/iso-6.svg), [10](loudness-results/iso-10.svg), [13](loudness-results/iso-13.svg) and [15](loudness-results/iso-15.svg) record this run.

Comparisons use the published time grid. No fitted level, time shift, or per-case gain is applied. Technical-sound worksheets omit a final incomplete 2 ms interval in some cases; the validator records that unmatched frame and retains it in the full stream/oracle checks. ISO signals remain outside version control. The validator verifies the original archive hash before use.

The shared model tests cover arbitrary callback partitions, a 10 ms tone burst, zero input, end-of-stream interpolation, exact sample timestamps, calibrated pressure units, non-finite input, missing samples, clipping reports, domain errors, and sustained 20/40/50/60/80 Hz tones. The review regression also checks a 30-second 50 Hz signal. The model emits identical sones and specific spectra for identical PCM divided into 1, 128, 800, whole-signal and irregular blocks.

Native tests check both signed 16-bit clipping rails and the production channel-selection path with opposite-phase stereo, preservation of all input samples, 44.1/48/96 kHz resampling amplitude and phase, callback partition roundoff, and rejection of a 30 kHz alias. Callback tests add timestamp jitter and millisecond rounding at 44.1/48 kHz, retain all three seconds of calibration samples, and verify the resulting pressure scale. A reported CPAL overrun keeps the stream failed even when data callbacks resume. These simulated callbacks do not validate physical ALSA devices. Color tests compare the reference HSLuv primaries, black and white, the sRGB transfer function, monotonic LED response, one application of correction, white balance, and the 128 drive cap. Profile-tool tests check inverse measurements and invalid data.

The motion tests cover 30/60/120/144/240 Hz sampling, short taps, stalls, live floors, fall braking, new peaks, white-edge decay, and combined bar/edge luminance reversals. Worklet tests verify the actual release WASM ABI, no module imports, bounded state transport, constant WASM memory after creation, channel selection, input failure, calibration across callbacks and host processing cost. Browser checks exercise real AudioContexts, live audio, calibration, capture settings, errors, stop/route cleanup, layout, color contrast, screen controls and share behavior.

The actual WASM producer receives a continuous 1 kHz tone at PCM amplitude 0.02 for 100 seconds. From 10 through 100 seconds, its strongest white edge remains at zero while gain raises the bar and measured loudness remains 4.957 sones. Doubling the input amplitude triggers a new edge. Core tests also check adaptive gain with Reduced Motion and preserve the acoustic input through snapshot serialization.

## Processing cost

An Apple M4 Max host processed warmed two-tone PCM through the loudness model, visual gain and producer motion state. Input construction and I/O were outside timing. Each measurement processed 40 seconds of audio:

| Input block | Wall time | Fraction of one host CPU core |
| --- | ---: | ---: |
| 128 samples | 0.2631 s | 0.658% |
| 768 samples | 0.2601 s | 0.650% |
| 800 samples | 0.2598 s | 0.650% |

`LoudnessMeter` occupies 4,824 bytes and requires no allocator. The warmed WASM producer processed four seconds of audio in 33.82 ms (0.846% of real time). Its separate WASM memory occupied 1,179,648 bytes and did not grow during the steady-state test. That earlier browser snapshot contained 146 `f64` values (1,168 bytes), including the acoustic input used by peak detection. JavaScript allocates the bounded display messages; the DSP callback does not allocate Rust buffers.

These are host measurements. They do not show ESP32 execution time or hardware accuracy. No board was flashed. Microphone calibration, I2S format, DMA stress, processing headroom, LED channel order, response curves, current draw and observed flicker remain bench checks. The LED thread explicitly reserves 16,000 stack bytes because its 4,800-byte linear palette exceeds the SDK default 3,072-byte thread stack. Actual stack high-water marks still require a board. The firmware exposes capture failures and includes a separate `light-check` program and profile generator for that work.

## Proportional targets and 80 ms strokes

See the [controlled-tone and motion report](gain-stroke-results/README.md) for
before/after evidence, the 124 passing browser checks, reference comparisons,
Mac layout timing, and the outstanding reversal-timing decision and physical
iPhone measurements. The 80 ms rest-to-rest controller reaches within 1% in
75 ms; its prescribed acceleration cannot also guarantee every reversal within
100 ms from receipt. This boundary is reported explicitly rather than counted
as a passing universal latency guarantee.

## Continuous motion and browser preflight

The macOS preflight rejects `CODEX_SANDBOX=seatbelt` before browser selection or
launch. It covers global setup (full, focused and preview suites) and standalone
measurement scripts. Fake-launcher harness tests exercise this without native
browsers. Keep host access, the serial startup guard, one worker, zero retries,
and the pinned Playwright version.

Browser validation retains failure traces/screenshots, worker scheduling gaps,
execution costs, collision substeps, resize events, browser process logs, and a
before/after macOS crash-report inventory (including a three-second delayed
check). CI uploads `validation/test-results/` even after failure. The fullscreen
regression retains both 100 ms limits. At that revision Pages required every
validation job; the current website-only dependency gate is described above. ESP installation receives the read-only contents token with its pinned compiler.

### Deployment asset consistency

The Trunk post-build hook publishes all runtime files under one
`assets/<content-hash>/` directory, including main JS/WASM, wasm-bindgen snippets,
Three.js imports, the physics worker and WASM, and the audio processor and WASM.
The entry HTML and bootstrap participate in the hash too. Absolute entry URLs
are rewritten; relative module imports remain within that version. Home, About,
Phone, and the 404 entry all name the same runtime. Share images retain their
public URL. `build.json` records the version for startup and offline tooling.

Before importing the app, startup fetches `build.json` with a cache-busting query,
`no-store`, and a three-second timeout. A stale entry navigates once to the same
route with the new version in its query, preserving existing query/hash state;
a successful current entry removes the temporary parameter. Network failures
still allow a coherent cached runtime to start. No polling or automatic refresh
interrupts an active microphone session. Already-open pages keep their existing
version. Before a new microphone or generated-tone session, a fresh build check
can offer **Reload updated app** before opening capture or loading retired assets.
The link bypasses SPA routing and loads the current document, preserving the
route, query, and fragment. A deployment between this check and the WASM/worklet
loads triggers the same recovery; failed startup closes its audio context and
stops acquired tracks. An unavailable version check still permits cached modules
to load. Reloading does not automatically restart capture: the user starts the
new session explicitly. Pre-fix cached HTML cannot run this
new bootstrap until it refreshes. This avoids mixed runtime versions without
introducing a service worker or clearing the user's calibration data.

`validation/tooling/test_publish_routes.py` checks dependency hashing and route
publication. The browser route tests exercise stale-entry recovery, unavailable
version checks, and the actual main-thread, worker, and audio asset requests.
Phone-shake tests measure visible ball travel from rest on all axes and in
landscape; these synthetic events do not substitute for physical-phone checks.

Local validation for this change: pinned Leptos formatting, Clippy, and release
build; 222 browser tests with one worker and zero retries; 15 Node harness
tests; six Python tooling tests; Ruff and Python type checks. Host-access
Chromium/WebKit validation produced no new macOS crash reports, including the
delayed inventory. The original low-force vertical-shake regression failed with
zero of eight settled balls reaching 8 cm of upward travel; the updated build
passes the travel threshold in both browsers. Rotation-lock coverage fixes the
screen angle, denies orientation access, and supplies only gravity-inclusive
accelerometer events. Physical iPhone Safari behavior remains unverified.

The cross-deployment browser fixture serves real HTTP for both the page and
AudioWorklet: it changes the current namespace and returns 404 for retired files.
It covers first microphone and generated-tone starts after deployment, retirement
during WASM/worklet loads, and an existing session surviving deployment until the
next Start. Tilt-only regressions exercise the actual control and force path
with shaking denied, absent, and pending, including late permission completion.

### Permission status display (2026-10-01)

Permission notices query supported descriptors without requesting capture or
sensor access. Tests cover granted/prompt/denied states, unavailable and insecure
contexts, rejected/absent/pending query APIs, actual acquisition results,
revocation, returning from settings, stale queries, and route cleanup. Direct
root and phone-route entries reload and re-query permission state even when
storage writes are unavailable. These are direct URL tests, not installed
Home Screen app tests. The microphone and sensor start/stop regressions continue
to check actual capture cleanup and force delivery.

Pinned `python3 validation/validate.py leptos` passed formatting, Clippy, host
tests, and the release build. All 22 Node harness tests passed. The focused
Playwright run of `permissions.spec.mjs`, `balloons.spec.mjs`,
`deployment.spec.mjs`, and `notices.spec.mjs` passed all 93 checks in Chromium,
WebKit, and the iPhone WebKit profile, using host access, the serial startup guard,
one worker, and zero retries. The saved-access display regression failed against
the previous build before implementation. An additional ad hoc JavaScript type
check retained existing baseline diagnostics and introduced no new diagnostic
messages. These synthetic permission fixtures do not establish
real iPhone/Safari or installed Home Screen permission persistence; Firefox was
not run locally.

See [the mock audit](mock-audit.md) for corrected fixture contracts, native-browser
permission checks, and the remaining physical-device verification boundaries.

### YouTube and acoustic-peak dance (2026-10-04)

[The controls and embedded implementation](youtube-dance.md) describes the shared
control grid, help labels, reserved fullscreen regions, YouTube ownership, camera
motion, flight budget, and chance-based direction changes. Reusable policy lives
in the allocation-free `no_std` core, which also compiles for Cortex-M0 and
Cortex-M4 targets. Browser and physics adapters retain their own platform work.

Use [PR #40](https://github.com/BlinkyStitt/musical-lights-rs/pull/40) and its CI
runs for shared delivery evidence.

Physical iPhone playback/capture, human listening and physical-phone FPS
were not measured at this checkpoint. Desktop WebKit and its iPhone
profile cannot establish those results. Routine recognition uses mocks; this
change makes no live AudD request.

### Paired bars and mirror-room validation

`mirrors.spec.mjs` checks actual GPU pixels at front and oblique camera angles,
transparent exterior faces, bounded draw calls, matched per-end bar extents,
the absence of Quiet/Loud labels, saved probability curves and mobile default entry
without capture. Short landscape combines a mock video, a long recognition
ticker, a recovery notice, the angle slider and all bottom controls. Each GPU check
saves frame cost and front/side images. These measurements describe the browser host, not
a physical iPhone. The offline depth-copy test covers non-indexed source geometry,
bounded translated cells, shader defines, pooled resources and disposal.
Native physics covers
ceiling-bar collision, inward bounce, pigments and safe enclosure resize.
The depth-copy regression compares rendered pixels with independently translated
geometry at five camera angles. Another test checks that offscreen audio and
physics continue while drawing stops. The phone-clock harness rejects those
offscreen intervals for FPS acceptance. Live PCM checks use the recorded first
input sample clock and require exact raw loudness and filtered targets.

The core owns the bounded tempo-to-odds curve and paired stroke calculation.
The browser owns mirrors. Physics protocol 9 and phone report v5 preserve
ordered input, tempo and accent events for exact replay. Historical recordings
need their matching historical engine. Raw loudness, filtered targets and the
fixed-window reference audit retain their existing contracts.

Browser traces retain action timings, errors and source code. They omit
continuous DOM snapshots and the screenshot filmstrip because recording each
protocol call stalls software renderers. Failure screenshots, browser process
logs, explicit GPU pixel comparisons, layout screenshots and preview images
remain enabled. The tests keep all assertions, deadlines, one worker, zero
retries and the serial startup/crash guard.

Repeated Settings, rotation, video and normal-view button clicks use
`validation/control-input.mjs` to resolve scrolling, two stable animation frames,
enabled state, 44-pixel bounds and the actual hit target in one browser call,
then send a native mouse click. The input regression rejects covered, disabled,
undersized and moving controls and requires trusted events. Keyboard operations,
screenshots and all post-action assertions remain in their existing paths.
This avoids repeated locator/driver round trips in the serial suite; it changes
neither application timing nor the required test matrix.

Fullscreen control visibility checks batch the real scroll and intersection
observations while retaining each control's viewport and modal-ownership checks.
Ball-count transitions use the same intersection helper and native button input.
Native keyboard-scroll synchronization remains in the video checks. The full
suite still runs every case with one worker, zero retries and unchanged deadlines.
After that native synchronization, Load/Remove checks reuse the same measured
bounds and enabled hit point for their viewport assertions and native mouse
input. They do not scroll and resolve the button a second time. Video readiness
and clock checks use the already resolved original frame, retaining the same
progress thresholds and player/frame identity assertions.
The transition from stopped Listening to the Video editor also uses native
stability synchronization while the surrounding layout settles. The input
regression covers a moving, offscreen target that settles before native input;
fast-path stability failures include both measured rectangles and scroll offset.

The fallback-font toolbar matrix resolves stable, enabled hit points before
native touchscreen input. Fullscreen switch-help checks use the same hit-point
helper for native hover and read related focus, visibility and switch state in
one observation. Native keyboard input and fullscreen assertions remain separate.
Activation-help checks reuse the modal bounds after the native help scroll for
clipped screenshots. They retain each image and all reload/persistence checks.
The idle-contact lighting check returns the scene to the viewport after editing
lower controls, because offscreen rendering intentionally stops.

The rotation matrix also resolves help-text touch targets in one browser call
before sending native touchscreen input. It checks the text's stable bounds,
visibility, enabled state and actual hit inside a switch label of at least 44px.
The input regression rejects covered, disabled, moving and undersized-label
fixtures, and requires trusted touch events without toggling the checkbox.

Layout and keyboard checks run separately from live noise, contrast images and
theme changes at each viewport and theme. This keeps all 24 hover checks and
the existing assertion deadlines within focused test cases. Preview sampling
starts at the source-start event from the native Replay gesture. Each trial
records four seconds of the same PCM, after a real rendered frame, without a
fixed warm-up sleep or protocol calls consuming the measurement interval.


Digital playback uses `pcm-playback.js`, a browser AudioWorklet source. It copies
48 kHz decoded Float32 PCM with an integer sample cursor. Pause supplies zeros
and holds that cursor; resume, repeat and replay use the same connected graph.
Transport acknowledgements carry the actual render frame and cursor, so the
output-clock timeline follows the audio thread rather than UI command timing.
Microphone capture and the core loudness model keep their existing paths.

The former native buffer source could interpolate PCM at fractional startup
clocks. A controlled Linux WebKit comparison found 35 changed samples, including
zeros changed to approximately 6e-15, and different raw loudness values. With the
integer source, all five tested startup clocks preserved PCM and raw results
exactly. These isolated Linux x64 emulation checks establish sample preservation,
not phone performance. The offline harness executes the production source across
chunk boundaries, loop seams, pause/resume, replay and natural completion. Live
browser checks compare observed release-worklet input with decoded PCM and retain
exact raw loudness and filtered-target assertions. End tests use a shorter PCM
fixture with the real processor and its real completion acknowledgement.

### Full-depth supports, background boxes and all-band response

Each source keeps a flat top across 48 mm of its 50 mm pitch. A straight
2 mm join connects adjacent tops without an open slot. The shared Rust profile
preserves the source heights and bounds every join by its endpoints, including
the scrolling seam. Protocol 21 records the same 24 heights, live depth, attack-only paint policy
and contact-local swirl colors; it does not publish spline coefficients.

Physics uses one flat prism and one joining prism per pitch, with fixed topology
and exact projection onto their extruded quadrilaterals. The adapter removes
buried end faces and assigns each shared convex vertex one contact owner.
Concave joins retain distinct contacts. Prescribed frames follow material
endpoints. Release eligibility uses the same material motion as the solver.
Zero extra launch height still permits ordinary drops and rebounds.
The visible mesh omits internal side caps. Its full depth matches the physical support. Matching vertical
banks fill eight adjacent background boxes; all nine boxes reuse the same source
bands and only the center box contains simulated balls. Accessible meters and
pointer meters remain attached to the center source bands. Balls, paired bar tips,
the roof and light positions use the same interpolated snapshot time. This keeps
a rising post from appearing ahead of the ball it supports.

The mirror-count setting starts in Auto over one through 32 images and controls a finite stack
of fading scene copies behind the boxes. These are translated pictures, not optical reflections. Three pooled
instanced meshes draw copied bars, background bars and balls. They use no
reflection cameras, per-fragment ray portals, shadow maps or bloom. Transparent
exterior coatings preserve the side view. No picture adds ball physics. The
browser owns this effect; embedded hardware uses physical mirrors.

The scene uses a dark background with 512 fixed stars. One point batch draws
slow independent twinkling behind the foreground. Reduced Motion holds the
stars steady. Camera sweeps, source lighting and mirror count leave the sky
unchanged. The starfield needs no textures, postprocessing or render targets;
route cleanup releases its geometry and material. The scene retains the
existing render-resolution budget without multisampling.
Browser pixel checks verify visible stars, slow twinkling, steady Reduced Motion,
foreground occlusion, stable count and independence from audio lighting.

Rendered bars extend 20 meters beyond their outer floor or ceiling base, using
the published physical support span. Their inward tips, measured travel and
source height measurements keep their existing meaning. Background culling includes the full vertical
and depth extrusion. The browser suite checks visible pixels above and below the
room, background stars, surface lighting, and complete-batch culling.

With the microphone off, the rising side of the wave receives sustained light.
Equal-height frames retain that light, so tall held bars remain bright. The light
uses a 180 ms release when the bar starts to fall. All paired bars, background
banks use that light. The shared core owns the calculation. Microphone
input keeps its acoustic attack envelope. Raw
loudness, filtered targets, accessible audio meters and direction eligibility
stay separate.

The shared core defaults to a 40 ms rise for every band. Advanced exposes the
rise duration in milliseconds and preserves saved overrides. The brake duration
accounts for opposing acceleration so a short stroke cannot reverse before it
stops. Tests sample 99 interruption phases at 20, 40 and 320 ms. Ball gravity,
the artistic bar release, measured loudness and filtered targets retain their
separate contracts.

The worker publishes each 120 Hz physics tick with one in-flight snapshot
buffer. Balls, bars, roof geometry and horizontal motion share the same interpolated
snapshot time. Interpolation stays one 120 Hz physics step (about 8.3 ms) behind the latest
snapshot at receipt, even when snapshots arrive less often. Physical rise
durations and audio inputs stay unchanged.
`mirrors.spec.mjs` checks all 24 rendered heights against that shared time during
a rise. Background checks verify all 24 source bands in all eight neighbor boxes,
their physical depth and actual lit pixels at steep angles.
An instance count alone cannot establish visibility.
The angle slider remains in expanded mode, including short landscape with video,
recognition and recovery notices. Pointer interaction or keyboard focus pauses
automatic camera motion while the user sets the angle. Automatic rotation uses a
48-second horizontal sine cycle with a default amplitude of 10°. Near the slider
limits, its center moves inward so it retains the configured travel within ±40°.
It starts at the selected angle; a saved −40° angle sweeps through −40° to −20°.
It has no attack shake or vertical wobble.
Reduced Motion stops the sweep. The renderer draws no box-frame outlines.
Expanded Home and Advanced show rendered FPS beside the angle slider, updated
once per second from actual rendered frames. This readout also works during idle
preview; it does not measure phone acceptance or audio callback rate.
Song text scales with both viewport width and height, with a 1 rem minimum, so
short landscape views retain room for wrapped titles and the slider.
Wide landscape views use one control row so the video can retain its minimum
height. Narrow phones keep the wrapped control grid.

Host frame measurements use `validation/measure-spectrum.mjs` with actual
AudioWorklet capture, synthetic PCM, diagnostic recording disabled and a stated
viewport and CPU throttle. Packet-to-render measurements exclude PCM analysis
and GPU presentation. Neither measurement establishes physical-phone FPS or
human listening acceptance. The production loudness window and shared display
filter still add their own response time; bar travel alone is not end-to-end
audio latency.

### Production CPU benchmarks

`python3 validation/validate.py benchmarks` formats, checks and executes each
Criterion workload once. Statistical comparisons use the pinned commands and
measurement boundaries in [the benchmark guide](../validation/benchmarks/README.md).
The standalone package keeps host benchmarking dependencies out of the embedded
core feature matrix. Cases call the production audio processor, snapshot parser,
tempo estimator and Rapier simulation. Native CPU results do not establish
browser FPS, GPU cost, microphone response or physical-phone acceptance.

On 2026-10-08, the full three-box release scene measured 46.3 FPS with six
depth copies and 56.9–59.3 FPS with three across two trials. Runs used the same
390 × 844
viewport, DPR 3, Chromium 154, fourfold main-thread CPU throttle, 200,000-pixel
cap, synthetic beat PCM through the real worklet, five-second warmup and
30-second measurement on an Apple M4 Max. Recording stayed off. The faster
default draws fewer images; this comparison does not claim equal drawing work
or physical-Android performance. Saved image counts remain unchanged.
Separate side-shader and merged-pool candidates did not improve FPS and were
removed. Native Criterion baselines for 240 production physics ticks were
44.0 ms portrait, 28.0 ms landscape and 51.4 ms for full attacks. Native stack
samples concentrated in Rapier contact detection and solving; this change
retains the solver and its collision accuracy.

The follow-up five-box scene, with the new horizontal camera sweep and three
depth images, measured 52.9 FPS over 30 seconds after five seconds of warmup in
the same 390 × 844, DPR 3, fourfold-throttled Chromium host profile. The audio
fixture still uses the real worklet, with diagnostic recording off. This is one
synthetic host trial of the complete changed scene; it does not isolate the
extra boxes from the larger camera sweep or establish physical-phone speed.

The renderer limits changed depth-copy buffer uploads to the active prefix of
the 17-image pools and skips copy staging when the image count is zero. The
measured five-box, three-image upload budget falls from 396,640 to 92,896 bytes
per frame (76.6% less), with the same geometry, draw counts and resolution.
Browser checks inspect actual `bufferSubData` lengths at 0, 1, 3 and 17 images
and compare pixels against independently translated copies.

The instrumented headless Chromium runs identified SwiftShader software
rendering. Full-upload trials measured 47.2 and 51.8 FPS; active-range uploads
measured 51.5 FPS. That variance does not establish an FPS increase. With
Metal hardware rendering on the Apple M4 Max, the same five-box workload held
60.0 FPS; 60 GPU timer samples averaged 0.201 ms (p95 0.217 ms), and application
JavaScript averaged 0.644 ms per frame under fourfold CPU throttle. All use the
30-second real-worklet synthetic audio fixture, five seconds of warmup, three
images, the same 390 × 844/DPR 3 profile and diagnostic recording off. Hardware
and software renderer results are separate evidence; neither proves physical
Android or iPhone performance.

The continuous-color follow-up removes black bar borders while retaining white
attack edges and rounded silhouettes. Background banks and depth images use
the source material and source lighting position. One transparent outer coating
spans all five banks; internal wall partitions and the center ceiling line are
removed. Eight balls still use the same physical simulation. Normal-page scenes
use equal gutters and a responsive 320–560 pixel height. Equal top and bottom
padding keeps the frequency tooltip above the graph. The existing 200,000-pixel
rendering limit remains. Tests compare actual colors across all five banks,
independent lit depth copies, colored boundaries, and normal-page centering
before and after fullscreen at desktop and phone widths.

The changed scene held 60.0 FPS in a 30-second Metal run on the Apple M4 Max,
after five seconds of warmup, with real-worklet synthetic input, diagnostic
recording off, 390 × 844/DPR 3, fourfold main-thread CPU throttle and three
depth images. GPU timers averaged 0.226 ms (p95 0.249 ms); application animation
callbacks averaged 0.461 ms per frame. Uploads remained 92,640 bytes per frame.
The larger normal frame changes the scene geometry, so this complete-scene
measurement does not isolate lighting cost or establish physical-phone FPS.

### Audio/video lifecycle and continuous depth bars

The YouTube fixture records each player instance and permits late callbacks from
replaced or removed players. Synthetic microphone capture supplies streams without
using the host microphone or changing speaker volume. Tests cover canceled pending
capture and blocked startup resume, repeated Listening/play/pause clicks, buffering,
permission denial, tab hide/restore with and without an OS audio interruption,
explicit recovery, digital-source handoff, and route cleanup. An interruption must
release the capture tracks, restore the remaining player's audio mode, and leave
Listening usable. Showing the tab must not acquire a new microphone. These mocks
prove application ownership and cleanup; they do not prove real YouTube, Safari
hardware routing, or physical-phone audio behavior.

Listening remains available during startup so the user can cancel an outstanding
permission or resume request. Closing an AudioContext publishes session shutdown
immediately, even if acquisition has not returned. YouTube buffering retains
playback mode. Repeated state notifications do not write the same AudioSession type
again. Older player callbacks cannot replace the current audio owner.

Bars now use one continuous depth extrusion per rendered bar, with a smooth color
fade instead of separate end faces and brightness steps at every copied box.
Ball depth images still copy the eight physical transforms; the large physical
balls in that measurement used 32 by 20 sphere segments. Background bar culling
uses the entire extruded box, including the trailing depth, and retains all 24
source bands and accessible meters. Pixel tests compare culled and complete
background banks at five angles and 0, 3, 8 and 17 depth settings. Side-surface
samples check color continuity across the former copy boundaries. Normal pages
share the video/visualizer/bottom-controls order with expanded mode; extra settings
and Home learning content remain below the presentation.

Under the same 390 × 844/DPR 3, fourfold CPU throttle, fixed 20° camera,
real-worklet synthetic microphone PCM, five-second warmup and 30-second sample,
SwiftShader measured 54.84 FPS before the continuous-depth changes and 60.00 FPS
with both three and six depth images afterward. Application animation work
averaged 0.933 ms before, 0.390 ms with three images, and 0.454 ms with six.
Uploads averaged 92,640, 18,214 and 23,445 bytes per frame respectively. These
compare the complete renderer changes, including smoother balls and camera
framing; they do not isolate one optimization. They are individual host samples,
not physical Android/iPhone acceptance. Six is the new depth default; valid saved
counts, including three, remain unchanged.

A further run of the final compiled six-image renderer measured 54.94 FPS,
0.608 ms of application animation work per frame, and 23,441 upload bytes per
frame under the same software-renderer conditions. This variation means the
samples do not prove sustained 60 FPS. The upload reduction is about 75% against
the baseline; physical-phone frame rate remains unverified.

The depth setting now accepts integer counts from 0 to 2,048. The default stays
at six: new SwiftShader samples measured 60.00 and 59.87 FPS at six, versus
40.58 and 52.91 at eight under the same workload. The image pool grows in powers
of two when a higher count needs it; the default reserves eight slots, rather
than allocating the Advanced maximum. Growth releases old GPU buffers and keeps
the scene object and material. Lower counts reuse that pool and upload only the
active prefix. Tests check released buffers, stable geometry counts, source
transforms, contact pigments, and saved settings.

A separate Apple M4 Max Metal sweep used the same viewport, fourfold CPU
throttle, PCM, camera angle and measurement interval. It measured 60.00 FPS at
6, 32, 64, 128, 256, 512, 1,024, 2,048, 4,096, 8,192, 16,384 and 32,768 images.
At 65,536 it dropped to 44.64 FPS; a repeat measured 46.14 FPS. Application
animation work averaged 19.17 and 18.90 ms per frame at that count, and uploads
were about 58.7 MB per frame. These temporary candidates locate a cost boundary;
they are not shipping settings. Counts through 4,096 used preallocated pools;
higher counts used the growing pool implementation. They include camera clipping and fading, so they
do not show tens of thousands of visible images. The shipped 2,048 limit already
exceeds the current camera's 200-unit far plane at the minimum enclosure depth
and allowed camera angles. Additional counts would add cost without useful
visible depth. None of these host measurements establishes physical-phone FPS.

After selecting the final range, the growing-pool six-image SwiftShader build
measured 56.77 FPS, 0.702 ms of application animation work per frame, 23,443
upload bytes per frame and 7,680 bytes of image-instance storage. This final
sample remains within the earlier host variation; it does not establish
sustained 60 FPS. Default instance storage falls from the temporary 256-slot
pool's 245,760 bytes to eight slots, without reducing the six drawn images.

The final growing-pool 2,048-image Metal build measured 60.00 FPS, 1.415 ms of
application animation work and 3.264 ms of GPU time, with 1,862,532 upload bytes
per frame and 1,966,080 bytes of image-instance storage. The 32,768-image
boundary repeat stayed at 60.00 FPS. These runs preserve eight simulated balls;
image count changes only drawing. The high settings are optional and do not
establish a phone performance target.

The high-count Linux Chromium check exposed a startup failure after reloading
2,048 images. A same-workload SwiftShader measurement at that setting rejected
the active-worklet sample: 1.21 FPS, only 39 snapshots over about 30 seconds,
and 1.903 ms mean JavaScript animation work per frame. The profile spent most
of its time outside sampled JavaScript. This is a stalled graphics workload,
not a successful audio/FPS acceptance result.

Copied balls now use sphere bounds against all six camera planes. The renderer
keeps the prefix through the last potentially visible depth cell, including
cells that enter the view farther back. It preserves the requested count,
pool capacity, all source transforms and eight simulated balls. Tests compare
the complete 64-image batch and culled pixels at five camera configurations;
Chromium, WebKit and the iPhone profile produce byte-identical pixels.

Under the same measurement conditions, culling reduced the 2,048-image
SwiftShader case to 2.06 FPS with 65 snapshots. It still rejects the
active-worklet sample. High counts require a fast GPU; software-renderer and
physical-phone acceptance remain separate. The six-image SwiftShader default
measured 55.07 FPS, 0.828 ms mean animation work and 23,440 upload bytes per
frame, within earlier host variation.

The final culled 2,048-image Metal sample measured 60.00 FPS, 1.026 ms mean
animation work, 2.320 ms mean GPU time and 815,517 upload bytes per frame.
Its last measured frame submitted 7,032 ball images instead of all 16,384.
The prior complete-batch sample used 3.264 ms mean GPU time and 1,862,532
upload bytes per frame. These use the same viewport, PCM, CPU throttle and
fixed 20-degree camera; they do not establish physical-phone frame rate.

The current large balls use indexed icospheres with 1,280 triangles and 642
vertices, compared with 1,216 triangles and 693 vertices before. Evenly divided
faces smooth their outlines while reducing repeated vertex lighting work.
Depth copies use 180 triangles and 92 vertices, up from 168 triangles and down
from 117 vertices. Shared vertices avoid repeated lighting work at UV seams;
pigment uses 3D positions. All eight physical balls, depth pooling, instancing
and camera culling stay the same.

Startup Auto now chooses from 1, 2, 4, 8, 16 and 32 depth images, using the same
frame-cadence checks as explicit Auto. Selecting Auto tests the full 0–2,048
range. Reset display restores the startup range. Saved Auto counts start within
1–32 before measurement; saved manual counts keep their full validated range.
The baseline draws the physical scene with zero depth copies. Bars and balls
keep moving during measurement, including short captured audio bursts.

The animation scheduler permits at most two GPU frames in flight. It polls a
WebGL completion fence with zero timeout and keeps input, audio and physics
updates active while drawing waits. FPS, Auto depth and phone reports count
submitted frames only. Context loss and route cleanup release fence state.
Whole bars outside their source window move outside clip space before
rasterization; partial bars retain fragment clipping. Pixel tests compare this
path with fragment-only clipping across scroll phases, camera views and depths.

## GPS, amulet and live tuning checks

`python3 validation/validate.py core` checks the pinned std/libm/alloc/defmt/Embassy
matrix. Firmware regressions cover checksum and epoch pairing, PPS wrap,
clock acquisition/holdover/correction, independent radio authentication fixtures,
replay/freshness/forwarding limits, UART bounds, interrupted atomic checkpoints,
durable commands, navigation and the four amulet outputs. The magnetic test uses
all 100 NOAA WMM2025 reference points. These tests use synthetic clocks and sensors.

`python3 validation/validate.py firmware-tools` uses the locked host environment
for codec, redaction, ellipsoid coverage/holdout and native-unit calibration checks.
`stm32` and `esp-idf` build the sensor, net and amulet applications. The sensor
linker reserves sectors 6 and 7; its application must fit below `0x08040000`.
The release uses size optimization. Verify device timing separately.

Audio regressions compare the default pipeline exactly, raw-sone gate transitions and RMS
readout updates across callback sizes, digital bypass, gain ratios, settings boundaries,
latest revision acknowledgments and calibration rejection. Gate checks cover opening
equality, the 49/50-frame hold boundary, equal-RMS spectra with different sones,
gain independence, sustained sound as the background rises, and early reopening
without a stale direction decision. `just validate` runs core, worklet, physics,
Leptos, Dioxus, standalone WASM and the offline harness with pinned tools. GitHub
runs the browser suite and hardware renderer checks. Browser checks exercise live
tuning, paused playback restart, settings during acquisition, Stop and route cleanup.
Run `worklet physics leptos` before the full browser suite. Keep one browser worker,
zero retries and the startup guard. Use the standalone production benchmark on an
idle host for cost comparisons; contended measurements do not establish that result.

GPS/PPS epoch timing, radio capacity, installed heading error, LED response and
output timing, electrical load, thermal behavior and runtime need physical acceptance.
The current GPS board timing profile has unknown uncertainty, so it cannot report
Locked. No battery measurement profile exists; battery state remains Unknown.

## Digital PCM ownership

Digital playback and analysis now run in one AudioWorklet. Its PCM producer owns
an integer output-sample sequence anchored to the suspended AudioContext before
playback. It renders each block and passes that same block and index directly to
the unchanged loudness WASM. Pause emits measured zero samples without moving the
file cursor; resume, repeat and replay preserve the output-sample sequence. The
session records `sampleClock: owned-pcm`. Microphone input retains its browser
capture clock and records `sampleClock: browser-capture`.

A pinned Chromium 156 NUC3 diagnostic reproduced repeated and skipped
`AudioWorkletGlobalScope.currentFrame` values while every PCM block advanced once
and generated output matched analysis input exactly. Native output-timestamp
queries induced 36 clock segments with 2,432 reported missing and overlapping
samples, although no producer block or PCM sample was lost. The previous separate
playback/analysis graph treated this browser timestamp as the owned PCM sequence
and unnecessarily reset analysis. The new graph removes that clock dependency;
it does not retimestamp received microphone data or synthesize missing PCM.

Offline production-WASM coverage compares exact PCM, raw loudness and filtered
state with an independent input-driven processor under stale browser timestamps.
A skipped analysis call after PCM production must still report the missing
128-sample block. Browser fault injection retains the existing real-gap and
backward-analysis-clock checks at the analysis boundary, after production advances.
A separate stale-browser-clock check requires one live worklet, advancing analysis,
unchanged session and no recovery reset. These correctness tests do not replace
the three full-duration cases or strict transition/latency checks. All performance
limits, invalidation rules, one worker, zero retries and failed exports remain.

## Audio sample gaps

A sample-clock discontinuity starts a new analysis segment at the real received
sample index. Capture and digital playback keep the same graph, transport,
monitor and source controls. The app shows a recovery notice. The processor
records missing and overlapping clock intervals separately. It does not fill those intervals with silence or repeat samples. It resets loudness,
gain, gate, tempo and attack history, and keeps the accepted calibration and tuning.
An interrupted reference measurement is canceled. Invalid PCM or a missing channel
remains an error. A backward clock starts a new declared segment without
rewinding playback; sample indices stay truthful within each segment.

The current worklet trace is version 8, with 472 values per row. After the 24
suppression counters it records gate state, applied revision and four visual
options (enabled, activation floor in sones, gain mode, manual gain). The final value
identifies the analysis segment. Tone exports use `musical-lights-tone-trace-v9`
and include continuity counters in their chunks and session metadata. Diagnostic
plots break at segment boundaries. A sample gap invalidates an active phone FPS
record even when playback recovers; recovery is not continuity acceptance.

## Starfield twinkle

All 8,920 catalog positions, display tints and point sizes remain fixed. The same
4,328 stars animate, with brightness proportional to catalog brightness at 75%
effect strength. Ambient shimmer stays within ±2% before that multiplier.

The displayed white bar-flash envelope drives a focused star column between the
paired bars. Each column has a one-bar-wide core and a half-bar soft edge on each
side. Full-strength flashes add 300% of a selected star's base brightness at the
core. Adjacent columns add where they overlap. The renderer uses the actual final
bar flash, including microphone input, digital playback and idle animation; stars
add no separate attack timer, BPM pulse or ball-motion response.

A screen-to-room projection follows the bars' front faces, scrolling phase,
camera, aspect, interpolated enclosure height and depth. All nine banks reuse
24 source strengths. A periodic lookup samples only the two neighbouring columns,
so seam copies and repeated banks cannot double-count a flash. Foreground geometry
continues to occlude the fixed sky. Stop removes the audio flash through the
existing bar state; subsequent idle flashes drive their own columns. Reduced
Motion holds all stars at base brightness. Pause and reset clear column light.

The renderer retains one point batch without textures, bloom or extra render
targets. Harness and GPU checks cover flash timing, focused falloff, additive
adjacent columns, scrolling seams, background banks, camera/depth alignment,
brightness ratios, fixed sizes and removal of ball influence. Full-catalog pixel
checks retain the opaque foreground at normal scene resolution. These checks do
not establish physical-phone performance.

## Fullscreen settings

Fullscreen settings use the same control nodes as the normal page.
`validation/tests/fullscreen-settings.spec.mjs` checks the top-half dialog,
unchanged lower-half pixels, scene and collider size, control identity,
settings persistence, keyboard focus, native fullscreen exit, and route cleanup.
The scene does not scroll. The modal body has its own scroll area and a fixed
Close button. These are browser checks; they do not prove physical-phone speed.


## Contact-light swirl

The core owns the soft swirl weights, physical-contact eligibility, regional color
targets and 175 ms exponential fill. Native regressions check material contact
points on rotated balls, attack-only microphone/digital painting, new attacks on
resting contacts, persistent-pressure suppression and gradual changes. Spawn colors
still follow X. Core checks cover bounded invalid input and elapsed-time independence.
The WASM harness records the paint policy and rejects replays with a missing policy;
its physical states must remain identical across the three paint-policy cases.
Browser pixel checks bound each tick in the HSLuv interpolation space (at most
`1-exp(-1/(120*.175))`, with numerical tolerance), rather than assuming monotone
RGB channels. Home/Advanced and both motion modes check gradual visible variation.
Controlled fixed-light ball renders compare shader pixels against reference math,
verify saturation through both joins, and retain RGB-reference/HSLuv PNG pairs.
Protocol 20/report v6 replay verifies all regional pigments as well as motion;
old protocols, old reports, missing pigments and altered pigments fail explicitly. Reduced Motion keeps the material swirl
attached to physical rolling and adds no automatic pigment motion.


The SKI-1250 local CPU comparison used Rust nightly-2026-09-10 on Linux x86_64,
AMD EPYC 7643, with 20 Criterion samples and the same production chromatic
palette before/after. Each case covers 240 fixed ticks; browsers were stopped.

| Physics workload | RGB before | HSLuv after | Statistical result |
| --- | ---: | ---: | --- |
| Music portrait | 285.70 ms | 286.27 ms | No significant change |
| Music landscape | 133.96 ms | 137.35 ms | 2.53% slower |
| Full attack portrait | 170.64 ms | 169.01 ms | No significant change |

The produced protocol-20 WASM on Node 26.8.2 used a median 1,994 ms CPU for
12 seconds of generated music (three runs, 1,440 ticks each). Both full-height
attack fixtures recorded zero overload ticks. These are host CPU measurements,
not physical-phone FPS or appearance acceptance. Commands are in
[the benchmark guide](../validation/benchmarks/README.md); the generated WASM
cost report also records module, palette and PCM digests.

An isolated frozen-scene comparison measured 60 frames per variant after ten
warmups, counterbalanced RGB/HSLuv/HSLuv/RGB, with eight chromatic balls at
589×339 pixels. It used the original RGB attributes/shader as the reference and
`gl.finish()` after every render, on the same Linux host after other checks ended.
Mean complete-render time was 0.130→0.139 ms in Chromium (+0.009 ms, 6.9%) and
10.090→10.319 ms in WebKit (+0.229 ms, 2.3%). These are observational wall-clock
CPU/GPU completion costs, without a significance claim or physical-device FPS.
Both reports were written; the command's final exit status was lost during an
interruption.

Local browser validation completed with 158 Node harness tests and 647 browser
tests passing. Two existing explicit opt-ins (review-artifact refresh and live
YouTube) were skipped. Home/Advanced and both motion modes passed on Chromium,
WebKit and iPhone-profile WebKit. Twelve official conversion patches had zero
framebuffer error; curved joins had at most six levels of error and about 100%
HSLuv saturation. RGB/HSLuv comparison PNGs and pixel JSON are retained in the
browser test output directories for appearance review.

The initial full native physics run passed 66/67 tests; its obsolete RGB jump
bound failed. After replacing that bound with the 175 ms HSLuv step bound, all
12 contact and two pigment focused tests passed. The core feature matrix and
native/WASM lint passed. Worklet, Leptos, benchmark smoke and demo validation
commands exited successfully. Pinned Dioxus nevertheless logged a
`wasm-opt` SIGABRT (unsupported DWARF) before reporting a successful bundle;
the produced demo passed browser checks. This optimizer error remains separate
from the pigment checks. Human appearance review, physical-device performance,
Linux CI, live-provider acceptance and deployment verification remain pending.

## Draft checkpoints and CI

Draft and ready pull requests run the same change selection and affected
validation jobs. A draft checkpoint must produce CI evidence before it is ready
for review; draft status does not substitute for validation or force required
checks to fail. Each workflow listens for `opened`, `synchronize`, `reopened`
and `ready_for_review`. Change selection always runs, and its outputs alone
exclude unaffected applications.

Required checks still fail for missing, failed, canceled or unexpectedly skipped
validation. Wait for the completed current-head CI run before merging. Pushes to
`main` and manual runs retain their existing validation and deployment rules.

## Required checks on main

Every draft or ready pull request starts the four validation workflows. Change
selectors skip builds and tests for unaffected applications; they do not skip the workflow.
Each pull request workflow reports one final check:

- `Required website checks`
- `Required firmware checks`
- `Required other-application checks`
- `Required recognition checks`

These checks require successful change selection and every selected validation
job. A selected job that fails, is canceled or is skipped fails its final check.
Missing selection outputs also fail. Documentation-only changes still receive
all four final checks without unrelated builds. Website validation retains the
complete browser-coverage and artifact-digest barrier before its final check;
Pages also waits for that final check. Push and manual runs use distinct final
check names. GitHub evaluates the required contexts from pull request runs.

The main ruleset requires all four checks from GitHub Actions and an up-to-date
branch. It requires no reviewer approvals. Administrators retain an explicit
emergency bypass. Enable auto-merge on an individual pull request to let GitHub
merge it after these requirements pass. The repository auto-merge setting alone
does not enable auto-merge on every pull request.

## Tempo regression acceptance

From the repository root, install the pinned web tools with
`python3 validation/install_tools.py web`,
add `.tools/bin` to `PATH`, then run `just validate`.
The recipe runs workflow lint and tooling regressions, then the core feature
matrix, worklet, physics and Leptos checks/builds, benchmark correctness smoke
cases, and the two demo builds required by browser validation. It then runs the
Node harness. `just validate-gpu` checks hardware rendering against the built site.
GitHub runs the full software browser suite and the hardware GPU checks. After
delivery, `just check-ci` verifies the exact-commit website CI as described above.
`just check` executes the complete local acceptance recipe, including GPU checks.
Missing apps and tools fail validation. The existing serial startup/crash guard,
one browser worker and zero retries remain authoritative.

`musical-lights-core/tests/tempo_pcm.rs` uses frozen continuous music PCM,
explicit sample origins and callbacks split at identical half-second input
checkpoints. No samples are appended to flush the meter delay. It requires ±5 BPM
and confidence ≥0.45 from seconds 24–32 for each clip and after the declared
splice. It compares all raw specific loudness bins, targets and filtered targets
with the pre-tempo measurement pipeline and compares tempo/confidence exactly
across callback partitions. The reference runs in the active std/libm feature
configuration; cross-feature floating-point hashes are not assumed equal.
Silence, microphone gating/reopening, digital bypass, invalid PCM rejection and
reset/reacquisition retain their distinct semantics.

The worklet harness checks acknowledged BPM/confidence fields from built WASM,
continuous analysis and calibrated gap recovery at real input indices. The
mirrors browser suite connects deterministic PCM to a media-stream destination
used as microphone capture, with the production analysis worklet and ordinary
frame acknowledgements. It observes numeric packets and rendered counter changes,
Stop/restart, stale-session rejection and `aria-live=off`, alongside existing
digital pause/end and actionable input-recovery checks. It does not inject DOM
`audio-tempo` events to establish delivery.

These automated checks do not establish live-microphone, human-listening,
physical-device or deployment acceptance. Statistical DSP comparisons use the
standalone Criterion package on an idle host, separately from browser validation.

### Live ball settings

Home and Advanced share count (0–16), diameter endpoints (2.64–19.2 cm) and physical Depth controls, including fullscreen Settings. `just validate` runs the core feature matrix, worklet, native physics, produced WASM/application builds and the offline harness. GitHub runs the full browser suite and GPU checks. Native tests cover live body removal, survivor state, equal maximum sizes in short/shallow rooms, mass/inertia and deterministic transitions. Protocol/worker harnesses cover malformed settings and exact replay across counts; fullscreen browser checks cover editors, endpoint ordering, persistence, rendered counts/radii, inactive lighting and stable GPU resources. Phone report v7/protocol 21 require matching replay engines. Browser profiles remain distinct from physical-phone performance evidence.

## Gravity-oriented illumination (SKI-1239)

`just validate` runs workflow/tooling checks, the core feature matrix, worklet,
physics, Leptos, benchmark smoke, Dioxus, standalone WASM and offline harness
checks. GitHub runs the complete Chromium and WebKit browser suite and the
hardware GPU checks. Browser runs retain the startup guard, one worker and zero
retries.

`tilt-lighting.spec.mjs` runs in software Chromium and WebKit, and in hardware
GPU Chromium. With Listening off and
frozen geometry, actual render-target pixels check opposing opaque faces for
upright, inverted, sideways, face-up and face-down gravity. Sensor results are
compared with ideal-pose pixel references, including Apple/non-Apple signs,
continuous gravity-only filtering, orientation-only permission and screen
rotation. Checks also cover linear-shake separation, invalid/near-zero vectors,
Reduced Motion, camera independence, oblique source/adjacent-bank pixels,
motion shutdown without body/pigment resets, route cleanup and late permissions.
The rebase regression compares opaque-face and oblique-bank pixels across all
four display turns with a nonzero browser rotation and cached gravity. It also
checks that rotating after motion shutdown cannot revive the old illumination.
The current scene has nine adjacent banks, eight physical balls by default
(configurable from zero to sixteen), full-depth
bars and one coating; it has **zero depth copies**. Historical image-count
measurements above describe removed geometry, not a control to restore.

The measurement-only `tilt-shadow-candidate.mjs` tests eight analytical sphere
occluders per fragment using final rendered world positions, including bar ramp
deformation and floor/roof extension. Occlusion affects global direct diffuse;
colored source illumination and emissive attack/pigment layers remain separate.
Its pixel test removes the caster to isolate shadow pixels, compares shadow
centroids under tilt and verifies unchanged emission. No maps, extra render
passes, recursive cameras or bloom are used. This prototype is outside the
bundled runtime. The runtime implementation uses the authorized shading-only
fallback and therefore adds no object-to-object shadows.

The [matched GPU assessment](#matched-gpu-assessment-2026-10-30) completes AC4
and retains that fallback. The earlier checkpoints below preserve their actual
failures and evidence limits; their pending hardware status is historical.

### Checkpoint renderer evidence, 2026-10-29

Run from the repository root after building, with no other validation or build
running:

```sh
PATH="$PWD/.tools/bin:$PATH" node validation/tilt-lighting-timing.mjs /tmp/ski-1239-tilt-software-checkpoint.json --build ef607c0e5e08dcbe541096d8
PATH="$PWD/.tools/bin:$PATH" DEBUG=pw:browser node validation/tilt-lighting-timing.mjs /tmp/ski-1239-tilt-hardware-checkpoint.json --hardware --build ef607c0e5e08dcbe541096d8
```

The script checks the expected build, byte-compares the built sensor/view/lighting
modules with current sources, and records the entire artifact and instrumentation
digests. It checks these identities again after each sample, asserts matching
render/audio settings across variants, and checks the actual renderer class.
A requested hardware run cannot pass on software. Failure reports retain the
build, native GPU information, page errors and failed requests in
`OUTPUT.json.failure.json`. Each command writes `OUTPUT.json.processes.jsonl`
with start, ten-second and final native process samples, including on failure.
`DEBUG=pw:browser` also retains native process output
when redirected to a log. The serial startup guard remains in use.

The comparison uses the original fixed global rig, rotating
shading and the analytical prototype in forward and reverse order. All use
844 × 390 at DPR 1, a 657 × 304 canvas, resolution 1, 48 cm depth, zero depth
copies, nine banks, eight balls and a fixed 20° camera. The real 48 kHz worklet
plays the repeating 24-tone exercise at −34 dBFS with diagnostics off. Each
sample has five seconds of warmup and twenty seconds of measurement. Pixel
readbacks are excluded. Both commands above used runtime
`ef607c0e5e08dcbe541096d8`, rebuilt from the checkpoint's unchanged application
sources. This supersedes the earlier software timings for
`7a6ef74f43e5e876dab5a9af`; those did not measure the reviewed checkpoint.

The artifact SHA256, over sorted relative paths and file digests, is
`c9a093655497e3ee6dd3a5fcba08017ae104af5cfb3b4b0e68eb561b9635362c`.
The separately injected shadow prototype SHA256 is
`5ab2d4f490c1792dce8bbb4f36af88ea396e7b7679dd5024951c7a7ef07d903d`.
Raw software evidence is `/tmp/ski-1239-tilt-software-checkpoint.json`, SHA256
`0770a314ffc6b7b55bc1c096b38ddf2478b8a7e4bdb12d3237bf0432d128820e`.
It includes per-sample counts, means, p50/p95/max distributions, renderer details,
source/instrumentation digests and workload parameters. Large local logs remain
outside Git.

Linux Chromium **156.0.8078.4** reported **ANGLE Vulkan SwiftShader Device
(Subzero)**. The software command exited 0 with six samples:

| Order | Variant | Submitted FPS | Frame mean / p50 / p95 / max (ms) | CPU submission mean / p95 (ms) |
| --- | --- | ---: | --- | --- |
| Forward | Fixed baseline | 33.95 | 29.45 / 33.30 / 33.40 / 33.50 | 0.462 / 0.60 |
| Forward | Tilt shading | 34.02 | 29.39 / 33.30 / 33.40 / 50.00 | 0.471 / 0.60 |
| Forward | Tilt shadows | 23.66 | 42.26 / 49.90 / 50.10 / 66.60 | 0.509 / 0.60 |
| Reverse | Tilt shadows | 24.83 | 40.27 / 33.40 / 50.10 / 50.10 | 0.465 / 0.60 |
| Reverse | Tilt shading | 35.02 | 28.55 / 33.30 / 33.40 / 33.50 | 0.465 / 0.60 |
| Reverse | Fixed baseline | 33.79 | 29.59 / 33.30 / 33.40 / 50.00 | 0.481 / 0.60 |

Submitted intervals include draws skipped by the GPU queue gate. CPU cost is
the animation callback through draw submission, not GPU completion. The GPU
timer extension was unavailable, so no GPU-duration claim is made. Maximum
simulation debt was 8.31 ms or less (sample means 4.48–4.63 ms, p95 7.80–8.07 ms).
Snapshot age means were 0.47–0.55 ms, p95 0.70–0.80 ms and maximum 4.30 ms.
Discarded simulation time was zero in all six samples. Shadows lost 30.3% and
26.5% of baseline submitted throughput in forward and reverse order.
Shading-only showed no throughput regression. This supports retaining the
shading-only checkpoint on this software renderer; even its baseline did not
achieve 60 FPS. No numerical software-renderer acceptance threshold is inferred.

**Acceptance criterion 4 remains incomplete.** The hardware command exited 1
with zero samples on the same runtime and artifact digest. Chromium's native GPU
report selected Mesa llvmpipe (LLVM 21.1.8, OpenGL 4.5, Mesa 26.0.8), with
`hardwareSupportsVulkan: false` and WebGL unavailable. Its process log reported
`ContextResult::kFatalFailure: WebGL2 blocklisted`; Three.js reported
`Error creating WebGL context`, then scene startup timed out at 30 seconds.
No failed network requests were recorded. The failure report and native log are
`/tmp/ski-1239-tilt-hardware-checkpoint.json.failure.json` and
`/tmp/ski-1239-tilt-hardware-checkpoint.log`.

Host inspection found no `/dev/dri` or NVIDIA device, no display controller in
`lspci -nn`, and only `PHYSICAL_DEVICE_TYPE_CPU` llvmpipe in
`vulkaninfo --summary`. Chromium is installed and executes the software suite;
this is unavailable GPU hardware, not a missing browser or sandbox denial.
All six hardware samples remain pending: run the same commands/artifact and
instrumentation on a verified hardware renderer, record submitted frame and CPU
distributions, GPU duration where available, and simulation delay/discarded time,
then reassess the fallback against the 60 FPS target. Software timings and
correctness passes do not establish hardware acceptance.

These desktop captures do not establish physical-phone performance. The
current automated acceptance procedure above supersedes the former manual gate.
Linux CI and production deployment are not established by these local measurements.

Historical initial-implementation evidence (not a current-head browser result):
local `PATH="$PWD/.tools/bin:$PATH" just validate` exited 0: workflow/tooling
checks, the core feature matrix, worklet, physics, benchmark correctness smoke,
Leptos native/release WASM, Dioxus and standalone WASM checks/builds,
193 offline harness tests and 911 browser passes (56.9 minutes). The two existing
opt-in review-recording and live-YouTube cases were skipped. All eighteen tilt
cases passed across Chromium and WebKit on `ef607c0e5e08dcbe541096d8`.
The first software timing attempt then failed before sampling because the new
provenance check expected `physics.js` at the runtime root instead of its
wasm-bindgen snippet path. The check and fixture were corrected; the focused
`node --test validation/harness/tilt-timing-evidence.test.mjs` passed, followed by
the successful six-sample software comparison above. No application code or
artifact changed during that correction; the full suite was not repeated.
The Dioxus CLI logged a `wasm-opt` SIGABRT with an unsupported-DWARF diagnostic,
then returned 0 and emitted the app; its rendered browser test passed. This
unrelated optimizer failure is retained as a tooling caveat, not hidden by a
source or assertion change. No Linux CI, physical-device, live provider,
human-listening or production-deployment result is claimed.

### Review validation, 2026-10-30

The application and test sources from `bf1f8924ce7ce0b8c776fdf9e7d5a17b3e019060`
were rebuilt and tested locally. This remediation changes the acceptance recipe
and this evidence only. The resulting runtime is `d418d8da6a8e562233b757d6`, with
artifact SHA256
`7b7cab59ce719be7e5ffc9c92e8a186a27d53c57c2e20f8fbf98ed2839fb1e9b`.
The built sensor, view and lighting modules matched current source bytes before
the browser run and throughout both timing commands. The shadow prototype digest
is unchanged from the checkpoint above.

`PATH="$PWD/.tools/bin:$PATH" just check` exited **1 at hardware startup**.
Its completed phases were:

- `just validate`: passed workflow lint, 42 tooling tests, core feature-matrix
  tests/clippy, worklet/physics/Leptos checks and WASM builds, benchmark correctness
  smoke cases, Dioxus/standalone WASM builds and 194 offline harness tests.
  Dioxus again logged the existing unsupported-DWARF `wasm-opt` SIGABRT, returned
  0 and emitted the app. Its browser rendering passed; the optimizer diagnostic
  remains a tooling caveat.
- `python3 validation/validate.py browser`: **911 passed, 2 skipped, 58.0 minutes**.
  The log contains all 913 distinct selected cases exactly once: Chromium 378,
  demo apps 2, native Chromium permissions 7, desktop WebKit 340 and iPhone-profile
  WebKit 186. The skips are the existing opt-in review recording and live YouTube
  tests. All 18 tilt tests passed, together with existing lighting, geometry,
  gravity, keyboard, fullscreen and playback lifecycle checks. The serial startup
  guard, one worker and zero retries were retained.
- `npm run test:demos`: 2 passed; these cases also passed within the full suite.
- `node validation/tilt-lighting-timing.mjs .ci/tilt-lighting/software.json`:
  exited 0 with all six samples below.
- `.tools/bin/node validation/node_modules/@playwright/test/cli.js test --config
  validation/playwright.gpu.config.mjs`: exited **1**, before any tests ran,
  with `GPU validation requires a WebGL2 hardware renderer`.

The complete command log is `.ci/tilt-remediation/check.log`, SHA256
`1b40e021014ac497e4f64d7ea9e7471249e95cc9d5b92f043e777030f8efca71`.
Unique-case accounting is saved in `.ci/tilt-remediation/coverage.json`.
These are current local execution results, separate from the historical
911-pass result above.

The six software samples used Chromium 156.0.8078.4, verified ANGLE Vulkan
SwiftShader, and the same viewport, canvas, camera, geometry, audio workload,
warmup and measurement durations described above. No build or browser suite ran
concurrently with timing. Raw counts, distributions and provenance are in
`.ci/tilt-hardware-review/prior-local-timing/software.json`, SHA256
`365b425a01c54043ddffb3884e3d2d792743855b4a56e44d6b9a7f0ee8b7104a`.

| Order | Variant | Submitted FPS | Frame mean / p50 / p95 / max (ms) | CPU submission mean / p50 / p95 / max (ms) |
| --- | --- | ---: | --- | --- |
| Forward | Fixed baseline | 30.85 | 32.41 / 33.30 / 50.00 / 50.10 | 0.53 / 0.50 / 0.70 / 1.10 |
| Forward | Tilt shading | 29.13 | 34.33 / 33.30 / 50.00 / 50.10 | 0.61 / 0.60 / 0.80 / 5.20 |
| Forward | Tilt shadows | 20.13 | 49.67 / 50.00 / 66.60 / 66.80 | 0.65 / 0.60 / 0.90 / 4.60 |
| Reverse | Tilt shadows | 22.59 | 44.26 / 50.00 / 50.10 / 66.70 | 0.58 / 0.50 / 0.80 / 4.20 |
| Reverse | Tilt shading | 35.07 | 28.51 / 33.30 / 33.40 / 33.50 | 0.42 / 0.40 / 0.60 / 1.60 |
| Reverse | Fixed baseline | 34.72 | 28.80 / 33.30 / 33.40 / 50.00 | 0.44 / 0.40 / 0.60 / 2.70 |

GPU timer queries were unavailable; CPU submission is not GPU duration.
Simulation debt means were 4.52–4.60 ms, p95 7.77–8.03 ms and maximum 8.31 ms
or less. Snapshot-age means were 0.43–0.74 ms, p95 0.70–1.20 ms and maximum
4.30 ms. Discarded simulation time was zero in every sample. Shadows lost
34.7% and 34.9% of baseline throughput in the two orders. Shading was 5.6%
slower forward and 1.0% faster reverse, so this run does not demonstrate a
repeatable shading regression. These software results support retaining the
shading-only fallback, but neither baseline nor shading reached 60 FPS here.
They do not complete the required hardware comparison.

After the recipe stopped, the separate required hardware comparison was executed:

```sh
PATH="$PWD/.tools/bin:$PATH" DEBUG=pw:browser node validation/tilt-lighting-timing.mjs .ci/tilt-lighting/hardware.json --hardware --build d418d8da6a8e562233b757d6
```

It exited **1 with zero samples** on the same artifact. Chromium selected Mesa
llvmpipe (LLVM 21.1.8, Mesa 26.0.8); WebGL was unavailable, Three.js reported
`Error creating WebGL context`, and scene startup timed out after 30 seconds.
No failed requests were recorded. The failure report is
`.ci/tilt-hardware-review/prior-local-timing/hardware.json.failure.json`, SHA256
`3597ee4276d6b99efb1620a5cebbd887d71cecdedb9bd9a60e415e25062eda56`;
native process output is `.ci/tilt-remediation/hardware.log`, SHA256
`745b79dc45c3a17446100c307a3d7da00485a597a891adccbd5b7982eebc4415`.
Host inspection again found no `/dev/dri`, NVIDIA device or PCI display controller;
`vulkaninfo --summary` exposed only `PHYSICAL_DEVICE_TYPE_CPU` llvmpipe. Pinned
Node 26.12.1, Playwright 1.64.1 and Chromium are installed. This is unavailable
hardware WebGL, not a missing application or a sandbox access failure.

**Hardware acceptance remains incomplete:** execute the complete GPU suite and
the six hardware timing samples on a verified GPU with matching artifact and
instrumentation, then assess the 60 FPS target. No hardware result is inferred
from software correctness. The former manual device gate is superseded by
the current automated active-gap procedure above. No Linux CI, live provider, human-listening, physical-device or
production-deployment acceptance is claimed by this local checkpoint.

### Hardware review follow-up, 2026-10-30

The existing [Linux CI run for 94962ca](https://github.com/BlinkyStitt/musical-lights-rs/actions/runs/40996913058)
completed the full GPU suite: [shard 1](https://github.com/BlinkyStitt/musical-lights-rs/actions/runs/40996913058/job/123872792923)
passed 62 cases and [shard 2](https://github.com/BlinkyStitt/musical-lights-rs/actions/runs/40996913058/job/123872792833)
passed 31, including all nine tilt cases. Shard 1 reported ANGLE/virgl on
Intel Iris Plus Graphics 655 (CFL GT3); shard 2 reported ANGLE/virgl on
Intel UHD Graphics (CML GT2), both with OpenGL 4.3.
The downloaded producer manifest and all 89 file digests verified against
source tree `44485e7cac5d334cbe869df8899302393f0419f9` and the checkpoint workflow.
The tested runtime was `fd238e56485fa720f05bf99a`. Matching the two logs against
the GPU inventory proved 93 distinct passes, with no missing or duplicate cases.
The logs and coverage accounting are in `.ci/tilt-hardware-review/`.
This is hardware rendering correctness evidence; that workflow did not execute
the timing comparison.

The GPU workflow now runs `just validate-tilt` on shard 1 after its browser
checks. It measures software and hardware serially using the same downloaded
site, then requires six samples per renderer with matching build, artifact,
instrumentation, browser version, scene and audio settings. Missing samples,
software substitution for hardware, unavailable requested GPU timer samples,
or mismatched inputs fail the job. The existing validation barrier therefore
cannot succeed without the comparison. The serial startup guard, one browser
worker and zero retries remain unchanged. Native process logs, JSON reports
and the comparison table are retained in the `tilt-lighting-comparison` CI
artifact, including failure evidence. This checks evidence completeness; it
does not invent a performance tolerance or establish phone acceptance.

Local validation of this repair:

- Workflow lint passed; `python3 -m unittest discover -s validation/tooling -v`
  passed 42 tests. The focused comparison/provenance tests passed 4 cases,
  then `node --test validation/harness/*.test.mjs` passed all 197 tests.
- `PATH="$PWD/.tools/bin:$PATH" DEBUG=pw:browser just validate-tilt` exited **1**.
  Its software command completed all six samples on SwiftShader; the hardware
  command, `node validation/tilt-lighting-timing.mjs .ci/tilt-lighting/hardware.json --hardware`,
  exited **1 with zero samples**, selecting llvmpipe and failing WebGL context
  creation. The native process log and request evidence confirm the same
  unavailable local GPU described above, with no failed requests. Pinned
  Node/Playwright/Chromium are installed; this is not a sandbox denial.

These local samples used runtime `c9e93b0487b5faadf4a84433`, artifact SHA256
`97c8e79c5192a3592fd63dd72dc9d9def63fd9ccb8c65cbf48c3c36ec7be575f`,
and the unchanged timing/prototype instrumentation and workload above. They
are separate from the CI runtime. Forward/reverse submitted FPS were
34.32/35.44 baseline, 36.87/35.32 shading and 25.08/24.31 shadows. Shadow
throughput fell 26.9%/31.4%; shading changed +7.4%/−0.3%. GPU timers were
unavailable; discarded simulation time was zero. Full CPU, frame, debt and
snapshot-age distributions are in `.ci/tilt-lighting/software.json`, SHA256
`64121ae53cc24edf30f4a3d8a91c8b77784ac8389c61bdbba46fbd0dd1320cfb`.
The hardware failure report SHA256 is
`efa1c9885188e312c5ff5a091d6d43bd029351f6de1491656195fa8ea34cb26e`;
the complete `.ci/tilt-hardware-review/timing.log` SHA256 is
`dd58dc195a6ebbcc79a3bc3b29a90908b11e599a3fd3ea10b55f8d5ea6619272`.
Earlier local timing files were preserved under `prior-local-timing/`.

**AC4 remains incomplete.** Tailnet policy denied direct SSH to the runner
account. The new workflow must execute after this local commit is delivered
by the orchestrator, then its matched hardware/software measurements must be
assessed against the smooth 60 FPS target. The software results still support
the existing shading-only fallback; its final hardware assessment is pending.
No new Linux CI execution, physical-phone, live-provider, human-listening or
production-deployment result is claimed for this repair.

### Matched GPU assessment, 2026-10-30

**AC4 is complete for the tested host workload. Retain shading-only.** The
[checkpoint workflow](https://github.com/BlinkyStitt/musical-lights-rs/actions/runs/41000657493)
for `691ffb650210401c1c823b86f21a4805dbc74ae1` executed both comparisons
successfully. This follow-up retrieves and verifies that completed execution;
it does not infer performance from workflow wiring or repeat the unavailable
local hardware run.

[GPU shard 1](https://github.com/BlinkyStitt/musical-lights-rs/actions/runs/41000657493/job/123884808950)
ran `just validate-gpu --shard=1/2` (62 passes), then `just validate-tilt`
(exit 0) on `nuc3-musical-lights`. The latter ran the software timing command,
the hardware command with `--hardware`, and the completeness/provenance comparison
serially. All six samples per renderer completed. Its hardware renderer was
ANGLE/virgl on Intel UHD Graphics (CML GT2), OpenGL 4.3; software was ANGLE Vulkan
SwiftShader. Both used Chromium 156.0.8078.4. GPU timing queries were available
on hardware and unavailable on software.

[GPU shard 2](https://github.com/BlinkyStitt/musical-lights-rs/actions/runs/41000657493/job/123884808939)
passed 31 cases on ANGLE/virgl Intel Iris Plus Graphics 655 (CFL GT3), including
all nine tilt cases and the moving analytical-shadow pixel test. Comparing both
logs against the current GPU inventory verified **93 unique passes**, with no
missing or duplicate cases. Startup guards, one worker and zero retries remained
enabled. Shard 2 finished before timing began on shard 1; neither runner was
running this workflow's browser checks during the measurements. The Linux CI
core, compiled-package, loudness-reference and browser jobs also passed; the
validation barrier verified all 911 scheduled software-browser cases exactly
once. This does not convert the suite's opt-in skips into live-service evidence.

Both renderer comparisons used runtime `1fa7df4d751bf1bd37227b24`, artifact
SHA256 `c5b7b833167fba1f43e395b4f2b5405dbf86be7d921a797d534b5162849d9887`.
The producer's 89 file digests and workflow digest verified against source tree
`8558e33da69309700f7d1b93698454c65e3ff9da`, identical to the checkpoint's tree.
The CI merge commit `eda73ebebf11016218fc480d977b755f74b6a3f2` has that same
tree and the checkpoint as a parent. Every sample's source and instrumentation
digests match the local files; the artifact digest was independently recomputed.
This documentation follow-up changes neither runtime nor instrumentation.

Settings match across all twelve samples: 844 × 390 viewport, DPR 1,
657 × 304 canvas, resolution 1, 48 cm depth, zero depth copies, nine banks,
eight balls, 20° camera, and the repeating 48 kHz generated exercise at −34 dBFS
with diagnostics off. Each sample has five seconds of warmup and twenty seconds
of measurement, without pixel readbacks. Frame intervals include skipped draw
submissions; CPU submission time is separate from GPU timer-query duration.
The following distributions show **mean / p95** in milliseconds. The retained
comparison includes count, p50, maximum, simulation debt and snapshot-age data.

| Renderer | Order | Variant | Submitted FPS | Frame ms | CPU submission ms | GPU ms |
| --- | --- | --- | ---: | --- | --- | --- |
| Software | Forward | Fixed baseline | 24.65 | 40.57 / 50.10 | 0.63 / 0.80 | unavailable |
| Software | Forward | Tilt shading | 24.21 | 41.30 / 50.10 | 0.64 / 0.80 | unavailable |
| Software | Forward | Tilt shadows | 16.64 | 60.11 / 66.70 | 0.69 / 0.90 | unavailable |
| Software | Reverse | Tilt shadows | 16.59 | 60.29 / 66.70 | 0.72 / 1.00 | unavailable |
| Software | Reverse | Tilt shading | 24.60 | 40.65 / 50.10 | 0.63 / 0.80 | unavailable |
| Software | Reverse | Fixed baseline | 24.23 | 41.27 / 50.10 | 0.63 / 0.80 | unavailable |
| Hardware | Forward | Fixed baseline | 59.95 | 16.68 / 16.70 | 1.06 / 2.20 | 2.78 / 2.87 |
| Hardware | Forward | Tilt shading | 59.95 | 16.68 / 16.80 | 1.12 / 2.40 | 2.79 / 2.87 |
| Hardware | Forward | Tilt shadows | 58.45 | 17.11 / 16.80 | 1.00 / 2.40 | 4.63 / 4.80 |
| Hardware | Reverse | Tilt shadows | 58.10 | 17.21 / 16.80 | 1.05 / 2.40 | 4.63 / 4.78 |
| Hardware | Reverse | Tilt shading | 59.95 | 16.68 / 16.70 | 1.11 / 2.30 | 2.79 / 2.89 |
| Hardware | Reverse | Fixed baseline | 59.95 | 16.68 / 16.70 | 1.03 / 2.10 | 2.81 / 2.90 |

Software simulation-debt means were 4.55–4.72 ms, p95 7.93–8.07 ms and maximum
13.37 ms; snapshot-age means were 0.83–0.93 ms, p95 1.20–1.30 ms and maximum
7.00 ms. Hardware debt means were 4.07–4.83 ms, p95 7.87–9.13 ms and maximum
18.13 ms; snapshot-age means were 4.26–5.90 ms, p95 8.30–12.90 ms and maximum
19.00 ms. All samples discarded zero simulation time and recorded no page errors.

On hardware, shading preserves the baseline's 59.95 FPS in both orders, with
essentially unchanged GPU duration. Shadows reduce throughput by 2.5%/3.1%
and increase mean GPU duration by 66.7%/64.8%. That repeatable cost loses the
baseline's approximately 60 FPS submission cadence. On software, shadows reduce
throughput by 32.5%/31.5%, while shading changes −1.8%/+1.5%, showing no repeatable
shading regression. The software baseline itself is below 60 FPS; no new
software threshold is imposed. Taken together, the sustained shadow cost and
lost hardware cadence justify the authorized fallback. Production keeps
gravity-responsive global shading and omits moving object-to-object shadows;
the shadow candidate remains a validation fixture.

The [retained timing artifact](https://github.com/BlinkyStitt/musical-lights-rs/actions/runs/41000657493/artifacts/12953149776)
contains `software.json`, `hardware.json`, `comparison.md` and native process
output in `commands.log`. Its archive digest is
`d9d9ba4594d70ff954824845162389c8c1cc44145f1eb2bc5e6aa46d4c1e6120`;
the software/hardware JSON digests are respectively
`b53a702a7a33f805ea7105424f6556aee4806f9fb4294815755769e6e36531d9` and
`6e7339545e2c881246755a510028d465ac0d9f8306f813510ef9d650a99069da`.
Downloaded archives, complete samples, GPU logs and coverage accounting are
also retained outside Git in `.ci/tilt-ac4/`. Both archive hashes match GitHub's
artifact metadata. Local `validation/ci.py verify` passed, the comparison command
reproduced the retained table byte-for-byte, and independent evidence checks
verified the twelve identities and 93 GPU passes. The first two attempts at
the one-off evidence checker failed on its path sorting and parenthesized-test
title parsing; correcting those checker errors produced the matching results.
The single local validation command, `bash .ci/tilt-ac4/validate.sh`, exited 0:
workflow lint, 42 tooling tests, all 197 offline harness tests, producer and
timing verification, exact GPU coverage accounting, comparison reproduction
and `git diff --check` passed. Its log is `.ci/tilt-ac4/local-validation.log`.
Native/WASM and rendered acceptance evidence above comes from the completed
checkpoint CI; this documentation-only follow-up does not claim a new local
browser or hardware measurement.

Physical-phone performance is not established by these host results. The
current automated active-gap procedure supersedes the former manual gate.
No new live-provider or
human-listening result is claimed. The CI Pages job was skipped; production
deployment and live tilt verification remain pending the authorized delivery
process.
