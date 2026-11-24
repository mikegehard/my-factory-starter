#!/usr/bin/env bash
set -euo pipefail

# Like pi, consume piped input before processing the prompt.
cat > /dev/null

printf '%s\n' "${0##*/}" >> "$AGENT_CALLS"
printf '%s\n' "$@" > "$AGENT_PROMPT"
if [[ -n "${AGENT_CHAT:-}" ]]; then printf '%s\n' "$AGENT_CHAT"; fi
if [[ "${PROSE_ONLY:-}" == yes ]]; then printf '%s\n' "I did some work but have no JSON result."; exit 0; fi
plan=.factory/plan.md

if [[ "${PROSE_PLAN:-}" == yes ]]; then
    mkdir -p .factory
    if [[ ! -f "$plan" ]]; then
        printf '%s\n' 'Tasks alpha and beta are waiting.' > "$plan"
        printf '%s\n' '{"complete": false}'
    elif grep -q '^Tasks alpha' "$plan"; then
        printf '%s\n' 'Work for alpha' > alpha.txt
        printf '%s\n' 'Alpha is finished; beta is waiting.' > "$plan"
        printf '%s\n' '{"complete": false, "task": "alpha"}'
    elif grep -q '^Alpha is finished' "$plan"; then
        printf '%s\n' 'Work for beta' > beta.txt
        printf '%s\n' 'Both alpha and beta are finished.' > "$plan"
        printf '%s\n' '{"complete": false, "task": "beta"}'
    else
        printf '%s\n' 'Both alpha and beta are finished. Nothing remains.' > "$plan"
        printf '%s\n' '{"complete": true}'
    fi
    exit 0
fi

if [[ ! -f "$plan" ]]; then
    mkdir -p .factory
    printf '%s\n' '- [ ] alpha' '- [ ] beta' > "$plan"
    printf '%s\n' '{"complete": false}'
else
    task=$(sed -n 's/^- \[ \] //p' "$plan" | head -n 1)
    if [[ -z "$task" ]]; then
        if [[ "${FINAL_UPDATE:-}" == yes ]]; then sed -i 's/[[:blank:]]*$//; s/$/ /' "$plan"; fi
        printf '%s\n' '{"complete": true}'
    else
        printf '%s\n' "Work for $task" > "${PRODUCT_FILE:-$task.txt}"
        sed -i "0,/^- \[ \] $task$/s//- [x] $task/" "$plan"
        printf '{"complete": false, "task": "%s"}\n' "$task"
    fi
fi
