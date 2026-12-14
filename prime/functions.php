<?php
/**
 * Theme functions and definitions.
 *
 * Includes the core files for BoldGrid Theme Framework.
 *
 * @link https://developer.wordpress.org/themes/basics/theme-functions/
 *
 * @package Crio
 */

if ( ! defined( 'CRIO_EOL_NOTICE' ) ) {
	define( 'CRIO_EOL_NOTICE', true );
	require_once dirname( __FILE__ ) . '/class-crio-eol-notice.php';
}

require_once get_theme_file_path( 'inc/boldgrid-theme-framework-config/config.php' );
require_once get_parent_theme_file_path( 'inc/boldgrid-theme-framework/boldgrid-theme-framework.php' );

if ( class_exists( 'Boldgrid_Framework' ) ) {
	require_once get_parent_theme_file_path( 'inc/class-boldgrid-crio-welcome.php' );
	$crio_welcome = new BoldGrid_Crio_Welcome();
	$crio_welcome->add_hooks();
}
