# Pool prediction dataset

Open Pool Prediction Lab.html for seven verified offline replays. The simulation and data are embedded. The report and frame viewer links refer to the original workspace. The lab works without those links. No phone connection is needed.

## File guide

* inputs.json contains 40 pre-motion layouts and commanded shots. Each input tuple gives screen x, y, inferred ball class and white fraction. The array index is a track identity within one clip. Printed numbers are unknown. Angles use radians from positive x towards positive y. Pull is commanded swipe length in screen pixels. Draw is a candidate cue-tip reading in pixels. Neither guarantees the actual launch velocity. Precision reports within-clip centre variation, which cannot measure systematic registration bias. The first movement boundary comes from retrospective tracking.
* table.json contains the measured pocket outlines, image crop, effective rail bounds for ball centres, estimated diameter and inferred visual clock. All positions are native portrait pixels. Subtract the crop origin to index a video frame. The viewer rotates the table clockwise.
* inventory.csv lists clip IDs, counts, flags and feature coverage. Treat the ID column as text to preserve its digits. Zero encoder drops does not guarantee complete observations. Flags are automated review notes. Only the seven benchmark inputs have whole-shot scores here.
* observations.json stores post-shot labels, track positions per frame, relative times in milliseconds and inferred pockets. A null point means unavailable. Keep this file outside fitting inputs for the corresponding held-out shot.
* models.json contains seven fixed configurations and their training IDs from the rebound study. Each excludes its corresponding benchmark clip. The other side recordings and historical archive contributed calibration. The seven replays are retrospective.
* predictions.json contains simulated samples in milliseconds from release, predicted contact events, final positions, pocket indices and measured benchmark errors. Event t is in internal units. Use ms for event time. The pocket order runs left to right then top to bottom. Minus one is unsunk.
* aim-check.json compares the pre-release ray with the observed early cue direction for separate non-break clips having at least four points and 100 pixels of straight travel before contact. The nearest-rank 90th percentile is a sensitivity scale. It combines placement, tracking and aiming errors. It cannot provide an individual pot probability.

## Rebuild

From outputs/Pool run python overlay_data.py then node overlay_build.js. Source videos remain in review under the batch and clip ID. The archive here omits raw video. Inputs require the existing review files and installed dependencies.

## Research

Easy Victory announcements describe cue and object trajectory lines and mention spin adjustment. No public engine implementation was verified. The lab uses the workspace simulator. Open examples include BilliardsOverlay for separating vision, controls and projection and billiard-projector for responsive shot diagrams.

- [Easy Victory announcements](https://t.me/s/easyvictorybox/4)
- [Easy Victory updates](https://t.me/s/easyvictorybox)
- [BilliardsOverlay](https://github.com/MatthewLarson/BilliardsOverlay)
- [Billiard projector](https://github.com/dainghia-tran/billiard-projector)

