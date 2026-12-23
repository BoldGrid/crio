import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { Transform } from 'node:stream';
import gulp from 'gulp';
import autoprefixer from 'autoprefixer';
import colorsOnly from 'postcss-colors-only';
import cssnano from 'cssnano';
import lite from 'cssnano/presets/lite';
import flexbugsFixes from 'postcss-flexbugs-fixes';
import gulpSass from 'gulp-sass';
import postcss from 'gulp-postcss';
import prefixSelector from 'postcss-prefix-selector';
import rename from 'gulp-rename';
import replace from 'gulp-replace';
import * as dartSass from 'sass';
import { minify } from 'terser';
import wpPot from 'gulp-wp-pot';
import hoverSelectors from './build/modules/postcss-hover-selectors.js';
import buildModernizr from './build/modules/modernizr.js';

const sass = gulpSass( dartSass );
const { series, parallel } = gulp;

const modules = './node_modules';
const src = './src';
const themeDest = './crio';
const dist = './crio/inc/boldgrid-theme-framework';
const jsDest = `${dist}/assets/js`;
const cssDest = `${dist}/assets/css`;

/**
 * Read files as raw buffers. Gulp 5 decodes streams as UTF-8 by default, which
 * corrupts images and fonts.
 */
const read = ( globs, options = {} ) => gulp.src( globs, { encoding: false, ...options } );

/** Run an async function against the contents of each file in a stream. */
const transform = ( callback ) => new Transform( {
	objectMode: true,
	transform( file, encoding, done ) {
		if ( ! file.isBuffer() ) {
			done( null, file );
			return;
		}
		Promise.resolve( callback( file.contents.toString( 'utf8' ), file ) ).then( ( contents ) => {
			file.contents = Buffer.from( contents );
			done( null, file );
		} ).catch( done );
	}
} );

/** Minify JS. ES5 output is kept as is, nothing is transpiled. */
const uglify = ( options = {} ) => transform( async( contents, file ) => {
	try {
		return ( await minify( contents, options ) ).code;
	} catch ( err ) {
		throw new Error( `${ file.relative }:${ err.line } ${ err.message }` );
	}
} );

/** Drop source map references, the maps are not shipped. */
const removeSourceMapUrls = () => transform( contents =>
	contents.split( /\r\n|\r|\n/ ).filter( line => ! /sourceMappingURL=/i.test( line ) ).join( '\n' )
);

/** Minify CSS by removing comments and whitespace only, so rules keep their order and notation. */
const minifyCss = () => cssnano( {
	preset: lite,
	options: { discardComments: { removeAll: true } }
} );

/** Run a command, failing the task when the command fails. */
const run = ( command, args ) => {
	const task = () => spawn( command, args, {
		stdio: 'inherit',
		env: { ...process.env, PATH: `${ path.resolve( modules, '.bin' ) }${ path.delimiter }${ process.env.PATH }` }
	} );
	task.displayName = [ command, ...args ].join( ' ' );
	return task;
};

/** Resolve once every stream has been fully written. */
const all = ( streams ) => Promise.all( streams.map( stream => new Promise( ( resolve, reject ) => {
	stream.on( 'error', reject ).on( 'finish', resolve ).resume();
} ) ) );

export const clean = async() => {
	await fs.promises.rm( themeDest, { recursive: true, force: true } );
};

// Theme files.
export const prime = () => read( './prime/**/*' ).pipe( gulp.dest( themeDest ) );
export const themeMeta = () => read( [ './readme.txt', './style.css' ] ).pipe( gulp.dest( themeDest ) );
export const license = () => read( './LICENSE' ).pipe( gulp.dest( dist ) );

// Framework files.
export const frameworkFiles = () => read( `${src}/**/*.{php,txt,json,css,mo,po,pot}` ).pipe( gulp.dest( dist ) );
export const images = () => read( `${src}/assets/img/**/*.{png,jpg,gif,svg}` ).pipe( gulp.dest( `${dist}/assets/img` ) );
export const copyScss = () => read( `${src}/assets/scss/**/*.scss` ).pipe( gulp.dest( `${dist}/assets/scss` ) );

export const frameworkJs = () => all( [
	read( `${src}/assets/js/**/*.js` )
		.pipe( gulp.dest( jsDest ) ),
	read( `${src}/assets/js/**/*.js` )
		.pipe( uglify() )
		.pipe( rename( { suffix: '.min' } ) )
		.pipe( gulp.dest( jsDest ) )
] );

export const jsHint = run( 'jshint', [ 'src/assets/js' ] );

// Bundles replace the .min.js files that frameworkJs creates for the same entries.
export const webpack = run( 'webpack', [] );

export const modernizr = async() => {
	const contents = await buildModernizr();
	const minified = await minify( contents, { mangle: { reserved: [ 'Modernizr' ] } } );

	await fs.promises.mkdir( jsDest, { recursive: true } );
	await fs.promises.writeFile( `${jsDest}/modernizr.js`, contents );
	await fs.promises.writeFile( `${jsDest}/modernizr.min.js`, minified.code );
};

// Dependencies.
export const jsDeps = () => {
	const copies = [
		[ 'multislider/src/*.js', 'multislider' ],
		[ 'bootstrap-sass/assets/javascripts/bootstrap.*', 'bootstrap' ],
		[ 'smartmenus/dist/jquery.*.js', 'smartmenus' ],
		[ 'jquery.nicescroll/dist/*.{js,png}', 'niceScroll' ],
		[ 'jquery-goup/{src/,}*.js', 'goup' ],
		[ 'sass.js/dist/**/*', 'sass-js' ],
		[ 'float-labels.js/{dist/float-labels.min,src/float-labels}.js', 'float-labels.js' ],
		[ 'wow.js/dist/**/!(*.map)', 'wow' ],
		[ 'color-js/color.js', 'color-js' ]
	];

	return all( [
		...copies.map( ( [ glob, dest ] ) =>
			read( `${modules}/${glob}` )
				.pipe( rename( file => {
					if ( [ 'goup', 'float-labels.js' ].includes( dest ) ) {
						file.dirname = '.';
					}
				} ) )
				.pipe( gulp.dest( `${jsDest}/${dest}` ) )
		),
		read( `${modules}/color-js/color.js` )
			.pipe( uglify() )
			.pipe( rename( { suffix: '.min' } ) )
			.pipe( gulp.dest( `${jsDest}/color-js` ) )
	] );
};

export const fontDeps = () => read( [
	`${modules}/font-awesome/fonts/**/*.{ttf,woff,woff2,eot,otf,svg}`,
	`${src}/assets/fonts/*.{ttf,woff,woff2,eot,otf,svg}`
] ).pipe( gulp.dest( `${dist}/assets/fonts` ) );

export const phpDeps = () => {
	const kirki = `${modules}/kirki-toolkit`;

	// Use the locally provided FontAwesome dependency.
	const fontAwesome = /([ \t]*)wp_enqueue_script\(\s?\'kirki-fontawesome-font\',\s?\'https:\/\/use.fontawesome.com\/30858dc40a.js\',\s?array\(\),\s?\'4.0.7\',\s?(?:true|false)\s?\)\;\s?^(?:[\t ]*(?:\r?\n|\r))*/gm;
	const fontAwesomeLocal = "$1global $boldgrid_theme_framework;\n$1$bgtfw_configs = $boldgrid_theme_framework->get_configs();\n\n$1if ( ! class_exists( 'BoldGrid_Framework_Styles' ) ) {\n$1\trequire_once $bgtfw_configs['framework']['includes_dir'] . 'class-boldgrid-framework-styles.php';\n$1}\n\n$1$bgtfw_styles = new BoldGrid_Framework_Styles( $bgtfw_configs );\n$1$bgtfw_styles->enqueue_fontawesome();\n\n";

	return all( [
		read( [
			`${modules}/scssphp/**/*.php`,
			`!${modules}/scssphp/{example,tests}/**`
		] )
			// PHP 8.4 deprecates parameters that are nullable only because their default is null.
			.pipe( replace( /([(,] ?)((?:callable|[A-Z]\w*) \$\w+ = null)/g, '$1?$2' ) )
			.pipe( gulp.dest( `${dist}/includes/scssphp` ) ),
		read( [
			`${kirki}/**`,
			`!${kirki}/{assets,tests,docs}`,
			`!${kirki}/{assets,tests,docs}/**`,
			`!${kirki}/**/*.map`,
			`!${kirki}/**/*build.sh`,
			`!${kirki}/**/*phpunit**`,
			`!${kirki}/modules/webfonts/*.json`
		], { nodir: true } )
			.pipe( replace( 'kirki-logo.svg', 'boldgrid-logo.svg' ) )
			.pipe( replace( fontAwesome, fontAwesomeLocal ) )
			.pipe( removeSourceMapUrls() )
			.pipe( replace( /final private function/g, 'private function' ) )
			.pipe( gulp.dest( `${dist}/includes/kirki` ) ),
		read( `${kirki}/assets/**/*.{css,json}` )
			.pipe( replace( 'Button styles **/', 'Button styles **' ) )
			.pipe( removeSourceMapUrls() )
			.pipe( gulp.dest( `${dist}/includes/kirki/assets` ) ),
		read( `${kirki}/assets/**/*.{png,scss,js}` )
			.pipe( gulp.dest( `${dist}/includes/kirki/assets` ) )
	] );
};

// Files that replace or extend what Kirki provides, so these run after phpDeps.
export const kirkiOverrides = () => all( [
	read( `${src}/assets/json/webfonts.json` )
		.pipe( gulp.dest( `${dist}/includes/kirki/assets/json` ) ),
	read( `${src}/assets/json/kirki-modules-webfonts/*.json*` )
		.pipe( gulp.dest( `${dist}/includes/kirki/modules/webfonts` ) ),
	read( `${src}/assets/img/boldgrid-logo.svg` )
		.pipe( gulp.dest( `${dist}/includes/kirki/assets/images` ) )
] );

export const tgm = run( 'node', [ 'build/tgm.js' ] );

export const scssDeps = () => all( [
	read( `${modules}/bootstrap-sass/assets/stylesheets/**/*` )
		.pipe( replace( /@import "bootstrap\/(buttons|forms|navbar|button-groups|glyphicons)";/g, '//$&' ) )
		.pipe( gulp.dest( `${dist}/assets/scss/bootstrap` ) ),
	read( `${modules}/font-awesome/scss/**/*.scss` )
		.pipe( replace( '../fonts', '../../fonts' ) )
		.pipe( replace( "font-family: 'FontAwesome';", "font-family: 'FontAwesome';font-display:swap;" ) )
		.pipe( gulp.dest( `${dist}/assets/scss/font-awesome` ) ),
	read( `${modules}/animate.css/animate.*` )
		.pipe( gulp.dest( `${cssDest}/animate-css` ) ),
	read( `${modules}/Buttons/scss/**/*.scss` )
		.pipe( replace( '$values: #{$values}, #{$i}px #{$i}px #{$kolor};', () => "$values: unquote(#{$values}+', '+#{$i}+'px '+#{$i}+'px '+#{$kolor});" ) )
		.pipe( replace( "$values: #{$values}, unquote($i * -1 + 'px') #{$i}px #{$kolor};", () => "$values: unquote(#{$values}+', '+#{$i * -1}+'px '+#{$i}+'px '+#{$kolor});" ) )
		.pipe( replace( 'background: linear-gradient(top,', 'background: linear-gradient(' ) )
		.pipe( gulp.dest( `${dist}/assets/scss/buttons` ) ),
	read( `${modules}/@boldgrid/components/dist/css/components.*` )
		.pipe( gulp.dest( cssDest ) ),
	read( `${modules}/hamburgers/dist/*.css` )
		.pipe( gulp.dest( `${cssDest}/hamburgers` ) ),
	read( `${modules}/float-labels.js/src/float-labels.scss` )
		.pipe( gulp.dest( `${dist}/assets/scss/float-labels.js` ) )
] );

// Stylesheets. These use the Sass syntax scssphp supports, which Dart Sass 1.x reports as deprecated.
const compileSass = () => sass( {
	style: 'expanded',
	quietDeps: true,
	silenceDeprecations: [ 'import', 'global-builtin', 'slash-div', 'color-functions', 'if-function' ],
	loadPaths: [ `${dist}/assets/scss`, `${dist}/assets/scss/bootstrap` ]
} );

const compileStyles = ( globs, dest, plugins = [] ) => {
	let stream = read( globs ).pipe( compileSass() );
	if ( plugins.length ) {
		stream = stream.pipe( postcss( plugins ) );
	}
	return stream
		.pipe( gulp.dest( dest ) )
		.pipe( postcss( [ minifyCss() ] ) )
		.pipe( rename( { suffix: '.min' } ) )
		.pipe( gulp.dest( dest ) );
};

export const scssCompile = () => compileStyles( [
	`${dist}/assets/scss/**/*.scss`,
	`!${dist}/assets/scss/bootstrap.scss`,
	`!${dist}/assets/scss/custom-color/**/*`,
	`!${dist}/assets/scss/container-widths.scss`
], cssDest, [ flexbugsFixes(), autoprefixer() ] );

export const bootstrapCompile = () => compileStyles( `${dist}/assets/scss/bootstrap.scss`, `${cssDest}/bootstrap` );

export const colorPalettesCompile = () => compileStyles(
	`${dist}/assets/scss/custom-color/color-palettes.scss`,
	`${themeDest}/css`
);

// Create the CSS for the font-family control based on webfonts.json, in the order used by web-fonts.png.
export const fontFamilyCss = async() => {
	const webFonts = JSON.parse( await fs.promises.readFile( `${src}/assets/json/webfonts.json`, 'utf8' ) );
	const background = 'background-image: url(../../img/web-fonts.png); background-repeat: no-repeat;';

	const css = webFonts.items.map( ( { family }, index ) => {
		const position = index * -41.423841059602649006622516556291;
		const option = `[id^="select2-"][id$="-${family}"]`;

		return `.select2-container--default .select2-selection__rendered[title="${family}"] {color: transparent; ${background} background-position: 8px ${position}px;}` +
			`${option} { line-height:25px; color: transparent; ${background} background-position:8px ${position}px;}` +
			`${option}:hover, ${option}.select2-results__option--highlighted[aria-selected] { color: transparent; }`;
	} ).join( '' );

	await fs.promises.mkdir( `${cssDest}/customizer`, { recursive: true } );
	await fs.promises.writeFile( `${cssDest}/customizer/font-family-controls.min.css`, css );
};

// Menu hover effects.
export const hovers = () => read( `${modules}/hover.css/css/hover*.css` )
	.pipe( postcss( [ hoverSelectors( '[classname] > a:not( .button-primary):not( .button-secondary )' ) ] ) )
	.pipe( gulp.dest( `${cssDest}/hover.css` ) );

/** Drop gradients. The hover stylesheet has them, and their percentages are not valid in a sprintf() template. */
const removeGradients = root => {
	root.walkDecls( decl => {
		if ( /gradient\(/i.test( decl.value ) ) {
			decl.remove();
		}
	} );
};

// The colors become sprintf() placeholders in a PHP partial.
export const hoverColors = () => read( `${modules}/hover.css/css/hover.css` )
	.pipe( postcss( [
		minifyCss(),
		removeGradients,
		colorsOnly( { withoutGrey: false, withoutMonochrome: false, inverse: false } ),
		hoverSelectors( '[classname]:not( .button-primary):not( .button-secondary ) > a' ),
		prefixSelector( { prefix: '%1$s' } )
	] ) )
	.pipe( transform( css => {
		const template = css
			.replace( /(?:#fff(?:fff)?|white)\b/gi, '%2$$s' )
			.replace( /#2098d1\b/gi, '%3$$s' )
			.replace( /#e1e1e1\b/gi, '%4$$s' );
		if ( /%(?![1-4]\$s)/.test( template ) ) {
			throw new Error( 'hover-colors-only.php has a % that sprintf() would read as a placeholder.' );
		}
		return `<?php \nreturn '${ template }';`;
	} ) )
	.pipe( rename( { suffix: '-colors-only', extname: '.php' } ) )
	.pipe( gulp.dest( `${dist}/includes/partials` ) );

export const patterns = run( 'node', [ 'build/patterns.mjs' ] );
export const wpTextDomainLint = run( 'node', [ 'build/check-text-domains.js' ] );

export const translate = () => gulp.src( `${themeDest}/**/*.php` )
	.pipe( wpPot( {
		domain: 'crio',
		package: 'crio',
		bugReport: 'https://boldgrid.com',
		team: 'The BoldGrid Team <support@boldgrid.com>'
	} ) )
	.pipe( rename( 'crio.pot' ) )
	.pipe( gulp.dest( `${themeDest}/languages` ) );

// Task groups.
const styles = parallel( scssCompile, bootstrapCompile, colorPalettesCompile );
const scripts = series( frameworkJs, parallel( modernizr, webpack ) );

export const build = series(
	clean,
	jsHint,
	prime,
	parallel( themeMeta, license, frameworkFiles, images, copyScss, scssDeps, jsDeps, fontDeps, phpDeps, tgm ),
	parallel( kirkiOverrides, scripts, styles ),
	parallel( fontFamilyCss, patterns, hovers, hoverColors ),
	wpTextDomainLint,
	translate
);

// Run a build first, this only updates what changed.
export const watch = () => {
	gulp.watch( `${src}/assets/scss/**/*.scss`, series( copyScss, styles ) );
	gulp.watch( `${src}/**/*.{php,txt,json,css,mo,po,pot}`, frameworkFiles );
	gulp.watch( `${src}/**/*.js`, series( jsHint, scripts ) );
	gulp.watch( './prime/**/*', prime );
};

export default build;
