# Chart Genie testing and monitoring

Use the public parser checkout for changes. Run the affected parser tests and
targeted dashboard browser group locally, then push the regenerated parser
and lock together in the dashboard. Keep public CI independent of private inputs.

Use background monitoring by default. Leave the full browser, stress and parity
checks on GitHub. Record the revision and run links once. Use one bounded
Codex follow-up for the related parser and dashboard changes. Report failures
with links and confirm the deployed hash and live checks before reporting
success. Avoid waiting in chat unless requested. Close the follow-up on a
terminal result or report a stalled release after six hours.
