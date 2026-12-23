const fs = require( 'fs' ),
	path = require( 'path' ),
	modernizr = require( 'modernizr' ),
	config = require( '../../modernizr-config.json' );

const customTests = path.resolve( __dirname, '../..', config.customTests );

/** Get the name of the property a test in customTests adds to Modernizr. */
const getProperty = ( file ) => {
	const metadata = fs.readFileSync( path.join( customTests, file ), 'utf8' ).match( /\/\*!([\s\S]*?)!\*\// );
	return JSON.parse( metadata[1] ).property;
};

/**
 * Create a Modernizr build with the tests and options in modernizr-config.json.
 *
 * @returns {Promise<String>} Contents of modernizr.js.
 */
module.exports = () => {
	const custom = {};
	fs.readdirSync( customTests ).forEach( file => {
		custom[ getProperty( file ) ] = path.relative(
			path.join( path.dirname( require.resolve( 'modernizr/package.json' ) ), 'feature-detects' ),
			path.join( customTests, path.parse( file ).name )
		);
	} );

	const included = {};
	modernizr.metadata( false ).forEach( test => {
		[].concat( test.property ).forEach( property => {
			included[ property ] = test.amdPath;
		} );
	} );

	const featureDetects = config.tests.map( test => {
		const detect = custom[ test ] || included[ test ];
		if ( ! detect ) {
			throw new Error( `Unknown Modernizr test: ${test}` );
		}
		return detect;
	} );

	return new Promise( resolve => {
		modernizr.build( {
			classPrefix: '',
			options: config.options,
			minify: false,
			'feature-detects': featureDetects
		}, resolve );
	} );
};
