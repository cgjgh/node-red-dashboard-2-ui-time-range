import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
    createD2PlaywrightTest,
    openTwoClients,
    assertZeroExternalRequests,
    testOfflineReconnect
} from '@cgjgh/node-red-dashboard-2-test-kit/playwright'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const test = createD2PlaywrightTest({
    cwd: path.resolve(__dirname, '..'),
    flowFile: 'examples/demo-flow.json',
    dashboardPath: '/dashboard/time-series'
})

test('renders ui-time-range with zero external CDN requests and isolates two clients', async ({ browser, dashboard }) => {
    const clients = await openTwoClients(browser, dashboard.dashboardUrl)
    try {
        const netA = assertZeroExternalRequests(clients.pageA)
        const netB = assertZeroExternalRequests(clients.pageB)

        await clients.pageA.waitForSelector('.nrdb-tr-toolbar', { timeout: 15000 })
        await clients.pageB.waitForSelector('.nrdb-tr-toolbar', { timeout: 15000 })

        // Select 24h in Client A
        await clients.pageA.locator('.nrdb-tr-range-btn').click()
        await clients.pageA.getByRole('button', { name: 'Last 24 hours' }).click()

        await test.expect(clients.pageA.locator('.nrdb-tr-range-text')).toHaveText('Last 24 hours')
        // Client B stays on default Last 1 hour in Per-Client mode
        await test.expect(clients.pageB.locator('.nrdb-tr-range-text')).toHaveText('Last 1 hour')

        // Exercise offline -> reconnect without crashing
        await testOfflineReconnect(clients.ctxA, { offlineMs: 400 })
        await test.expect(clients.pageA.locator('.nrdb-tr-toolbar')).toBeVisible()

        netA.verify()
        netB.verify()
        netA.stop()
        netB.stop()
    } finally {
        await clients.close()
    }
})
