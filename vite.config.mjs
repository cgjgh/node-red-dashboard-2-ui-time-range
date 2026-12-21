import { resolve } from 'path'
import { fileURLToPath } from 'url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import cssInjectedByJsPlugin from 'vite-plugin-css-injected-by-js'

const __dirname = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
    plugins: [
        vue(),
        cssInjectedByJsPlugin()
    ],
    define: {
        'process.env.NODE_ENV': JSON.stringify('production')
    },
    build: {
        commonjsOptions: {
            include: [/lib[\\/]time-math\.js/, /node_modules/]
        },
        lib: {
            entry: resolve(__dirname, 'ui/index.js'),
            name: 'UITimeRange',
            fileName: () => 'ui-time-range.umd.js',
            formats: ['umd']
        },
        outDir: 'resources',
        emptyOutDir: true,
        sourcemap: false,
        rollupOptions: {
            external: ['vue', 'vuex'],
            output: {
                exports: 'named',
                globals: {
                    vue: 'Vue',
                    vuex: 'Vuex'
                }
            }
        }
    }
})
