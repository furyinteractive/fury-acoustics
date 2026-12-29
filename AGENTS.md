# Working on Fury Acoustics

Use Node 22.14 or later from the repository root. No dependencies are required.
The browser and CLI share the synth, car settings, mix and loop exporter.
Keep sound design in cars/<id>/preset.json unless the user asks for DSP work.
Preserve the factory Audi and upstream presets. Avoid changing other agents' cars.

## Build a car

1. Establish the model year, engine variant, exhaust, modifications and intended listening position. Cite reliable specifications in research.md and distinguish verified details from assumptions. Use authorized reference audio. Keep local recordings under references/ and out of Git.
2. Run `node cli/sound.js presets`. Match layout, firing order, aspiration and displacement before pursuing tone. Use `node cli/sound.js create my-car --base nissan-skyline-r34` once. Existing folders are protected.
3. Edit the generated name and complete params snapshot. Keep base as provenance. Use `node cli/sound.js parameters` for JSON with UI labels, choices, units, bounds and hints where available. Preserve numeric, boolean and string types. Changing the layout string alone does not update the cylinders, firing order, banks or intervals. Check those together. A calibrated exhaust.profile belongs to its original engine.
4. Tune idle and redline, then engine geometry, headers, exhaust, induction and gearbox. Compare the engine note before adding bangs or raising levels. Listener and room controls affect live monitoring. Exported game audio is dry.
5. Run `node cli/sound.js validate my-car` and `node cli/sound.js preview my-car`. Listen to the WAVs, especially the lift, return to power and shifts. Compare at matched loudness. Check levels.json for peaks above 1 before soft clipping. Keep listening notes and trade-offs in research.md. If listening is unavailable say so.
6. Share the showcase and describe what still needs work. Use `node cli/sound.js export my-car --target fury` for a requested local pack. Verify the manifest, loop seams, valve and pop effects. Never invent asset IDs. Uploading audio, publishing, editing Fury Chassis, committing or pushing requires a separate user request.

## Engineering

Run `npm test` after source changes. Check the existing browser ZIP path as well as the CLI when editing js/export.js. Keep browser code independent of Node APIs. Keep generated WAVs, exports and private references out of commits. The Git remote origin is Fury Acoustics and upstream is Engine Sound Synth.
