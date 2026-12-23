const
	fs = require( 'fs' ),
	path = require( 'path' ),

	options = {
		slug: 'crio',
		addonName: 'Crio',
		addonType: 'parent-theme',
		publishType: 'wporg',
		source: path.dirname( require.resolve( 'TGM-Plugin-Activation/class-tgm-plugin-activation.php' ) ),
		installPath: path.resolve( './crio/inc/boldgrid-theme-framework/includes/tgm' ),
		files: [ 'class-tgm-plugin-activation.php', 'LICENSE.md' ]
	};

fs.mkdirSync( options.installPath, { recursive: true } );

options.files.forEach( file => {
	let content = fs.readFileSync( path.join( options.source, file ), 'utf8' );

	if ( file.endsWith( '.php' ) ) {
		content = updateContent( content );
	}

	content = content.replace( /^\s*$(?:\r\n?|\n)/gm, '\n' );
	fs.writeFileSync( path.join( options.installPath, file ), content );
	console.log( `Installed TGM Plugin Activation file: ${file}` );
} );

function updateContent( content ) {
	if ( 'other' !== options.publishType && ( 'parent-theme' === options.addonType || 'child-theme' === options.addonType ) ) {
		content = replaceAddAdminMenuFunction( content );
		if ( 'wporg' === options.publishType ) {
			content = removeLoadTextDomainFunctions( content );
			content = replaceTextDomain( 'tgmpa', options.slug, content );
		}
		content = addGeneratorUseIndicator( content, options.addonName, options.addonType, options.publishType );
	}
	return content;
}

function reEscape( str ) {
	return str.replace(/[\-\[\]\/\{\}\(\)\*\+\?\.\\\^\$\|]/g, "\\$&");
}

function addGeneratorUseIndicator( content, addonName, addonType, publishType ) {
	var replacement = ' for ' + addonType.replace( /-/g, ' ' ) + ' ' + addonName;
	if ( 'wporg' === publishType ) {
		replacement += ' for publication on WordPress.org';
	} else if ( 'themeforest' === publishType ) {
		replacement += ' for publication on ThemeForest';
	}

	return content.replace( /(\* @version\s+[0-9\.]+)([\r\n]+)/, '$1' + replacement + '$2' );
}

function replaceTextDomain( searchString, replacement, content ) {
	var reBracketsA, reBracketsB, reNoBrackets;
	searchString = reEscape( searchString );
	searchString = searchString.replace( /\\-/g, '-' );
	replacement = '$1' + replacement + '$2';
	reBracketsA = new RegExp( "((?:_[_enx]|_[en]x|_n[x]?_noop|__ngettext_noop|translate_nooped_plural)\\((?:[^\\)]+%s\\)){2}[^\\)]+,\\s+')" + searchString + "('\\s+\\))", 'g' );
	reBracketsB = new RegExp( "((?:_[_enx]|_[en]x|_n[x]?_noop|__ngettext_noop|translate_nooped_plural)\\([^\\)]+?%1\\$s \\(%2\\$d/%3\\$d\\)',\\s+')" + searchString + "('\\s+\\))", 'g' );
	reNoBrackets = new RegExp( "((?:_[_enx]|_[en]x|_n[x]?_noop|__ngettext_noop|translate_nooped_plural)\\((?:\\s+\\/\\* translators: [^*]+)?[^\\)]+,\\s+')" + searchString + "('\\s+\\))", 'g' );
	content = content.replace( reBracketsA, replacement );
	content = content.replace( reBracketsB, replacement );
	content = content.replace( reNoBrackets, replacement );

	return content;
}

function replaceAddAdminMenuFunction( content ) {
	var re, replacement;
	re = /(protected function add_admin_menu\([^\)]*\) \{\s+)(?:[^\}]+\}){3}(\s+})/;
	replacement = "$1$this->page_hook = add_theme_page( $args['page_title'], $args['menu_title'], $args['capability'], $args['menu_slug'], $args['function'] );$2";

	return content.replace( re, replacement );
}

function removeLoadTextDomainFunctions(content) {
	var reHookIns, reLoadFunction, reOverloadFunctionA, reOverloadFunctionB, replacement = "";
	reHookIns = /[\t]+\/\*(?:[^\*]+\*)+\/\s+add_action\( 'init', array\( \$this, 'load_textdomain' \)[^)]*\);\s+add_filter\( 'load_textdomain_mofile'[^\r\n]+/;
	reLoadFunction = /[\t]+\/[\*]{2}(?:[^*]+\*)+\/\s+public function load_textdomain\(\) \{(?:[^\}]+\}){4}/;
	reOverloadFunctionA = /[\t]+\/[\*]{2}(?:[^*]+\*)+\/\s+public function correct_plugin_mofile\([^\)]*\) \{(?:[^\}]+\}){4}/;
	reOverloadFunctionB = /[\t]+\/[\*]{2}(?:[^*]+\*)+\/\s+public function overload_textdomain_mofile\([^\)]*\) \{(?:[^\}]+\}){5}/;
	content = content.replace( reHookIns, replacement );
	content = content.replace( reLoadFunction, replacement );
	content = content.replace( reOverloadFunctionA, replacement );
	content = content.replace( reOverloadFunctionB, replacement );

	return content
}
