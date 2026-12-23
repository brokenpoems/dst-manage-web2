import {http} from "../utils/http";

function getSelectedCluster() {
    const match = document.cookie.match(/(?:^|;\s*)dst_selected_cluster=([^;]*)/);
    return match ? decodeURIComponent(match[1]) : '';
}

async function listWorldTemplates() {
    const response = await http.get('/api/world/template/list', {
        timeout: 15000,
        cache: 'no-store',
        headers: {
            'Cluster': getSelectedCluster(),
        }
    })
    return response.data
}

async function getWorldTemplateDetail(key) {
    const response = await http.get('/api/world/template/detail', {
        params: {key},
        timeout: 15000,
        cache: 'no-store',
        headers: {
            'Cluster': getSelectedCluster(),
        }
    })
    return response.data
}

async function saveWorldTemplateDetail(payload) {
    const response = await http.post('/api/world/template/detail', payload, {
        timeout: 60000,
        headers: {
            'Cluster': getSelectedCluster(),
        }
    })
    return response.data
}

async function createWorldTemplate(payload) {
    const response = await http.post('/api/world/template/create', payload, {
        timeout: 60000,
        headers: {
            'Cluster': getSelectedCluster(),
        }
    })
    return response.data
}

async function updateWorldTemplate(payload) {
    const response = await http.post('/api/world/template/update', payload, {
        timeout: 60000,
        headers: {
            'Cluster': getSelectedCluster(),
        }
    })
    return response.data
}

async function deleteWorldTemplate(key) {
    const response = await http.post('/api/world/template/delete', {key}, {
        timeout: 15000,
        headers: {
            'Cluster': getSelectedCluster(),
        }
    })
    return response.data
}

async function renderClusterIniApi(cluster) {
    const response = await http.post('/api/world/clusterIni/render', {cluster}, {
        timeout: 15000,
        headers: {
            'Cluster': getSelectedCluster(),
        }
    })
    return response.data
}

async function parseClusterIniApi(content) {
    const response = await http.post('/api/world/clusterIni/parse', {content}, {
        timeout: 15000,
        headers: {
            'Cluster': getSelectedCluster(),
        }
    })
    return response.data
}

async function getWorldCreateMeta() {
    const response = await http.get('/api/world/create/meta', {
        timeout: 15000,
        cache: 'no-store',
        headers: {
            'Cluster': getSelectedCluster(),
        }
    })
    return response.data
}

async function createWorldArchive(payload) {
    const response = await http.post('/api/world/create', payload, {
        timeout: 120000,
        headers: {
            'Cluster': getSelectedCluster(),
        }
    })
    return response.data
}

export {
    listWorldTemplates,
    getWorldTemplateDetail,
    saveWorldTemplateDetail,
    createWorldTemplate,
    updateWorldTemplate,
    deleteWorldTemplate,
    renderClusterIniApi,
    parseClusterIniApi,
    getWorldCreateMeta,
    createWorldArchive,
}
