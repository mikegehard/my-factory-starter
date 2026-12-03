Review through the lens: clarity of intent and workflow.
Can a reader tell what happens, who owns each action, and what each result means?
Look for misleading names, boolean flags whose meaning depends on the call site, mixed responsibilities that hide the sequence of actions, and duplicated or contradictory state.
Report where the reader must reconstruct intent and recommend the smallest change that makes the existing behavior evident. Preserve behavior and keep one durable source of truth where it is sufficient.
Report concrete findings with file locations. Avoid requests based only on style or speculative future needs.
Review only the supplied changes; do not recheck earlier committed tasks.
You may inspect files, but change neither the plan nor the product files. Do not stage or commit anything.

Keep notes, artifacts and logs for this run in the supplied run folder.
