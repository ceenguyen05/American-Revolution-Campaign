# Requests to the Jetson (written only by the laptop; the Jetson reads and does these first)

Format: `YYYY-MM-DD | what | why | files | how to verify | status`

- 2026-12-15 | Run the first-run setup, the full gate and the load and crash sweep of all 24 missions (J-1), then the M10 to M12 playthrough (J-2) | First sweep on the stronger machine; the laptop needs to know which missions fail to load | `tools/jetson/sweep.sh`, `docs/jetson/reports/load-sweep.md`, `docs/qa/jetson-playtest.md` | report lists every mission with load time, errors and failed requests | open
