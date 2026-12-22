# Pool player

## Live 10-pixel calibration

Run **Pool Calibrate.cmd** from a visible table or the Pool Games lobby. It plays unranked Quick Play after the current match and can keep joining games indefinitely while the target remains unmet. Press Esc to stop at any point. Keep the phone connected and unlocked. Losing focus, USB, the table or a recognised result screen can also stop the run. Esc does not cancel an active match.

**Pool Accuracy.html** refreshes every 15 seconds. The stopping target requires both mean final position error and mean timed path error below 10 native phone pixels across the latest 20 complete non-break shots with one rolling revision. A pass is saved through the end of the match. The older cue-only blocks are diagnostics. Repeated testing can produce a lucky window.

The player stores the measured layout, aiming data and frozen settings before release. It matches detections using colour and recent motion independently of predictions. IDs index the starting layout within a shot. The scorer reconstructs predictions from the frozen model and estimates launch time from the first moving cue samples. Positions are interpolated at phone timestamps. Contacts and rebound locations are estimates between video frames. Velocity and deceleration are finite differences. Parameter sensitivity is a one-at-a-time perturbation, not proof of cause.

The score averages moving samples per ball, then balls per shot, then shots. Stationary balls cannot dilute errors. Incorrectly predicted motion over 7 pixels counts at rest. Correct pockets have no final coordinate. A wrong pocket or missing pot costs 1,500 pixels and blocks a pass. Unresolved tracks and sparse moving paths prevent a complete score. Reliable portions can still train. A missing cue endpoint, uncertain reward or undetected movement excludes the shot from the benchmark.

Every 20 eligible cue observations the rolling challenger trains on up to 36 recent shots. Its objective includes timed positions, speed, deceleration, event location and timing, endpoint and pot discrepancies. Each cushion gets a separate rebound parameter after three shots showing that wall. Promotion needs at least 12 paired unseen shots, at least 8 tracked pairs when available, over 3% lower combined loss, no increase in pocket errors, no loss in pot agreement, and at most 5% worse cue mean. The phone uses the active rolling model for half its non-break simulations, alongside the separate phone planner. Avoid running fit_roll.js or challenger.js during calibration.

Camera measurements stay local. The measurements folder retains up to 50 pairs of cropped table images for diagnostics. The shot history, pre-shot predictions and calibration state are retained across launches.

### Contact-circle experiment

For direct shots the player measures the white aiming circle before releasing the cue. It fits a circle to the bright rim, rejects uncertain fits and stores the result in the shot log. The Circle column only reports cases with a measured contact. The experimental PC replay uses that centre to estimate the contact direction. Manual edits discard that observation because it is specific to the original aim. Shots without a ring still count in the main benchmark when the final cue and reward can be read.

Use the same-shot comparison on Pool Accuracy.html to compare each method against the active model on identical shots. Pool Table.html also offers the current challenger and a contact replay preset. These are diagnostic options. The fixed 20-shot check applies to the active model. The player can reposition its aim to uncover a hidden cue ball and waits for normal turn, table and contact checks before releasing a shot.

## PC practice table

Double-click **Pool Table.cmd** in the outputs folder to rebuild from the latest saved phone recordings and open the table. The launcher needs Node.js. **Pool Table.html** works by itself in a desktop browser, even on another PC. It contains a snapshot of the calibration and recorded positions. No network connection, ADB or phone is needed.

- Start with a rack or choose a drill or recorded shot. Click the cloth to set direction. Tune with the arrow keys in 0.05° increments. Set power and click on the spin pad for draw, follow or side spin. Select Take shot or press Space.
- Choose Move balls to drag, place or remove balls. Clear objects leaves just the cue. Save layout stores one custom position in this browser. Done moving returns to aim mode.
- AI aim proposes a shot. Watch AI plays both sides until the eight ball falls or 70 turns pass. The practice rules assign groups on a successful first pot and give automatic cue placement after fouls. The trainer uses random legal placements. This is an approximation of the phone rules.
- In recorded layouts, gold dots and the gold ring mark measured positions. Dotted white and blue lines show predicted paths. The error under the model selector averages all complete non-break recordings, with a scratch penalty of 1,500 pixels. Some shots were used for fitting, so this is a replay diagnostic. The individual shot error shows the difference from the original endpoint, including when you change aim or power.
- Phone calibration uses the saved model. Fine collision timing splits steps at predicted impacts and reduces spin over travel time. It shares the calibrated coefficients. Original physics uses initial defaults. Pocket mouths, spin and elapsed playback time are approximate.
- Run games launches up to four CPU workers using the model selected when the batch starts. Completed chunks improve the power preferences used by AI aim and Watch AI. Stop ends the remaining work. Progress is kept in local browser storage for this file, subject to browser settings. Reopening the file elsewhere may start with a separate copy. These simulations never change the phone player's log or model.

### Rolling drag model

The PC table defaults to Rolling drag when roll-fit.json is present. It models constant deceleration at high speed, then a gradual slowdown proportional to velocity. The phone player still uses its independently validated coefficients. The PC comparison reports Euclidean cue endpoint error in native phone pixels. A predicted scratch with a visible final cue scores 1,500 px. Only confirmed non-break recordings with a visible cue endpoint enter this benchmark.

Run node fit_roll.js in the Pool directory to reproduce the fit using the first 27 usable shots. Six worker searches vary rolling resistance, shot power response, ball and rail interactions, pocket tolerance and angular bias. The winner is selected on those training shots with small aim perturbations. Later shots are used only for evaluation. This split is fixed to keep comparisons reproducible. The results are in roll-fit.json. Reopen Pool Table.cmd to refresh the desktop snapshot.

New phone captures record rim-based centre estimates before and after the shot alongside the original detections. Ambiguous rims retain the original position. These estimates are used for desktop replay and future desktop calibration. The original measurements remain in the phone player log.

## Automatic calibration

Start **Pool Auto.cmd** with a table visible. For a series, **Pool Quick Play.cmd** starts from a visible table or Pool → Games and attempts up to three unranked 8-ball Quick Play matches. Keep the calibrated Realme connected and unlocked. Press Esc to stop local play. This does not cancel a queued match or pause the game clock.

The phone player runs 36 variations for each of up to 36 plans. It uses predicted first contact, pots, scratches premature eight-ball pots and fouls to rank them. It checks follow-up opportunities after pots and opponent opportunities after misses. One in four trials uses the previous successful calibration, or defaults. Run node compare_live.js in this folder for a paired simulation test using recorded boards and 80 new perturbations per position. This benchmark uses the current model and does not measure phone win rate. After release it samples the cue path, then records the settled balls and group progress. Breaks, missing cue endpoints, unconfirmed motion and uncertain rewards are excluded from physics fitting. An unreliable path is dropped independently.

After at least six usable shots, live.js fits a candidate on up to 32 recent examples. It checks 240 settings with three aim variations. It freezes the candidate for six subsequent usable shots. Promotion requires more than 3% lower mean cue endpoint error, lower combined loss and at least as many correct pot predictions. The loss includes capped endpoint error, pot disagreement and distance from observed points to the simulated trajectory. Pot labels measure group progress and can be wrong. Six examples give a noisy estimate.

Keep shots.jsonl and live-physics.json together. The next launch resumes saved progress. Open **Pool Physics.html** and refresh after shots to see predictions from the current model, measured endpoints and available paths. Historical replays use the current fit. The original prediction at shot time is stored in the attempt log under physics.

## Offline simulation

Open **Pool Lab.html** in the outputs folder to replay the latest experiment. Select a shot and drag the timeline to compare the simulated paths with the measured cue endpoint. **Pool Simulate.cmd** runs the physics checks, refits using shots.jsonl, trains on another batch of simulated games, evaluates the planner and rebuilds the viewer. Run one instance at a time. This uses Node.js on the CPU and sends no phone input. The phone uses a separate calibration based exclusively on real shots.

The simulator advances balls by up to five pixels per step. It approximates rolling resistance, equal-mass collisions, rail rebounds, pocket mouths and optional spin impulses. Spin is uncalibrated. The screen reader supplies positions, not exact trajectories. The optimizer searches 1,800 physics settings and minimizes capped endpoint error plus a pot mismatch penalty with small aim perturbations. The oldest 70% of complete ordinary shots, rounded down, are used for fitting. Newer shots and breaks are checked separately. The holdout can change as new shots arrive. The outcome label measures group progress, so a different ball falling can make a correct target prediction look wrong.

Up to four CPU workers each run 1,000 self-play games. The planner tries alternative powers under perturbed physics, compares scratches, fouls, pots and the ease of a subsequent shot, and accumulates mean simulated rewards for shot categories and power offsets. The first comparison uses geometric selection alone as the opponent. The second runs the same search on both sides, with the learned preferences enabled only on the tested side. Each worker tests 100 games per opponent with alternating breaks. This is a small table of learned preferences, not a neural network.

The training environment uses simplified 8-ball rules. Fouls give random legal cue placement, scoring on the break can assign groups, early black loses and a game still in progress at 70 turns counts as a draw. It does not model every Plato house rule, cushion jaw, or input error. A simulation win rate is not a prediction of phone win rate.

The files sim-policy.json, sim-run.json and calibration.json contain the accumulated preferences, most recent run statistics and replay data. The simulator does not overwrite the phone log or Connect 5 checkpoints.

## Phone controls

Open an 8-ball match in Plato on the calibrated Realme, keep the app visible and run **Pool Auto.cmd**. The console displays the chosen target, aim point, pocket, power and result. Press **Esc** on the PC to stop. A shot already released cannot be cancelled. Keep the phone still and avoid manual input while the player is active.

The player watches for your turn and the power bar. It checks the table twice, taps the calculated aim point, checks the visible guideline and swipes the power bar. It waits up to three minutes between turns and runs for up to 40 shots. It does not join new matches. The local dependencies are the AndroidEngine folder, Python with NumPy, OpenCV in work/pooldeps, Node.js, FFmpeg and USB ADB.

## What it learns

The planner checks straight paths through the expected cue-ball contact point to each pocket. It penalizes difficult cuts and distance. With no clear pot, it can attempt direct contact. When direct contact is blocked it can try a one-rail kick using the learned cushion response. It does not plan spin or object-ball banks.

The player appends attempts and results to shots.jsonl with the observed ball positions. Each decision reads past outcomes and estimates success for each power offset within a shot category. The planner uses these rates alongside geometry. A reward of 1 indicates an apparent pot for your group, 0 a miss, and null an unverified outcome. Unverified results are excluded from power estimates. Some initial test records have a verified field for corrections made from visible game feedback.

This is an experimental reader. Ball artwork, overlapping guides, animations, scratches and end screens can cause errors. The last ball, a blocked shot or a changed layout may require manual intervention. Watch the first few games. The script does not use the Connect 5 neural trainer.







## Overnight mode

Use **Pool Overnight.cmd** with the unlocked Realme connected by USB and Plato open on a Pool table or the Pool Games lobby. Press Esc to stop both processes. Windows can turn off the display while the temporary request prevents idle sleep. Keep the PC plugged in and lid open. The phone adds USB to its stay-awake setting through a short-lived ADB shell lease. The shell attempts to restore its previous setting on exit or heartbeat timeout.

The supervisor checks the phone every few seconds and starts a fresh calibration worker if it exits before the goal. After four minutes without a worker heartbeat the supervisor replaces that worker. Five starts in 15 minutes trigger a cooldown. A verified notification panel over Plato can be collapsed, with no notification taps. A lost USB connection can recover for up to 15 minutes. A locked phone, unrecognised foreground app or persistent panel can stop recovery after three minutes. The supervisor never unlocks the device. It can reopen Plato after process loss on a recognised launcher, but cannot navigate arbitrary dialogs or a changed lobby.

Check overnight.log for recovery events and overnight-player.log for moves. Completed shots and training state are shared with normal calibration.

## Offline physics study

Pool Physics Audit.html compares four candidates with the pre-test revision 4 reference. The data are the first 224 non-break recordings with tracks. The first 168 form the training set and the following 56 form the comparison set. The 40 complete test shots supply endpoint and path means. All 56 contribute usable observations to combined loss. Never treat a player reward as proof that a particular target entered a pocket.

From this directory run python fit_drag.py, node reconstruct.js, node audit.js, node test_league.js, node audit_report.js and node desktop.js in order to reproduce. No phone is needed. node test_cycle.js uses temporary copies to exercise a full 20-shot comparison. The simulator opens on Cushions. Recorded ball numbers and exact colours are unknown. Practice layouts retain numbers.

Pool Overnight.cmd and Pool Calibrate.cmd enable four candidates on the next launch. Each batch freezes predictions before release for the next 20 observations. The search compares actual simulation signatures against the champion and every selected candidate. At least three training predictions must differ by two pixels or a pocket outcome, and capped mean separation must be at least two pixels. The search can return fewer than four candidates when diversity is insufficient. Promotions require 12 shared unseen observations, eight paired motion scores, over 3% lower combined loss, no extra pocket errors, no loss of target pot agreement and at most 5% worse mean cue endpoint error. The best qualifying combined loss wins. Offline results do not directly replace the active phone model.

## Video-first review and training

Open Pool Frame Review.html. The first ten real phone shots are stored in Pool/review/first-ten. Keep the review directory with the page. Select a shot and click Launch, then step with the arrow keys. Click a ball to follow its track ID. The centre markers and recent paths can be toggled. Leave one out excludes this shot from the fit across the reviewed clips. Shared fit uses all accepted clips. Backtrack also adjusts small launch parameters for that particular shot. These last two are hindsight diagnostics and cannot establish predictive accuracy.

Pool Record 10.cmd starts a new batch with a timestamped folder and records at most ten attempts across unranked games. The player stops after shot ten even if the match is unfinished. Press Esc to interrupt. If needed, resume with the original folder name as the launcher's first argument. Incomplete attempts count against the limit. The older phone modes use their own automatic training, with no video review. This recorder does not append to shots.jsonl or update either champion.

Each table.mkv contains an 880 by 1650 RGB lossless encode of the cropped, decoded phone feed. The incoming phone stream itself uses H.264 compression. The MKV has a nominal 30 fps rate. Use frames.csv for actual timestamp intervals. The first reference frame of the early clips can precede the continuous stream. Analysis runs on decoded video, not JPEG previews. There is no audio. Aim overlays, unseen motion between frames and colour ambiguity still limit precision.

From the Pool folder run python retrack.py BATCH --decode and node film.js BATCH to reconstruct and display the tracks. Pool Reanalyse 10.cmd does this for first-ten. Scores are heuristic flags. A score of 100 alone never approves a shot. Confirm the full track and end state visually first. Use node approve.js BATCH SHOT_NUMBER "review note" TRACK_ID=POCKET for a confirmed pocket. Omit the mapping for no pocket. Additional mappings may follow. Pockets are numbered 0,1 at the top, 2,3 in the middle and 4,5 at the bottom, left to right. Use hold instead of the note to remove an approval. Any unresolved hard flag or changed digest blocks the clip.

Run node backtrack.js BATCH, node crosscheck.js BATCH and node film.js BATCH to rebuild the isolated models and the comparison. The first-ten batch contains three holds (1, 2, 7) and seven reviewed shots. No fit is promoted to the phone. The original pocket model remains available for comparison. The rounded-jaw preset is a screen-derived approximation, with parameters in jaws-fit.json. Shot 178 from the earlier historical comparison is still a known mismatch.


## Retrospective prediction audit

From the Pool folder run the commands below to rerun the seven leave-one-out comparisons. The frozen archive geometry comes from 97 approaches in 224 older attempts. To regenerate it, run `node cushion.js` before the comparisons. The separate `python secondary.py` diagnostic estimates effective delay from 40 secondary impacts. The 8.18 ms median is an approximation based on extrapolating directions. It does not establish the game's internal time step.

```powershell
node crosscheck.js first-ten
node test_record.js
node replay_audit.js
node film.js first-ten
```

Each prediction uses the reviewed initial layout, opening guide and a stationary cue pullback when visible before release. If the cue tip leaves the video crop, the requested swipe is used instead. These predictions are available after the wind-up. The live player still has to plan before that information exists. Measured ball motion supplies scoring timestamps and ground truth for a held clip. It supplies no speed or fitted parameters for its own prediction.

The outer comparison excludes one clip. Within the six remaining clips each candidate is judged by fitting on five and predicting the sixth. The winner is refit on six. The candidates share a collision model. They differ in whether they reuse archive drag, estimate rolling resistance from the videos, adjust launch and stopping, or also adjust the common cushion response. Inspection of the seven replays informed development. A new locked batch would be needed for a blind accuracy estimate.

The leave-one-out dropdown shows the new result first. Previous leave one out preserves the earlier baseline. Each shot must average below 10 native pixels at rest and over moving samples with no pocket errors. A correct pot has no resting position. An incorrect pot adds 1500 pixels to the endpoint errors. Per-ball errors can exceed the shot mean. See review/first-ten/audit.json for contacts, per-ball errors and independent perturbations of the initial target x by half a pixel. These perturbations test sensitivity only and never select the prediction.
