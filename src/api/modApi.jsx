import { http } from "../utils/http";

async function searchMod(lang, cluster,text, page, size) {

    const url = `/api/mod/search?text=${text}&page=${page}&size=${size}&lang=${lang}`
    const response = await http.get(url,{
        headers: {
            'Cluster': cluster,
        }
    })
    return response.data
}

async function getModInfo(lang,cluster,modId) {
    if (lang.includes('zh')) {
        lang = 'zh'
    }
    const url = `/api/mod/${modId}?lang=${lang}&view=summary`
    const response = await http.get(url,{
        timeout: 1000*60*10,
        headers: {
            'Cluster': cluster,
        }
    })
    return response.data
}

async function getModInfoAsync(lang,cluster,modId) {
    if (lang.includes('zh')) {
        lang = 'zh'
    }
    const url = `/api/mod/${modId}?lang=${lang}&view=summary&async=1`
    const response = await http.get(url,{
        timeout: 15000,
        headers: {
            'Cluster': cluster,
        }
    })
    return response.data
}

async function getModSubscribeProgress(jobId) {
    const url = `/api/mod/subscribe/progress?jobId=${encodeURIComponent(jobId)}`
    const response = await http.get(url,{timeout: 15000})
    return response.data
}

async function cancelModSubscribe(jobId) {
    const url = `/api/mod/subscribe/cancel?jobId=${encodeURIComponent(jobId)}`
    const response = await http.post(url, {}, {timeout: 15000})
    return response.data
}

async function deleteModInfo(cluster,modId) {
    const url = `/api/mod/${modId}`
    const response = await http.delete(url,{
        headers: {
            'Cluster': cluster,
        }
    })
    return response.data
}

async function getMyModInfoList(cluster) {
    const url = '/api/mod?view=summary'
    const response = await http.get(url,{
        headers: {
            'Cluster': cluster,
        }
    })
    return response.data
}

async function deleteStepupWorkshopApi(cluster) {
    const url = '/api/mod/setup/workshop'
    const response = await http.delete(url,{
        headers: {
            'Cluster': cluster,
        }
    })
    return response.data
}
async function updateModinfosApi(lang) {
    if (lang.includes('zh')) {
        lang = 'zh'
    }
    const url = `/api/mod/modinfo?lang=${lang}`
    const response = await http.put(url)
    return response.data
}


async function getModInfoFileApi(cluster,modId) {
    const url = `/api/mod/modinfo/${encodeURIComponent(modId)}`
    const response = await http.get(url,{
        headers: {
            'Cluster': cluster,
        }
    })
    return response.data
}

async function updateModApi(cluster,modId, lang) {
    if (lang.includes('zh')) {
        lang = 'zh'
    }
    const url = `/api/mod/${modId}?lang=${lang}&view=summary`
    const response = await http.put(url,{},{
        headers: {
            'Cluster': cluster,
        }
    })
    return response.data
}

async function addModInfoFileApi(cluster,data) {
    const url = `/api/mod/modinfo/file`
    const response = await http.post(url,data,{
        headers: {
            'Cluster': cluster,
        }
    })
    return response.data
}

async function getUgcModAcfApi(cluster, levelName) {
    const url = '/api/mod/ugc/acf'
    const response = await http.get(url,{
        params: {levelName},
        headers: {
            'Cluster': cluster,
        }
    })
    return response.data
}

async function deleteUgcModAcfFileApi(cluster, levelName, workshopId) {
    const url = '/api/mod/ugc'
    const response = await http.delete(url,{
        params: {levelName, workshopId},
        headers: {
            'Cluster': cluster,
        }
    })
    return response.data
}

async function getSubscribedCollections(cluster) {
    const url = '/api/collection/list'
    const response = await http.get(url,{
        headers: {
            'Cluster': cluster,
        }
    })
    return response.data
}

async function getCollectionMods(cluster, input) {
    const url = '/api/collection/mods'
    const response = await http.post(url, {input}, {
        timeout: 60000,
        headers: {
            'Cluster': cluster,
        }
    })
    return response.data
}

async function deleteCollectionRecord(cluster, collectionId) {
    const url = '/api/collection/record'
    const response = await http.delete(url, {
        params: {collectionId},
        headers: {
            'Cluster': cluster,
        }
    })
    return response.data
}

async function subscribeCollectionAsync(cluster, input) {
    const url = '/api/collection/subscribe?lang=zh&async=1'
    const response = await http.post(url, {input}, {
        timeout: 30000,
        headers: {
            'Cluster': cluster,
        }
    })
    return response.data
}

async function getModSubscribeJobs(cluster) {
    const response = await http.get('/api/mod/subscribe/jobs', {
        timeout: 15000,
        headers: {
            'Cluster': cluster,
        }
    })
    return response.data
}

async function cancelCollectionSubscribe(jobId) {
    const url = `/api/collection/cancel?jobId=${encodeURIComponent(jobId)}`
    const response = await http.post(url, null, {timeout: 15000})
    return response.data
}

async function deleteModSubscribeTask(jobId) {
    const url = `/api/mod/subscribe/delete?jobId=${encodeURIComponent(jobId)}`
    const response = await http.post(url, null, {timeout: 15000})
    return response.data
}

async function deleteCollectionSubscribeTask(jobId) {
    const url = `/api/collection/delete?jobId=${encodeURIComponent(jobId)}`
    const response = await http.post(url, null, {timeout: 15000})
    return response.data
}

async function getCollectionProgress(jobId) {
    const url = `/api/collection/progress?jobId=${encodeURIComponent(jobId)}`
    const response = await http.get(url, {timeout: 15000})
    return response.data
}

async function getCollectionJobs(cluster) {
    const response = await http.get('/api/collection/jobs', {
        timeout: 15000,
        headers: {
            'Cluster': cluster,
        }
    })
    return response.data
}

export {
    searchMod,getModInfo,getModInfoAsync,getModSubscribeProgress,cancelModSubscribe, getMyModInfoList,deleteModInfo,deleteStepupWorkshopApi,
    getModInfoFileApi,
    updateModApi,

    addModInfoFileApi,
    updateModinfosApi,

    getUgcModAcfApi,
    deleteUgcModAcfFileApi,
    getSubscribedCollections,
    getCollectionMods,
    deleteCollectionRecord,
    subscribeCollectionAsync,
    getCollectionProgress,
    getCollectionJobs,
    getModSubscribeJobs,
    cancelCollectionSubscribe,
    deleteModSubscribeTask,
    deleteCollectionSubscribeTask
}
