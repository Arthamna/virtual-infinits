const path = require('path')
const express = require('express')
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
            setupMiddlewares: (middlewares) => {
                // Serve large .glb models directly from disk before webpack-dev-middleware memfs streaming
                middlewares.unshift(
                    {
                        name: 'static-models-3d',
                        path: '/models/3d',
                        middleware: express.static(path.join(__dirname, '../3d'))
                    },
                    {
                        name: 'static-models',
                        path: '/models',
                        middleware: express.static(path.join(__dirname, '../static/models'))
                    }
                )
                return middlewares
            },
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
