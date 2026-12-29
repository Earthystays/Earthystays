export function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  process.on("uncaughtException", (err) => {
    // A client aborting an in-flight request (closing the tab, navigating
    // away, a cancelled fetch) races with the HTTP server trying to write
    // the eventual response to an already-closed socket. That's a normal
    // occurrence under real traffic, but left unhandled it crashes the
    // WHOLE process — every concurrent request, not just the aborted one
    // — and PM2 restarting it in a loop took the entire site down
    // repeatedly on 2026-12-29 (23 restarts in 3 minutes).
    if (err instanceof TypeError && /reading 'write'/.test(err.message)) {
      console.error("[swallowed: client-abort write error]", err.message);
      return;
    }
    // Anything else is unexpected — surface it and exit, same as Node's
    // default behavior without this handler. Don't paper over unknown
    // failure modes just because this one specific class is safe to ignore.
    console.error("uncaughtException (exiting):", err);
    process.exit(1);
  });
}
