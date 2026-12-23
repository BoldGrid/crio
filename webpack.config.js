const path = require( 'path' );
const webpack = require( 'webpack' );
const MiniCssExtractPlugin = require( 'mini-css-extract-plugin' );

const publicPath = path.resolve( __dirname, 'build/public-path.js' );

module.exports = {
	mode: 'production',
	context: path.resolve( __dirname, 'src' ),
	entry: {
		'customizer/customizer': [ publicPath, './assets/js/customizer/customizer.js' ],
		'customizer/base-controls': [ publicPath, './assets/js/customizer/base-controls.js' ],
		'front-end': [ publicPath, './assets/js/front-end.js' ]
	},
	output: {
		path: path.resolve( __dirname, 'crio/inc/boldgrid-theme-framework' ),
		filename: './assets/js/[name].min.js',
		chunkFilename: 'assets/js/[name].chunk.js',
		uniqueName: 'crio'
	},
	externals: {
		jquery: 'jQuery'
	},
	devtool: false,
	performance: {
		hints: false
	},
	module: {
		rules: [
			{
				test: /\.html$/,
				loader: 'html-loader',
				options: {
					esModule: false,
					sources: false
				}
			},
			{
				test: /\.svg$/,
				loader: 'svg-inline-loader'
			},
			{
				test: /\.s?[ac]ss$/,
				use: [
					MiniCssExtractPlugin.loader,
					'css-loader',
					{
						loader: 'sass-loader',
						options: {
							sassOptions: {
								loadPaths: [ path.resolve( __dirname, 'node_modules' ) ],
								quietDeps: true,
								silenceDeprecations: [ 'import' ]
							}
						}
					}
				]
			},
			{
				test: /\.js$/,
				exclude: /node_modules[\\/](?:@babel|core-js)[\\/]/,
				loader: 'babel-loader',
				options: {
					sourceType: 'unambiguous',
					presets: [ '@babel/preset-env' ]
				}
			}
		]
	},
	plugins: [
		new MiniCssExtractPlugin( {
			filename: './assets/css/[name]-bundle.min.css'
		} ),
		new webpack.ProvidePlugin( {
			$: 'jquery',
			jQuery: 'jquery',
			'window.jQuery': 'jquery'
		} )
	]
};
