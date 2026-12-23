/**
 * Check that the version is the same everywhere it is declared.
 *
 * Usage: node build/verify-version.js [version]
 *
 * Pass a version, such as the name of a release tag, to also require that one.
 */
const fs = require( 'fs' ),
	path = require( 'path' );

const root = path.resolve( __dirname, '..' ),
	read = file => fs.readFileSync( path.join( root, file ), 'utf8' ),
	find = ( file, pattern ) => ( read( file ).match( pattern ) || [] )[1];

const version = JSON.parse( read( 'package.json' ) ).version,
	expected = process.argv[2] || version;

const escaped = expected.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' );

const found = {
	'package.json': version,
	'style.css': find( 'style.css', /^Version:\s*(\S+)/m ),
	'src/boldgrid-theme-framework.php': find( 'src/boldgrid-theme-framework.php', /^[\s*]*Version:\s*(\S+)/m ),
	'readme.txt (Stable tag)': find( 'readme.txt', /^Stable tag:\s*(\S+)/m ),
	'readme.txt (changelog)': find( 'readme.txt', new RegExp( `^== Changelog ==[\\s\\S]*?^=+ (${escaped}) =+\\s*$`, 'm' ) )
};

let failed = false;
Object.entries( found ).forEach( ( [ location, value ] ) => {
	const matches = value === expected;
	failed = failed || ! matches;
	console.log( `${ matches ? 'ok  ' : 'FAIL' } ${location}: ${ value || 'not found' }` );
} );

if ( failed ) {
	console.error( `Expected version ${expected} in every location.` );
	process.exitCode = 1;
}
