const fs = require( 'fs' ),
	path = require( 'path' ),
	{ pipeline } = require( 'stream/promises' ),
	{ ZipArchive } = require( 'archiver' );

/**
 * Create a zip in the root of the repository.
 *
 * @param {Object} options                 Module options.
 * @param {String} options.name            Name of the zip, without the extension.
 * @param {String} options.sourceDirectory Directory to add, relative to the root of the repository.
 *
 * @returns {Promise}
 */
module.exports = async( { name, sourceDirectory } ) => {
	const root = path.resolve( __dirname, '../..' ),
		source = path.join( root, sourceDirectory ),
		file = path.join( root, `${name}.zip` );

	if ( ! fs.existsSync( path.join( source, 'style.css' ) ) ) {
		throw new Error( `${source} is not a built theme. Run "yarn build" first.` );
	}

	const archive = new ZipArchive( { zlib: { level: 9 } } );
	archive.on( 'warning', err => archive.destroy( err ) );
	archive.directory( source, sourceDirectory );

	await Promise.all( [
		pipeline( archive, fs.createWriteStream( file ) ),
		archive.finalize()
	] );

	console.log( `Built ${file}` );
};
