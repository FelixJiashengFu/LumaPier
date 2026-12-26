# Worker Orchestrator 0.12.0

The server directory, icon and MIT license come from [FelixJiashengFu/worker-orchestrator](https://github.com/FelixJiashengFu/worker-orchestrator/tree/abc23a86f32d5e671a38a78483743b14ff48767f). The original math and panel asset notices remain in their subdirectories.

LumaPier adds two private stdio requests in server/main.ts. The snapshot method uses an optional enriched projection in server/harness.ts for recent runs, dependencies, usage and session matching. The private snapshot can also subscribe to coalesced, payload-free `lumapier/changed` notifications from the local scheduler. Hub clients continue to poll. The analysis method delegates to the paired table reader. The 23 MCP definitions, Git operations, review policies and bundled kernels remain upstream implementations.

Snapshots use in-memory progress for runs this process is executing or waiting to save. They read finished and externally owned runs from disk so another host's retries and cleanup appear on the next refresh.

When updating, compare the server directory against the pinned revision, preserve these additions and all notices, update this record, and run the engine, HTTP and desktop tests. A standalone MCP client can use the same entry point with Deno. A configured Hub must be compatible with this version.
