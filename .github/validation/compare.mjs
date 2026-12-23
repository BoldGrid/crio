// TEMPORARY. Compare two built themes: node compare.mjs <old> <new> <report directory>
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { transform } from 'lightningcss';
import postcss from 'postcss';

const [ oldDir, newDir, reportDir ] = process.argv.slice( 2 );
const list = dir => fs.readdirSync( dir, { recursive: true, withFileTypes: true } )
	.filter( entry => entry.isFile() )
	.map( entry => path.relative( dir, path.join( entry.parentPath, entry.name ) ) ).sort();
const read = ( dir, file ) => fs.readFileSync( path.join( dir, file ) );
const lines = [];
const log = line => {
	lines.push( line );
	console.log( line );
};

// Write each declaration in one canonical form, so only changes in meaning are left.
const cache = new Map();
const canonical = css => {
	if ( ! cache.has( css ) ) {
		let result = css;
		try {
			result = transform( { filename: 'x.css', code: Buffer.from( css ), minify: true, errorRecovery: true } ).code.toString() || css;
		} catch {}
		cache.set( css, result );
	}
	return cache.get( css );
};
const declarations = file => {
	const out = [];
	postcss.parse( file.toString() ).walkDecls( decl => {
		const context = [];
		for ( let node = decl.parent; node && 'root' !== node.type; node = node.parent ) {
			context.unshift( 'rule' === node.type ?
				node.selector.replace( /\/\*.*?\*\//gs, '' ).replace( /\s+/g, ' ' ).replace( /\s*([>+~,()])\s*/g, '$1' ).replace( /["']/g, '' ).replace( /::(before|after)/g, ':$1' ).trim() :
				`@${ node.name } ${ node.params.replace( /\s+/g, ' ' ).replace( /\s*([:,()])\s*/g, '$1' ) }` );
		}
		const value = decl.value.replace( /\/\*.*?\*\//gs, '' );
		out.push( `${ context.join( ' | ' ) } ${ canonical( `a{${ decl.prop }:${ value }${ decl.important ? '!important' : '' }}` ) }` );
	} );
	return out;
};

const before = list( oldDir ), after = list( newDir );
const common = after.filter( file => before.includes( file ) );
log( `Files: ${ before.length } before, ${ after.length } after` );
before.filter( file => ! after.includes( file ) ).forEach( file => log( `Removed: ${ file }` ) );
after.filter( file => ! before.includes( file ) ).forEach( file => log( `Added: ${ file } (${ read( newDir, file ).length })` ) );
after.filter( file => ! read( newDir, file ).length ).forEach( file => log( `Empty: ${ file }${ before.includes( file ) && ! read( oldDir, file ).length ? ' (also empty before)' : '' }` ) );

const changed = common.filter( file => ! read( oldDir, file ).equals( read( newDir, file ) ) );
log( `Changed: ${ changed.length }` );
changed.forEach( file => log( `  ${ file } ${ read( oldDir, file ).length } -> ${ read( newDir, file ).length }` ) );

log( 'CSS declarations:' );
changed.filter( file => file.endsWith( '.css' ) ).forEach( file => {
	const a = declarations( read( oldDir, file ) ), b = declarations( read( newDir, file ) );
	const removed = a.filter( item => ! b.includes( item ) ), added = b.filter( item => ! a.includes( item ) );
	const same = a.length === b.length && a.every( ( item, i ) => item === b[i] );
	log( `  ${ file }: ${ a.length } -> ${ b.length }, removed ${ removed.length }, added ${ added.length }, ${ same ? 'same order' : 'order or count differs' }` );
	if ( ! same ) {
		const name = file.replaceAll( '/', '_' ), dir = path.join( reportDir, 'css' );
		fs.mkdirSync( dir, { recursive: true } );
		fs.writeFileSync( path.join( dir, `${ name }.old` ), a.join( '\n' ) + '\n' );
		fs.writeFileSync( path.join( dir, `${ name }.new` ), b.join( '\n' ) + '\n' );
	}
} );

log( 'PHP and text differences are in text.diff' );
const text = changed.filter( file => /\.(php|txt|json|scss|pot)$/.test( file ) || 'style.css' === file );
fs.writeFileSync( path.join( reportDir, 'text.diff' ), text.map( file =>
	spawnSync( 'diff', [ '-u', path.join( oldDir, file ), path.join( newDir, file ) ], { maxBuffer: 1e9 } ).stdout.toString() ).join( '' ) );

after.filter( file => file.endsWith( '.js' ) && ! /sass-js/.test( file ) ).forEach( file => {
	const result = spawnSync( process.execPath, [ '--check', path.join( newDir, file ) ] );
	if ( result.status ) {
		log( `JS syntax error: ${ file }` );
		process.exitCode = 1;
	}
} );
fs.writeFileSync( path.join( reportDir, 'summary.txt' ), lines.join( '\n' ) + '\n' );
