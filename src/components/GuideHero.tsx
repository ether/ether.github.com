'use client'
// The live guide demo in the homepage hero (behind a flag, see HeroDemo).
//
// Nothing here talks to the network until the visitor starts a session: the placeholder is a
// local image. A session starts when the visitor clicks "Start now", or when a 5 s countdown
// reaches zero. The countdown only runs after a sign of a real person (pointer, scroll, touch or
// key), while the hero is on screen and the tab is visible and focused, so crawlers, link
// previews and people who leave at once don't use up the guide's few slots.
import {useCallback, useEffect, useRef, useState} from "react";
import full from '../assets/img/etherpad_full_features.png'
import {ETHERPAD_ORG, INSTALLATION_LINK} from "../Constants.ts";

/** The guide service. Build-time only (NEXT_PUBLIC_GUIDE_URL), never from the page URL. */
export const GUIDE_URL = (process.env.NEXT_PUBLIC_GUIDE_URL || 'https://guide.etherpad.org').replace(/\/+$/, '')
/**
 * Where demo pads live. A padUrl from the service is framed only if it starts with this and ends
 * in a demo pad id, so a broken or hijacked service can't put another page on etherpad.org.
 */
export const PAD_PREFIX = process.env.NEXT_PUBLIC_GUIDE_PAD_PREFIX || 'https://demo.etherpad.org/p/'
const PAD_ID = /^demo-[A-Za-z0-9_-]{16}$/
export const OPEN_PAD_URL = 'https://pad.etherpad.org/'
const COUNTDOWN_S = 5
const REQUEST_TIMEOUT_MS = 12_000

/** The pad URL, if it is a demo pad under PAD_PREFIX with nothing else on it; otherwise null. */
export const checkPadUrl = (raw: unknown): string | null => {
    if (typeof raw !== 'string' || !raw.startsWith(PAD_PREFIX)) return null
    if (!PAD_ID.test(raw.slice(PAD_PREFIX.length))) return null
    let u: URL
    try { u = new URL(raw) } catch { return null }
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
    if (u.search !== '' || u.hash !== '' || u.username !== '' || u.password !== '') return null
    if (u.href !== raw) return null
    return raw
}

type State =
    | {kind: 'waiting'}
    | {kind: 'starting'}
    | {kind: 'live', padUrl: string}
    | {kind: 'fallback', reason: 'busy' | 'down'}

const usePrefersReducedMotion = (): boolean => {
    const [reduce, setReduce] = useState(false)
    useEffect(() => {
        const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
        setReduce(mq.matches)
        const on = (e: MediaQueryListEvent) => setReduce(e.matches)
        mq.addEventListener('change', on)
        return () => mq.removeEventListener('change', on)
    }, [])
    return reduce
}

export const GuideHero = () => {
    const box = useRef<HTMLDivElement>(null)
    const [state, setState] = useState<State>({kind: 'waiting'})
    const [left, setLeft] = useState(COUNTDOWN_S)
    const [human, setHuman] = useState(false)
    const [inView, setInView] = useState(false)
    const [tabActive, setTabActive] = useState(false)
    const reduceMotion = usePrefersReducedMotion()
    const started = useRef(false)

    const start = useCallback(async () => {
        if (started.current) return
        started.current = true
        setState({kind: 'starting'})
        const ctl = new AbortController()
        const timer = setTimeout(() => ctl.abort(), REQUEST_TIMEOUT_MS)
        try {
            // No body and no custom headers: a simple CORS request, no preflight, no cookies.
            const res = await fetch(`${GUIDE_URL}/session`, {
                method: 'POST', mode: 'cors', credentials: 'omit', cache: 'no-store',
                referrerPolicy: 'no-referrer', signal: ctl.signal,
            })
            const body: unknown = await res.json().catch(() => null)
            const b = (body ?? {}) as {padUrl?: unknown, full?: unknown}
            const padUrl = res.ok ? checkPadUrl(b.padUrl) : null
            if (padUrl != null) setState({kind: 'live', padUrl})
            else setState({kind: 'fallback', reason: b.full === true ? 'busy' : 'down'})
        } catch {
            setState({kind: 'fallback', reason: 'down'})
        } finally {
            clearTimeout(timer)
        }
    }, [])

    // A sign of a real person, once.
    useEffect(() => {
        if (human) return
        const events = ['pointermove', 'pointerdown', 'scroll', 'touchstart', 'keydown', 'wheel'] as const
        const on = () => setHuman(true)
        events.forEach((e) => window.addEventListener(e, on, {passive: true, once: true}))
        return () => events.forEach((e) => window.removeEventListener(e, on))
    }, [human])

    // The hero is on screen (at least half of it).
    useEffect(() => {
        const el = box.current
        if (el == null || typeof IntersectionObserver === 'undefined') return
        const io = new IntersectionObserver(([e]) => setInView(e != null && e.isIntersecting), {threshold: 0.5})
        io.observe(el)
        return () => io.disconnect()
    }, [])

    // The tab is visible and focused.
    useEffect(() => {
        const check = () => setTabActive(document.visibilityState === 'visible' && document.hasFocus())
        check()
        document.addEventListener('visibilitychange', check)
        window.addEventListener('focus', check)
        window.addEventListener('blur', check)
        return () => {
            document.removeEventListener('visibilitychange', check)
            window.removeEventListener('focus', check)
            window.removeEventListener('blur', check)
        }
    }, [])

    // With reduced motion there is no countdown: the guide starts only on "Start now", so the
    // hero never swaps itself for a pad with text appearing in it unasked.
    const counting = state.kind === 'waiting' && !reduceMotion && human && inView && tabActive
    useEffect(() => {
        if (!counting) return
        const t = setTimeout(() => {
            if (left <= 1) void start()
            else setLeft(left - 1)
        }, 1000)
        return () => clearTimeout(t)
    }, [counting, left, start])

    return <div ref={box} className="guide-hero w-full max-w-[1000px] mx-auto px-2" data-state={state.kind}>
        {state.kind === 'live'
            ? <>
                <iframe
                    src={state.padUrl}
                    title="Your own Etherpad, with the Etherpad guide"
                    className="guide-hero-frame w-full h-[420px] md:h-[560px] rounded border-0"
                    // The pad is a separate site (demo.etherpad.org), so each flag only gives it
                    // what an Etherpad needs:
                    //   allow-scripts: the editor is JavaScript.
                    //   allow-same-origin: the pad keeps its own origin, so its author cookie
                    //     and socket.io connection work (it still can't read etherpad.org).
                    //   allow-forms: Etherpad's import and settings dialogs are forms.
                    //   allow-popups + allow-popups-to-escape-sandbox: links the guide types
                    //     (install pages) open in a normal new tab.
                    // No allow-top-navigation: the pad can never navigate etherpad.org away.
                    sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
                    referrerPolicy="no-referrer"
                    loading="eager"
                    allow="clipboard-write"
                />
                <p className="text-sm mt-2 dark:text-gray-300">
                    <a href={state.padUrl} target="_blank" rel="noopener" className="underline">Open this pad in its own tab</a>
                </p>
            </>
            : <div className="relative">
                {/* A screenshot, not a pad: nothing is loaded from the guide until the visitor starts. */}
                <img src={full.src} alt="A screenshot of Etherpad with plugins added"
                     className={`w-full h-[420px] md:h-[560px] object-cover object-left-top ${state.kind === 'fallback' ? '' : 'opacity-60'}`}/>
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4">
                    <div className="bg-white/95 dark:bg-gray-800/95 rounded-lg shadow-lg px-6 py-5 max-w-md dark:text-white">
                        {state.kind === 'fallback'
                            ? <>
                                <p className="text-lg font-bold mb-2" role="status">
                                    {state.reason === 'busy'
                                        ? 'The Etherpad guide is busy right now.'
                                        : "The Etherpad guide isn't available right now."}
                                </p>
                                <p className="mb-3">You can still try Etherpad on its own, or install it.</p>
                                <a className="download-button inline-block" href={OPEN_PAD_URL} target="_blank" rel="noopener">Open your own pad</a>
                                <ul className="text-sm mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1">
                                    <li><a className="underline" href={`${ETHERPAD_ORG}/etherpad-desktop`} target="_blank" rel="noopener">Desktop app</a></li>
                                    <li><a className="underline" href={INSTALLATION_LINK} target="_blank" rel="noopener">Install on a server</a></li>
                                    <li><a className="underline" href="#download">Downloads</a></li>
                                </ul>
                            </>
                            : <>
                                <p className="text-lg font-bold mb-3" aria-live="off">
                                    {state.kind === 'starting'
                                        ? 'Your Etherpad guide is joining…'
                                        : reduceMotion
                                            ? 'Try Etherpad with a guide'
                                            : `Your Etherpad guide joins in ${left}…`}
                                </p>
                                <button type="button"
                                        className="bg-[#596473] text-white font-bold rounded px-6 py-2 disabled:opacity-60"
                                        disabled={state.kind === 'starting'} onClick={() => void start()}>
                                    Start now
                                </button>
                            </>}
                    </div>
                </div>
            </div>}
        <p className="guide-hero-note text-sm mt-2 opacity-80 dark:text-gray-300">
            The guide is a bot: a small AI model on our own server picks from prepared answers.
            What you type isn&apos;t sent to any outside company.
        </p>
    </div>
}
