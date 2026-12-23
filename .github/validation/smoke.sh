#!/bin/bash
# TEMPORARY. Run the published 2.22.14 and the new build in WordPress, and compare what the browser renders.
set -euo pipefail
root=$PWD
mkdir -p smoke
curl -fsSL -o 2.22.14.zip https://github.com/BoldGrid/crio/releases/download/2.22.14/crio.zip
sudo systemctl start mysql
password=$(openssl rand -hex 12)
echo "::add-mask::$password"

for build in old new; do
	zip=$root/crio.zip
	[ $build = old ] && zip=$root/2.22.14.zip
	site=$RUNNER_TEMP/$build
	mkdir "$site"
	cd "$site"
	wp core download --quiet
	wp config create --dbname=wp_$build --dbuser=root --dbpass=root --dbhost=127.0.0.1 --quiet --extra-php <<-'P'
		define( 'WP_DEBUG', true );
		define( 'WP_DEBUG_LOG', true );
		define( 'WP_DEBUG_DISPLAY', false );
		define( 'DISABLE_WP_CRON', true );
	P
	wp db create --quiet
	wp core install --url=http://127.0.0.1:8080 --title=Test --admin_user=admin --admin_password="$password" --admin_email=admin@example.com --skip-email --quiet
	wp theme install "$zip" --activate
	wp menu create Main --quiet
	wp menu item add-custom Main Home http://127.0.0.1:8080/ --quiet
	wp menu item add-post Main 2 --quiet
	wp menu location assign Main main || wp menu location list
	wp post create --post_type=page --post_status=publish --post_title=Elements --post_name=elements --quiet \
		--post_content='<h2>Heading</h2><p>Text <a href="#">link</a></p><p><a class="button-primary" href="#">Primary</a> <a class="button-secondary" href="#">Secondary</a></p><ul><li>One</li></ul><blockquote>Quote</blockquote><div class="row"><div class="col-md-6">A</div><div class="col-md-6"><i class="fa fa-star"></i></div></div>'
	wp eval 'trigger_error( "smoke test: the debug log works", E_USER_DEPRECATED );'
	{ php -v; wp core version; wp theme list; } | tee "$root/smoke/$build-wp.txt"
	PHP_CLI_SERVER_WORKERS=4 php -d memory_limit=512M -S 127.0.0.1:8080 -t "$site" > "$root/smoke/$build-server.log" 2>&1 &
	server=$!
	status=0
	PASSWORD=$password node "$root/.github/validation/smoke.mjs" $build "$root/smoke" || status=$?
	# The workers outlive the main process, so stop them too.
	kill $(pgrep -P $server) $server
	wait $server || true
	for _ in {1..20}; do
		curl -s -o /dev/null http://127.0.0.1:8080/ || break
		sleep 0.5
	done
	if curl -s -o /dev/null http://127.0.0.1:8080/; then
		echo 'The PHP server is still running.' >&2
		exit 1
	fi
	cp wp-content/debug.log "$root/smoke/$build-debug.log"
	echo "PHP messages with the $build theme:"
	sed -E 's/^\[[^]]*\] //; s#/[^ ]*/wp-content/#wp-content/#g' wp-content/debug.log | grep -E '^PHP ' | sort | uniq -c | sort -rn | tee "$root/smoke/$build-php-messages.txt" || true
	cd "$root"
	if [ $status -ne 0 ]; then exit $status; fi
done

for file in smoke/new-*.json smoke/new-console.txt smoke/new-php-messages.txt; do
	name=${file#smoke/new-}
	diff -u "smoke/old-$name" "$file" > "smoke/$name.diff" || true
	echo "$name: $(grep -c '^[-+] ' "smoke/$name.diff" || true) changed lines"
done
if grep -hE 'PHP (Fatal|Parse)' smoke/new-debug.log; then exit 1; fi
