#!/bin/bash
# Print the readme.txt changelog entries for a version.
set -euo pipefail

notes=$(awk -v heading="== $1 ==" '
	$0 == heading { found = 1; next }
	found && /^==/ { exit }
	found
' "$(dirname "$0")/../readme.txt")

if ! grep -q '[^[:space:]]' <<< "$notes"; then
	echo "No changelog entries for $1 in readme.txt." >&2
	exit 1
fi

echo "$notes"
