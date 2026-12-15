# assets-src

Raw source art (`.blend`, 4K textures, raw audio). Everything here is gitignored except this README and `pipelines/` (scripts). Only compressed runtime assets (meshopt `.glb`, KTX2) go in `public/` or the Blob mission packs.

The art source lives on the laptop only and never goes through git (see `docs/WORKFLOW.md`). The Jetson gets large files, such as the High-tier `blob-packs`, through `tools/sync/jetson-send.ps1`.
