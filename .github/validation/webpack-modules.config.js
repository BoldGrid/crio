// TEMPORARY. List the modules in each chunk, for webpack 4 and 5. Nothing is minified, so no workers start.
const fs = require( 'fs' ),
	os = require( 'os' ),
	path = require( 'path' ),
	base = require( process.env.CONFIG );

const relative = file => file.split( path.sep ).join( '/' ).replace( /^.*?\/(node_modules|src|build)\//, '$1/' );

module.exports = Object.assign( {}, base, {
	mode: 'production',
	output: Object.assign( {}, base.output, { path: fs.mkdtempSync( path.join( os.tmpdir(), 'modules-' ) ) } ),
	optimization: { minimize: false, concatenateModules: false },
	plugins: base.plugins.filter( plugin => 'FriendlyErrorsWebpackPlugin' !== plugin.constructor.name ).concat( {
		apply: compiler => compiler.hooks.done.tap( 'ListModules', stats => {
			const { compilation } = stats,
				lines = [];
			if ( stats.hasErrors() ) {
				console.error( stats.toString( 'errors-only' ) );
				process.exitCode = 1;
			}
			compilation.chunks.forEach( chunk => {
				const modules = compilation.chunkGraph ? compilation.chunkGraph.getChunkModulesIterable( chunk ) : chunk.modulesIterable;
				Array.from( modules ).filter( module => module.resource ).forEach( module => {
					lines.push( `${ chunk.name || 'async' } ${ relative( module.resource ) } ${ module.size() }` );
				} );
			} );
			fs.mkdirSync( path.dirname( process.env.REPORT ), { recursive: true } );
			fs.writeFileSync( process.env.REPORT, lines.sort().join( '\n' ) + '\n' );
		} )
	} )
} );
