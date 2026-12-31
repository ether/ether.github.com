'use client'
// The hero picture, or the live guide demo when it's switched on. The guide is off unless the
// site is built with NEXT_PUBLIC_GUIDE_HERO=1 or the page is opened with ?guide=1, so merging
// this changes nothing on etherpad.org until the guide service is public.
import {useEffect, useState} from "react";
import gif from '../assets/img/etherpad_demo.gif'
import {GuideHero} from "./GuideHero.tsx";

export const guideHeroOn = (search: string): boolean =>
    process.env.NEXT_PUBLIC_GUIDE_HERO === '1' || new URLSearchParams(search).get('guide') === '1'

export const HeroDemo = () => {
    const [guide, setGuide] = useState(false)
    useEffect(() => setGuide(guideHeroOn(window.location.search)), [])
    if (guide) return <GuideHero/>
    return <img src={gif.src} alt="Show the editor and how fast you can collaborate with other people online."/>
}
