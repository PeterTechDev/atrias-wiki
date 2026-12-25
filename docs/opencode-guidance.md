# Guided implementation with OpenCode

From the repository root, use `opencode run --agent wiki-implement "…"` for a small source change with known target files. Supply the following information in the request.

1. Name the files to change and the behavior to preserve.
2. Specify the acceptance checks, including one counterexample and any repository test constraints.
3. For a large file, give exact read offsets and limits. Include the import area and each edit site.
4. Give a concrete implementation hint when the codebase already has a suitable helper.

For example, when selecting a portrait, ask for the first image from the validated gallery, even if a video appears first. Suggest `find` with an image predicate. Ask the caller to use the optional image URL and preserve existing sorting and metadata.

The profile inherits the configured model. Its tools can read and change source files, but cannot run a shell. Run the relevant tests separately and give any failures to a fresh correction session. If the task needs discovery, more than ten steps, or changes outside `src/`, use a different profile. The agent's final response does not certify a passing build.
