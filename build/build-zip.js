const zip = require( './modules/zip.js' );

zip( {
	name: 'crio',
	sourceDirectory: 'crio'
} ).catch( err => {
	console.error( err );
	process.exitCode = 1;
} );
