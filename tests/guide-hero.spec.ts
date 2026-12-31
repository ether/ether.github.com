import {expect, test, type Page} from '@playwright/test'

// The guide service and the demo pad are mocked: these tests never reach the network.
const GUIDE = 'https://guide.etherpad.org/session'
const PAD = 'https://demo.etherpad.org/p/demo-AbCdEfGhIjKlMnOp'

const watchGuide = async (page: Page, reply: {status?: number, body?: unknown} | 'abort') => {
    const calls: string[] = []
    await page.route(GUIDE, async (route) => {
        calls.push(route.request().method())
        if (reply === 'abort') return route.abort()
        await route.fulfill({
            status: reply.status ?? 200, contentType: 'application/json',
            headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(reply.body),
        })
    })
    await page.route('https://demo.etherpad.org/**', (route) =>
        route.fulfill({contentType: 'text/html', body: '<p>pad</p>'}))
    return calls
}

const hero = (page: Page) => page.locator('.guide-hero')

test.describe('guide hero', () => {
    test.beforeEach(async ({context}) => {
        await context.addCookies([{name: 'cookiesAccepted', value: 'true', url: 'http://localhost:3033'}])
    })

    test('is off without ?guide=1 and calls nothing', async ({page}) => {
        const calls = await watchGuide(page, {body: {padUrl: PAD}})
        await page.goto('/')
        await page.mouse.move(10, 10)
        await page.waitForTimeout(1500)
        await expect(hero(page)).toHaveCount(0)
        await expect(page.locator('.showcase img[alt^="Show the editor"]')).toBeVisible()
        expect(calls).toEqual([])
    })

    test('makes no request before the visitor starts, then frames the pad with a sandbox', async ({page}) => {
        const calls = await watchGuide(page, {body: {padUrl: PAD, padBase: 'https://demo.etherpad.org'}})
        await page.goto('/?guide=1')
        await expect(hero(page)).toBeVisible()
        await expect(page.getByRole('button', {name: 'Start now'})).toBeVisible()
        await page.waitForTimeout(1500)
        expect(calls).toEqual([])
        await page.getByRole('button', {name: 'Start now'}).click()
        const frame = page.locator('iframe.guide-hero-frame')
        await expect(frame).toHaveAttribute('src', PAD)
        await expect(frame).toHaveAttribute('sandbox',
            'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox')
        expect(calls).toEqual(['POST'])
        await expect(page.locator('.guide-hero-note')).toContainText('a bot')
    })

    test('counts down after a sign of a person and starts by itself', async ({page}) => {
        const calls = await watchGuide(page, {body: {padUrl: PAD}})
        await page.goto('/?guide=1')
        await page.locator('.guide-hero').scrollIntoViewIfNeeded()
        await page.mouse.move(200, 200)
        await expect(page.getByText(/Your Etherpad guide joins in [1-4]…/)).toBeVisible({timeout: 4000})
        await expect(page.locator('iframe.guide-hero-frame')).toBeVisible({timeout: 8000})
        expect(calls).toEqual(['POST'])
    })

    for (const [name, reply, text] of [
        ['full', {status: 503, body: {full: true, padBase: 'https://demo.etherpad.org'}}, 'busy right now'],
        ['down', 'abort', "isn't available right now"],
        ['refusing this origin', {status: 403, body: {error: 'origin'}}, "isn't available right now"],
        ['a pad on another site', {body: {padUrl: 'https://evil.example/p/demo-AbCdEfGhIjKlMnOp'}}, "isn't available"],
        ['a pad url with extras', {body: {padUrl: `${PAD}?x=1`}}, "isn't available"],
    ] as const) {
        test(`falls back when the guide is ${name}`, async ({page}) => {
            await watchGuide(page, reply)
            await page.goto('/?guide=1')
            await page.getByRole('button', {name: 'Start now'}).click()
            await expect(hero(page).getByRole('status')).toContainText(text)
            await expect(page.locator('iframe')).toHaveCount(0)
            await expect(page.getByRole('link', {name: 'Open your own pad'})).toHaveAttribute('href', 'https://pad.etherpad.org/')
        })
    }

    test('with reduced motion there is no countdown, only Start now', async ({page}) => {
        await page.emulateMedia({reducedMotion: 'reduce'})
        const calls = await watchGuide(page, {body: {padUrl: PAD}})
        await page.goto('/?guide=1')
        await page.locator('.guide-hero').scrollIntoViewIfNeeded()
        await page.mouse.move(200, 200)
        await page.waitForTimeout(6500)
        await expect(page.getByText(/joins in/)).toHaveCount(0)
        expect(calls).toEqual([])
        await page.getByRole('button', {name: 'Start now'}).click()
        await expect(page.locator('iframe.guide-hero-frame')).toBeVisible()
    })
})
