/**
 * PostCSS plugin that rewrites the classes in each selector to a given format,
 * so that Hover.css effects apply to the links inside of menu items.
 *
 * @param {String} format Replacement for each class. [classname] is the original, with its dot.
 *
 * @returns {Object} PostCSS plugin.
 */
module.exports = ( format ) => ( {
	postcssPlugin: 'postcss-hover-selectors',
	OnceExit( root ) {
		root.walkRules( rule => {
			if ( 'atrule' === rule.parent.type && /keyframes$/i.test( rule.parent.name ) ) {
				return;
			}
			rule.selectors = rule.selectors.map( selector =>
				selector.replace( /\.-?[_a-z][\w-]*/gi, className => format.replace( '[classname]', className ) )
			);
		} );
	}
} );
