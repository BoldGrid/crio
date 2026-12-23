#!/bin/bash
# Check that a theme zip has the required files and no development files.
set -euo pipefail

files=$(unzip -Z1 "$1")
nonempty=$(unzip -l "$1" | awk '$1 > 0 { print $4 }')
btf=crio/inc/boldgrid-theme-framework

for file in \
	crio/style.css crio/readme.txt crio/functions.php crio/class-crio-eol-notice.php \
	crio/css/buttons.css crio/css/color-palettes.min.css crio/languages/crio.pot \
	$btf/boldgrid-theme-framework.php \
	$btf/assets/js/front-end.min.js $btf/assets/js/customizer/base-controls.min.js \
	$btf/assets/css/boldgrid-theme-framework.min.css $btf/assets/css/bootstrap/bootstrap.min.css \
	$btf/assets/json/patterns.json \
	$btf/includes/kirki/kirki.php $btf/includes/scssphp/scss.inc.php \
	$btf/includes/partials/hover-colors-only.php \
	$btf/includes/tgm/class-tgm-plugin-activation.php
do
	if ! grep -qxF "$file" <<< "$nonempty"; then
		echo "Missing from $1, or empty: $file" >&2
		exit 1
	fi
done

if grep -E '(^|/)(node_modules|\.git|\.github|\.env[^/]*|package\.json|yarn\.lock)(/|$)|\.map$|\.log$' <<< "$files"; then
	echo "Development files found in $1." >&2
	exit 1
fi

echo "$1 is ok: $(grep -vc '/$' <<< "$files") files."
