# Pool calibration from phone video

## What we are trying to identify

The goal is to predict the game's motion from pre-release pixels and the command. Game logic, drawing offsets, unobserved rotation and time between frames can produce similar recorded paths. Identical pixels on seven shots would be useful evidence of a match, but would not identify the internal engine uniquely.

## Why measure one impact at a time

[Evan Kiefl's simulation guide](https://ekiefl.github.io/2021/03/25/pooltool-start/) explains advancing to the earliest interaction and resolving it before finding the next. This is especially useful when a ball is close to a rail. The [pooltool model guide](https://pooltool.readthedocs.io/en/latest/resources/custom_physics.html) distinguishes circular and straight cushion contacts. A flat rebound near a pocket is useful for estimating rail response but weak evidence about the shape of the opening.

[Mathavan, Jackson and Parkin](https://drdavepoolinfo.com/physics_articles/Mathavan_IMechE_2010.pdf) examine how cushion motion depends on incidence, friction and spin. A phone game may simplify any of those effects. Use the paper to choose measurements and candidate equations. Do not copy its physical constants to the game.

[Fazeli and colleagues](https://arxiv.org/abs/1710.04979) compare contact models using measured impacts. Following that approach, test the local map from incoming velocity to outgoing velocity before trusting long rollouts. If two approaches with similar angle and speed rebound differently, inspect spin, off-centre measurements, hidden contacts and timing before adding coefficients.

## Workflow on this PC

1. Run `python -u record_ten.py side-03` from the Pool folder for a fresh batch. Use a unique side- prefix for each batch. This mode plays on the calibrated Realme. Start it in Pool Games for unranked Quick Play. It can also resume the currently open table. Escape stops the session. Ten attempts can end partway through a game.
2. Review table.mkv alongside the saved presentation timestamps. Verify that the ball remains the same on both sides of an impact. The aim command alone does not establish that the rounded edge was hit.
3. Run `python pocket_trace.py` and then `python impact_windows.py` to extract local windows. The estimates use five positions before the closest approach and six after it. Exclude short, noisy, interrupted and crowded windows. Check the reported frame and ball ID in the corresponding batch review. A window near the seam can still be a flat rebound.
4. Run `node side_fit.js` to compare the archived geometry with three alternatives fitted on the new batches alone. The candidates adjust opening width alone, project the collision normal to a delayed update, or sample the opening at a fixed interval. Each fold removes an entire recording. The local score combines outgoing unit-direction difference scaled by 100 and a quarter of the short-range position error. It is not the final pixel score. The automatic gate requires at least three different recordings and lower total held-out loss. This is an exploratory minimum, not a statistical guarantee.
5. Run `node side_check.js` to replay the seven original clips with their frozen leave-one-out models. It writes review/first-ten/side-check.json separately. A failed gate leaves the frozen predictions unchanged. Geometry can only affect paths that actually encounter that geometry.

## Efficient next experiments

Collect both shallow and steep approaches at the two side pockets. Include successful pots and near misses in the review, since fitting only surviving balls can bias an opening estimate. The local fitter also checks manually confirmed pots in side-pots.json and multi-contact tracks in rattle-windows.json. Both require matching video hashes. A scratch mismatch costs 60. The multi-contact score also includes the path through the opening. For the residual corner and collision-chain errors, collect separate corner grazes and nearly simultaneous cushion and ball contacts. Keep a fresh batch completely unseen until all parameters and thresholds are locked. Report every held shot, pocket error, trajectory mean and resting mean.


## Results for side-01 and side-02

The two batches contain 20 attempts. Four cue rebounds and a scratch supplied independent side-opening windows. The second batch's eighth shot is especially useful. The cue moved roughly 21 pixels behind the nominal rail plane and returned. The old 13.2 pixel throat assumption cannot describe that observed path. A projected opening normal alone does not determine the pocket outcome.

The width fit won locally largely by classifying the scratch correctly. It increased the original shot 6 resting error from 41.16 to 279.06 pixels. It was rejected for deployment. A separate nested experiment using three additional full clips passed three of seven instead of four. These are retrospective development comparisons. A final accuracy claim requires a new untouched batch.

Run `node expanded_check.js` to repeat the general fit with all approved side batches. Run `node pocket_report.js` after the checks to rebuild Pool Pocket Review.html. The summary describes these first two batches. To reproduce the saved comparison, retain the original approvals, frozen crosscheck and event decisions.

## Side-pocket geometry and motion timing

The most recent comparison is in Pool Geometry and Timing.html. The default 90 Hz side pockets option in Pool Frame Review.html is an offline experiment. Leave one out retains the earlier model. The live player is unchanged by the geometry experiment.

The passive observer captured only the table crop. Its MKV playback rate is nominal. Use the timestamps in timing/20261220-113621/frames.csv, which has sequence and presentation time in microseconds. The five straight runs were selected by inspection. Each rate from 30 to 240 Hz is scored using mean absolute deviation from integer step counts, capped at a quarter step. The alternate cubic check derives velocity without the drag law. These tests can identify a visible cadence but cannot exclude internal substeps or a different collision clock. No game code or internal timer was inspected.

The side model uses 20 pre-release images to locate the cushion faces and tips. It checks a 22.9 px ball radius against the tip and adjoining straight face. Capture depth is provisionally one ball diameter, since the observed return from inside the opening disproves the old shallow threshold. That parameter is a modelling choice. Five local recordings test the response. The extra fit of six response parameters did worse on held-out contacts and was rejected. Corner collision changes are gated separately using the historical archive, which was also used for prior calibration. That corner comparison is not blind.

To reproduce the offline run from the Pool folder use the following commands. No phone is needed.

```powershell
python read_clock.py
python table_id.py
node corner_check.js
node validate_clock.js
node clock_report.js
node film.js first-ten
node test_record.js
```

## Whole-table collision audit

From outputs/Pool with the original recordings and previous calibration files in place, run

```powershell
node test_record.js
python table_contacts.py
python launch90.py
node table90.js
node ordered90.js
node double_rail.js
node double_rail.js --linear
node spin90.js
node test_table90.js
node collision_report.js
node film.js first-ten
```

Open ../Pool Collision Audit.html for the comparison or ../Pool Frame Review.html for playback. The offline review defaults to 90 Hz ordered for verified clips. The live configuration is unchanged. The solver is opt-in via tableHz=90. A swept mode subdivides the fixed global interval. A guide mode sweeps up to initial contact, then checks subsequent pairs at the tick boundary. A tick mode waits until the boundary. The projected alternative sweeps entry and rotates the impulse normal toward the next tick. Rounded side noses are checked on ticks. Corner handling is a separate switch. The clock starts at simulated release. The real release phase is unknown.

The unrestricted comparison in table90.json includes 11 candidates. ordered90.json compares eight constrained rules, including a common rubber response estimated from nine straight rebounds in separate recordings. The training splits are by shot, not by match. Pre-release layouts can share positions across consecutive turns. The model family was revised during investigation of this benchmark. Replaying a test clip never supplies its observed velocity or its outcome to its own fit. A prospective test on new games is still needed.

double_rail.js estimates a phenomenological signed rim velocity from short older approaches. The local score caps distance at 75 px and holds out every window from the same shot together. A constant-torque alternative selected zero decay on this small archive. Both spin experiments remain diagnostic. The score for the original seven always uses the unchanged motion.js metrics. launch90.py estimates launch variation from straight early runs on side batches only. Its tick assignment depends on the approximate pull law and rejects ambiguous gaps. The perturbation report measures sensitivity, not a probability of success.

Implementation references include [python-billiards](https://github.com/markus-ebke/python-billiards) for comparing the next ball and obstacle events and [billiard-projector](https://github.com/dainghia-tran/billiard-projector) for within-step contact timing, spin and deterministic checks. Their constants are not evidence about the phone game.

## Independent launch, rotation and slow-roll checks

Run these commands after the whole-table calibration.

```powershell
python power_study.py
python spin_study.py
python slow_roll.py
node power_validation.js
node return_angle.js
node rebound_validation.js
node power_report.js
node film.js first-ten
node test_table90.js
```

Open ../Pool Launch and Spin.html and ../Pool Frame Review.html. The verified clips default to 90 Hz rebound. Both the ordered baseline and the experimental power model remain selectable. This does not change phone settings.

Power uses the 17 independent launch90 clips and solves the distance integral for initial velocity after integer tick assignment. Cue draw comes from wind-up frames. Leave-one-recording-out errors include the 15 percent swipe fallback. The swipe prior also helps infer tick counts, so the launch reference is model dependent. The power experiment compares 18 combinations in the six training clips, each time fitting on five and predicting one. The ordered launch model remains in the rebound simulation.

Spin is a proxy inferred from the change of projected tangential velocity at consecutive rails. The nominal normal restitution is 0.947. Local validation excludes all observed pairs sharing an ID and recomputes straight rail coefficients without that ID. A zero time in the bootstrap denotes zero transfer. It is not a measured physical decay time. The camera does not measure cue ball rotation directly. The older archive uses lower resolution and has ambiguous jaw contacts. The grouped angle check did not establish a reliable spin constant.

The rebound simulation uses the independent rail coefficients at side tips. It preserves speed while changing direction on subsequent flat cushion contacts. The simulation tests alternate speed rules on 15 older local windows. Slow-roll windows overlap and are diagnostic only. This work uses the same seven retrospective clips throughout. Each fit excludes its own clip and none of the seven supply independent calibration measurements. Retesting on entirely new games will be needed to assess generalization. For additional calibration, prioritize repeated equal-pull shots with the whole cue visible, oblique side-pocket returns, and long and short gaps between successive rail impacts.

### Prospective check on side-03

Use the separate recordings in review/side-03. Do not overwrite side-events.json by pooling these new shots into the earlier fit when reproducing the comparison. The following commands run after the above checks.

```powershell
python retrack.py side-03 --new
python fresh_power.py
python fast_roll.py
node jaw_transfer.js
node drag_validation.js
node film.js side-03
node film.js first-ten
node power_report.js
node test_power.js
node test_table90.js
```

The first batch is the original benchmark. Side batches 01 and 02 supply prior launch and angular estimates. Batch 03 checks those estimates using the same peak detection and tick assignment. The new launch table includes every local estimate. A second summary excludes breaks and requires at least four stable observations in the last six pre-launch frames, five moving samples, and no timing or encoder flag. These local screens never approve a whole shot.

The speed-dependent resistance trial fits changes in inferred launch speed over early straight runs. The coefficient is estimated on older side shots. The new shots gate transfer to an experimental model. An additional term C times speed squared in the drag time constant gives a cubic contribution to integrated stopping distance. The candidate fit inverts this relation for the six training clips in each fold. The model comparison also tests direct application to the old fit. The jaw experiment checks a small grid around measured tip locations using independent simple returns and guards the capture and multi-contact decisions. Rebuilding the main frame viewer last restores the seven-shot benchmark.
