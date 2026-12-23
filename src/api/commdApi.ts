// @ts-ignore
import {http} from "../utils/http";

async function sendCommandApi(cluster: string, levelName: string, command: string) {
    const url = `/api/game/8level/command`
    const response = await http.post(url, {
        levelName,
        command
    }, {
        headers: {
            'Cluster': cluster,
        }
    })
    return response.data
}

async function tailServerLogApi(cluster: string, levelName: string, offset: number) {
    const response = await http.get('/api/game/level/server/log/tail', {
        params: {levelName, offset},
        headers: {
            'Cluster': cluster,
        }
    });
    return response.data
}

// 持续拉取命令执行后的新增日志，直到长时间无新内容或超时
async function followCommandOutput(
    cluster: string,
    levelName: string,
    offset: number,
    onUpdate: (text: string) => void,
    isCancelled: () => boolean,
) {
    let currentOffset = offset;
    let quietTicks = 0;
    const deadline = Date.now() + 6000;
    while (Date.now() < deadline && !isCancelled()) {
        await new Promise(resolve => setTimeout(resolve, 300));
        if (isCancelled()) break;
        try {
            const resp: any = await tailServerLogApi(cluster, levelName, currentOffset);
            if (resp && resp.code === 200 && resp.data) {
                const content = resp.data.content || '';
                currentOffset = Number(resp.data.offset ?? currentOffset);
                if (content) {
                    quietTicks = 0;
                    onUpdate(content);
                } else {
                    quietTicks++;
                    if (quietTicks >= 7) break;
                }
            } else {
                break;
            }
        } catch {
            quietTicks++;
            if (quietTicks >= 7) break;
        }
    }
}

export {
    sendCommandApi,
    tailServerLogApi,
    followCommandOutput,
}