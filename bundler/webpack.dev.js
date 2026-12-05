const path = require('path')
const { merge } = require('webpack-merge')
const commonConfiguration = require('./webpack.common.js')

module.exports = merge(
    commonConfiguration,
    {
        stats: 'errors-warnings',
        mode: 'development',
        devServer:
        {
            host: 'local-ip',
            port: 'auto',
            open: true,
            server: 'http',
            allowedHosts: 'all',
            // Disable gzip streaming in local dev to avoid ERR_STREAM_PREMATURE_CLOSE when refreshing during large .glb loads
            compress: false,
            hot: false,
            watchFiles: ['src/**'],
            static:
            {
                watch: false,
                directory: path.join(__dirname, '../static')
            },
            client:
            {
                logging: 'none',
                overlay: true,
                progress: false
            }
        }
    }
)
