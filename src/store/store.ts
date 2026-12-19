import {create} from "zustand";
import {PluginResponseVal} from "./Plugin.ts";


export type FileNotPresentMetaData = {
    version: string,
    os: string,
    url: string,
    latestRelease: GHRelease
}


export type GHRelease = {
    url: string,
    assets_url: string,
    upload_url: string,
    html_url: string,
    id: number,
    author: {
        login: string,
        id: number,
        node_id: string,
        avatar_url: string,
        gravatar_id: string,
        url: string,
        html_url: string,
        followers_url: string,
        following_url: string,
        gists_url: string,
        starred_url: string,
        subscriptions_url: string,
        organizations_url: string,
        repos_url: string,
        events_url: string,
        received_events_url: string,
        type: string,
        site_admin: boolean
    },
    node_id: string,
    tag_name: string,
    target_commitish: string,
    name: string,
    draft: boolean,
    prerelease: boolean,
    created_at: string,
    published_at: string,
    assets: GHAsset[],
    tarball_url: string,
    zipball_url: string,
    body: string
}

export type GHAsset = {
    url: string,
        id: number,
    node_id: string,
    name: string,
    label: string,
    uploader: {
    login: string,
        id: number,
        node_id: string,
        avatar_url: string,
        gravatar_id: string,
        url: string,
        html_url: string,
        followers_url: string,
        following_url: string,
        gists_url: string,
        starred_url: string,
        subscriptions_url: string,
        organizations_url: string,
        repos_url: string,
        events_url: string,
        received_events_url: string,
        type: string,
        site_admin: boolean
},
    content_type: string,
        state: string,
    size: number,
    download_count: number,
    created_at: string,
    updated_at: string,
    browser_download_url: string
}


type PluginData = {
    list: PluginResponseVal[],
    keywords: [],
    searchKeyword: string,
    downloadMaxCount: number,
    downloadCount: number,
    downloadAverageCount: number,
    sortKey: string,
    filterOfficial: boolean,
    lastModified: number|null
} | undefined

function getFilteredPluginPages(pluginData: NonNullable<PluginData>, searchTerm: string): PluginResponseVal[][] {
    const filteredList = pluginData.list.filter(plugin =>
        (!pluginData.filterOfficial || plugin.official) &&
        (searchTerm.trim().length === 0 || plugin.name.toLowerCase().includes(searchTerm.toLowerCase()))
    ).toSorted((a, b) => {
        if (pluginData.sortKey === 'created') {
            const aCreated = Date.parse(a.created);
            const bCreated = Date.parse(b.created);
            if (Number.isNaN(aCreated)) {
                return Number.isNaN(bCreated) ? 0 : 1;
            } else if (Number.isNaN(bCreated)) {
                return -1;
            }
            return bCreated - aCreated;
        } else if (pluginData.sortKey === 'newest') {
            if (a.created === undefined) {
                return b.created === undefined ? 0 : 1;
            } else if (b.created === undefined) {
                return -1;
            }
            return a.created === b.created ? 0 : a.created < b.created ? 1 : -1;
        } else if (pluginData.sortKey === 'updated') {
            if (a.modified === undefined) {
                return b.modified === undefined ? 0 : 1;
            } else if (b.modified === undefined) {
                return -1;
            }
            return a.modified === b.modified ? 0 : a.modified < b.modified ? 1 : -1;
        }
        return (b.downloads || 0) - (a.downloads || 0);
    });

    const chunks: PluginResponseVal[][] = [];
    for (let i = 0; i < filteredList.length; i += 30) {
        chunks.push(filteredList.slice(i, i + 30));
    }
    return chunks;
}

type StoreType = {
    isDarkMode: boolean,
    toggleDarkMode: () => void,
    setDarkMode: (isDarkMode: boolean) => void,
    selectVersionWindow: boolean,
    setSelectVersionWindow: (selectVersionWindow: boolean) => void,
    releases: GHRelease[],
    setReleases: (releases: GHRelease[]) => void,
    fileNotPresentDialog: boolean,
    openFileNotPresentDialog: (fileNotPresentDialog: boolean) => void,
    fileNotPresentMetaData: FileNotPresentMetaData | undefined,
    setFileNotPresentMetaData: (fileNotPresentMetaData: FileNotPresentMetaData) => void,
    pluginSearchTerm: string,
    setPluginSearchTerm: (pluginSearchTerm: string) => void,
    pluginData: PluginData,
    setPluginData: (pluginData: NonNullable<PluginData>) => void,
    filteredPlugins: PluginResponseVal[][] // 30 entries per page,
    currentPage: number,
    setCurrentPage: (currentPage: number) => void,
    setOfficialOnly: (officialOnly: boolean) => void,
    setSortKey: (sortKey: string) => void
}


export const useUIStore = create<StoreType>((set, getState) => ({
    isDarkMode: true,
    toggleDarkMode: () => set(state => {
        document.documentElement.classList.toggle('dark')
        return {
            isDarkMode: !state.isDarkMode
        }
    }),
    setDarkMode: (dark: boolean) => set(() => {
        if (dark) {
            document.documentElement.classList.add('dark')
        } else {
            console.log('remove dark')
            document.documentElement.classList.remove('dark')
        }
        return {
            isDarkMode:dark
        }
    }),
    selectVersionWindow:false,
    setSelectVersionWindow: (selectVersionWindow: boolean) => set(() => {
        return {
            selectVersionWindow
        }
    }),
    releases: [],
    setReleases: (releases: GHRelease[]) => set(() => {
        return {
            releases
        }
    }),
    fileNotPresentDialog: false,
    openFileNotPresentDialog: (fileNotPresentDialog: boolean) => set(() => {
        return {
            fileNotPresentDialog
        }
    }),
    fileNotPresentMetaData:undefined,
    setFileNotPresentMetaData: (fileNotPresentMetaData: FileNotPresentMetaData) => set(() => {
      return {
            fileNotPresentMetaData
      }
    }),
    pluginSearchTerm: "",
    setPluginSearchTerm: (pluginSearchTerm: string) => {
        const pluginData = getState().pluginData;
        set({
            pluginSearchTerm,
            filteredPlugins: pluginData ? getFilteredPluginPages(pluginData, pluginSearchTerm) : [],
            currentPage: 0
        })
    },
    pluginData: undefined,
    filteredPlugins: [],

    setPluginData: (pluginData: NonNullable<PluginData>)=>{
        set({
            pluginData,
            filteredPlugins: getFilteredPluginPages(pluginData, getState().pluginSearchTerm),
            currentPage: 0
        })
    },
    currentPage: 0,
    setCurrentPage: (currentPage: number) => set({currentPage}),
    setOfficialOnly: (officialOnly: boolean) => {
        const currentData = getState().pluginData;
        if (!currentData) return;
        const pluginData = {...currentData, filterOfficial: officialOnly};
        set({
            pluginData,
            filteredPlugins: getFilteredPluginPages(pluginData, getState().pluginSearchTerm),
            currentPage: 0
        })
    },
    setSortKey: (sortKey: string) => {
        const currentData = getState().pluginData;
        if (!currentData) return;
        const pluginData = {...currentData, sortKey};
        set({
            pluginData,
            filteredPlugins: getFilteredPluginPages(pluginData, getState().pluginSearchTerm),
            currentPage: 0
        })
    }
}))
