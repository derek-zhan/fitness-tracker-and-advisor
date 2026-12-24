## Imported Claude Cowork project instructions

Keep track of my progress from my google sheet and F45 workout emails

## GitHub workflow

- Never commit changes directly to `main`.
- Create a dedicated branch for each change.
- Commit and push every completed change, then open a GitHub pull request.
- Keep unrelated changes in separate pull requests.

## Sites publishing workflow

- For every Site change, validate it and show the local test Site before merging its pull request.
- Wait for the user's explicit approval after they review the test Site before merging or publishing.
- Treat a Site change as complete only after its pull request is merged into `main` and that exact merged commit is successfully deployed with the Sites publishing workflow.
- After merging, synchronize the local `main` branch, run the production build, push the exact merged source to the Site repository, package the validated build, save a Site version, and deploy it to the Site's existing audience.
- Wait for the deployment to succeed and report the live Site URL. Do not stop after the GitHub merge or assume GitHub automatically deploys Sites.
- After a successful merge and Site deployment, delete the completed feature branch locally and remotely.
- Skip deployment only when the user explicitly asks to keep the change local, leave it unmerged, or not publish it.

## Efficient modification workflow

- Finish and batch the requested modifications before running the full workflow. During implementation, inspect only the relevant files and use focused checks when needed; do not repeatedly run full builds, broad tests, or preview setup for each small edit.
- Once the requested changes are complete, run targeted validation, automatically start the local sample-data preview, and deliver its URL or screenshot for review. Use npm run dev (standalone Vite) for UI previews; for mobile changes use the iPhone 17 Pro viewport (?device=iphone17pro). Do not initialize Cloudflare or run a production build just to preview. If the preview cannot start, disclose the failure instead of presenting a mockup as a verified result. After explicit approval, run the full merge/build/publish workflow once for the finalized change set. Preserve the existing approval and release requirements.

- Minimize usage for every change: reuse the current checkout and dependencies; inspect only the relevant selectors, functions, and tests (bounded search output, not entire source files or logs). Use shell scripts to apply and verify focused diffs without pasting file contents into the conversation. Reuse an active preview with hot reload; validate the final changed screens once, not after every small edit. Keep progress and final summaries concise. Escalate to broad checks only when the scope or a failure warrants them.
