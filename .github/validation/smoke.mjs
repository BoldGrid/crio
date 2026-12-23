// TEMPORARY. Visit the site, check the notice, and save the computed styles of each element.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright-core';

const [ build, out ] = process.argv.slice( 2 );
const url = 'http://127.0.0.1:8080';
const messages = [];
const browser = await chromium.launch( { channel: 'chrome' } );
const page = await browser.newPage( { viewport: { width: 1280, height: 900 } } );
page.on( 'console', message => 'error' === message.type() && messages.push( `${ page.url() } ${ message.text() }` ) );
page.on( 'pageerror', error => messages.push( `${ page.url() } uncaught ${ error.message }` ) );
page.on( 'response', response => response.status() >= 400 && messages.push( `${ response.status() } ${ response.url() }` ) );

const styles = frame => frame.evaluate( () => {
	const result = [];
	for ( const element of document.querySelectorAll( 'html, body, body *' ) ) {
		if ( [ 'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE' ].includes( element.tagName ) ) {
			continue;
		}
		for ( const pseudo of [ null, '::before', '::after' ] ) {
			const computed = getComputedStyle( element, pseudo );
			if ( pseudo && 'none' === computed.content ) {
				continue;
			}
			const values = [ ...computed ].filter( property => ! property.startsWith( '-webkit-box-' ) ).map( property => `${ property }:${ computed.getPropertyValue( property ) }` ).sort();
			result.push( `${ result.length } ${ element.tagName }#${ element.id }.${ [ ...element.classList ].sort().join( ' ' ) }${ pseudo || '' }`, ...values.map( value => `  ${ value }` ) );
		}
	}
	return result;
} );

for ( const [ name, path ] of [ [ 'home', '/' ], [ 'post', '/?p=1' ], [ 'elements', '/?pagename=elements' ] ] ) {
	for ( const width of [ 1280, 400 ] ) {
		await page.setViewportSize( { width, height: 900 } );
		const response = await page.goto( url + path, { waitUntil: 'networkidle' } );
		assert.equal( response.status(), 200 );
		assert.ok( await page.locator( 'link[href*="/themes/crio/"]' ).count(), 'theme stylesheets are loaded' );
		await page.addStyleTag( { content: '*,*::before,*::after{animation:none!important;transition:none!important}' } );
		await page.waitForTimeout( 1000 );
		fs.writeFileSync( `${ out }/${ build }-${ name }-${ width }.json`, JSON.stringify( await styles( page ), null, 1 ) );
		await page.screenshot( { path: `${ out }/${ build }-${ name }-${ width }.png`, fullPage: true } );
	}
}

await page.setViewportSize( { width: 1280, height: 900 } );
await page.goto( `${ url }/wp-login.php` );
await page.waitForTimeout( 1000 ); // The login page moves the focus shortly after it loads.
await page.fill( '#user_login', 'admin' );
await page.fill( '#user_pass', process.env.PASSWORD );
assert.equal( await page.inputValue( '#user_login' ), 'admin' );
await page.click( '#wp-submit' );
await page.waitForSelector( '#wpadminbar' );
await page.goto( `${ url }/wp-admin/`, { waitUntil: 'networkidle' } );
await page.screenshot( { path: `${ out }/${ build }-admin.png` } );

const notice = page.locator( '#crio-eol-notice' );
if ( 'new' === build ) {
	assert.equal( await notice.count(), 1, 'the notice is shown' );
	fs.writeFileSync( `${ out }/notice.txt`, `${ ( await notice.locator( 'p' ).innerText() ).trim() }\n` );
	const [ response ] = await Promise.all( [
		page.waitForResponse( /admin-ajax\.php/ ),
		notice.locator( '.notice-dismiss' ).click()
	] );
	assert.equal( response.status(), 200 );
	await page.goto( `${ url }/wp-admin/`, { waitUntil: 'networkidle' } );
	assert.equal( await notice.count(), 0, 'the notice stays dismissed' );
	console.log( 'Notice: shown, dismissed, and stays dismissed' );
}

await page.goto( `${ url }/wp-admin/customize.php`, { waitUntil: 'load', timeout: 90000 } );
await page.waitForFunction( () => window.wp?.customize?.state?.( 'saved' ) && document.querySelector( '#customize-preview iframe' ), null, { timeout: 60000 } );
await page.waitForTimeout( 8000 );
await page.screenshot( { path: `${ out }/${ build }-customizer.png` } );
console.log( `Customizer: ${ await page.evaluate( () => Object.keys( window.wp.customize.control._value ).length ) } controls` );
fs.writeFileSync( `${ out }/${ build }-console.txt`, [ ...new Set( messages ) ].sort().join( '\n' ) + '\n' );
console.log( `Browser errors: ${ new Set( messages ).size }` );
await browser.close();
