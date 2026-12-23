import {Alert, Button, Col, Image, message, Modal, Popconfirm, Row, Space, Tag} from "antd";
import { deleteDstMapPreviewApi, genDstMapApi, hasWalrusHutPlainsApi, mapExistsApi } from "../../api/dstDataApi.ts";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-expect-error
import { getLevelListApi } from "../../api/clusterLevelApi.jsx";
import { useEffect, useState } from "react";
import useIsMobile from "../../hooks/useIsMobile";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-expect-error
import {readLevelServerLogApi, sendCommandApi} from "../../api/levelApi";
import { useTranslation } from "react-i18next";
import i18next from "../../locales/i18n.tsx";
import { parse } from "lua-json";
import {Level} from "../../types";
import {useParams} from "react-router-dom";


type LevelDataOverride = {
    location?: string;
    overrides?: Record<string, string>;
};

function getLevelObject(value: string): LevelDataOverride {
    if (!value) return {};
    value = value.replace(/\n/g, "");
    try {
        return parse(value) as LevelDataOverride;
    } catch (error) {
        message.warning(i18next.t("level.warning.lua.error"));
        console.log(error);
        return {};
    }
}

export default () => {
    const { t } = useTranslation();
    const isMobile = useIsMobile();
    const {cluster} = useParams()

    const [levels, setLevels] = useState<Level[]>([]);
    const [imageUrls, setImageUrls] = useState<string[]>([]);
    const [generatedMap, setGeneratedMap] = useState<Record<string, boolean>>({});
    const [generating, setGenerating] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [hasWalrusHutPlainsMap, setHasWalrusHutPlainsMap] = useState<Record<string, boolean>>({});
    const [wasphive, setWasphive] = useState<string>();

    // 获取所有世界列表（使用 getLevelObject 解析 leveldataoverride）
    const fetchLevels = async () => {
        try {
            const resp = await getLevelListApi();
            if (resp.code === 200) {
                const newLevels: Level[] = resp.data.map((l: any) => {
                    // leveldataoverride 可能为空、"return {}" 等
                    const raw = (l.leveldataoverride && l.leveldataoverride.trim()) ? l.leveldataoverride : "";
                    let location: string = "forest"; // 默认 forest（和你之前逻辑一致）
                    try {
                        const parsed = getLevelObject(raw);
                        if (parsed && parsed.location) {
                            location = parsed.location;
                        } else {
                            // parsed 没有 location 时保持默认 forest（不依赖 uuid 判定）
                            // 如果你想在解析失败时根据 uuid 做兜底，可以在这里改成：
                            // location = l.uuid === "Caves" ? "cave" : "forest"
                        }
                    } catch (e) {
                        console.warn(`解析 leveldataoverride 失败: ${l.levelName}`, e);
                    }

                    return {
                        levelName: l.levelName,
                        uuid: l.uuid,
                        location: location as Level["location"],
                    };
                });

                setLevels(newLevels);
                const existsPairs = await Promise.all(newLevels.map(async l => {
                    try {
                        const existsResp: any = await mapExistsApi(l.uuid);
                        return [l.uuid, !!(existsResp && existsResp.code === 200 && existsResp.data && existsResp.data.exists)] as [string, boolean];
                    } catch {
                        return [l.uuid, false] as [string, boolean];
                    }
                }));
                const existsMap: Record<string, boolean> = {};
                existsPairs.forEach(([uuid, exists]) => {
                    existsMap[uuid] = exists;
                });
                setGeneratedMap(existsMap);
                setImageUrls(newLevels.map(l => existsMap[l.uuid] ? `/api/dst/map/image?levelName=${l.uuid}&t=${Date.now()}` : ''));

                // 仅对 location === 'forest' 的世界查询海象平原
                await Promise.all(
                    newLevels
                        .filter(l => l.location === "forest")
                        .map(l => fetchHasWalrusHutPlainsApi(l.uuid))
                );
            } else {
                message.error(t('dstData.map.fetchLevelsError'));
            }
        } catch (err) {
            console.error("获取世界列表失败", err);
            message.error(t('dstData.map.fetchLevelsError'));
        }
    };

    // 获取某个世界是否存在海象平原
    const fetchHasWalrusHutPlainsApi = async (clusterName: string) => {
        try {
            const resp = await hasWalrusHutPlainsApi(clusterName);
            if (resp.code === 200) {
                setHasWalrusHutPlainsMap(prev => ({ ...prev, [clusterName]: resp.data }));
            }
        } catch (err) {
            console.error(`查询海象平原失败: ${clusterName}`, err);
        }
    };

    useEffect(() => {
        fetchLevels();
    }, []);

    // 生成地图预览：未生成时先确认，已生成后再次点击直接刷新
    const generateMaps = async () => {
        if (!levels.length || generating) return;
        const allExists = levels.every(l => !!generatedMap[l.uuid]);
        if (!allExists) {
            const confirmed = await new Promise<boolean>(resolve => {
                Modal.confirm({
                    title: '生成预览',
                    content: '是否生成预览？',
                    okText: t('panel.y'),
                    cancelText: t('panel.n'),
                    onOk: () => resolve(true),
                    onCancel: () => resolve(false),
                });
            });
            if (!confirmed) return;
        }
        setGenerating(true);
        try {
            const targets = allExists ? levels : levels.filter(l => !generatedMap[l.uuid]);
            const results = await Promise.all(targets.map(l => genDstMapApi(l.uuid)));
            const succeeded = targets.filter((l, idx) => results[idx] && (results[idx] as any).code === 200);
            const failed = succeeded.length !== targets.length;
            if (succeeded.length > 0) {
                const nextGenerated = {...generatedMap};
                succeeded.forEach(l => {
                    nextGenerated[l.uuid] = true;
                });
                setGeneratedMap(nextGenerated);
                setImageUrls(prev => levels.map((l, idx) => nextGenerated[l.uuid]
                    ? `/api/dst/map/image?levelName=${l.uuid}&t=${Date.now()}`
                    : (prev[idx] || '')));
            }
            if (failed) {
                message.warning(t('dstData.map.generateFailed'));
            } else {
                message.success(t('dstData.map.generateSuccess'));
            }
            if (succeeded.length > 0) {
                // 生成成功后仅对 forest 世界重新查询海象平原
                await Promise.all(
                    levels
                        .filter(l => l.location === "forest")
                        .map(l => fetchHasWalrusHutPlainsApi(l.uuid))
                );
            }
        } catch (err) {
            console.error("生成地图失败", err);
            message.error(t('dstData.map.generateError'));
        } finally {
            setGenerating(false);
        }
    };

    // 删除当前存档已生成的地图预览
    const deleteMaps = async () => {
        if (deleting) return;
        setDeleting(true);
        try {
            const resp: any = await deleteDstMapPreviewApi();
            if (resp && resp.code === 200) {
                const cleared: Record<string, boolean> = {};
                levels.forEach(l => {
                    cleared[l.uuid] = false;
                });
                setGeneratedMap(cleared);
                setImageUrls(levels.map(() => ''));
                message.success(t('dstData.map.deleteSuccess'));
            } else {
                message.error(`${t('dstData.map.deleteError')}: ${resp?.msg || t('dstData.map.unknownError')}`);
            }
        } catch (err) {
            console.error("删除地图预览失败", err);
            message.error(t('dstData.map.deleteError'));
        } finally {
            setDeleting(false);
        }
    };

    const hasGeneratedMap = levels.some(l => !!generatedMap[l.uuid]);

    // 重置世界
    const resetWorld = async (cluster: string, levelName: string) => {
        try {
            const resp = await sendCommandApi(cluster, levelName, "c_regenerateshard()");
            if (resp.code === 200) {
                message.success(t('dstData.map.resetSuccess', {levelName}));
            } else {
                message.error(`${t('dstData.map.resetError', {levelName})}: ${resp.msg || t('dstData.map.unknownError')}`);
            }
        } catch (err) {
            console.error("重置世界失败", err);
            message.error(t('dstData.map.resetError', {levelName}));
        }
    };

    const fetchWasphive = async (cluster: string, levelName: string) =>{
        await sendCommandApi(cluster, levelName, "c_countprefabs(\"wasphive\")")
        const resp = await readLevelServerLogApi(cluster, levelName, 100)
        if (resp.code === 200) {
            const lines = (resp.data || []) as string[]
            lines.forEach(line=>{
                if (line.includes('wasphives in the world.')) {
                    const splits = line.split(" ")
                    if (splits.length > 3) {
                        setWasphive(splits[3])
                    }
                }
            })
        }
    }

    useEffect(() => {
        fetchWasphive(cluster||'', "Master")
    }, []);

    return (
        <>
            <div>
                <Space size={24} wrap>
                    <Button type="primary" loading={generating} onClick={generateMaps}>
                        生成预览
                    </Button>
                    <Popconfirm
                        title={t('dstData.map.deleteConfirmTitle')}
                        description={t('dstData.map.deleteConfirmDesc')}
                        onConfirm={deleteMaps}
                        okText={t('panel.y')}
                        cancelText={t('panel.n')}
                        disabled={!hasGeneratedMap || deleting}
                    >
                        <Button danger loading={deleting} disabled={!hasGeneratedMap || deleting}>
                            {t('dstData.map.deletePreview')}
                        </Button>
                    </Popconfirm>
                    <div>
                        {levels.map(l => (
                            l.location === "forest" && (
                                <Space size={12} wrap>
                                    <Tag
                                        key={l.uuid}
                                        color={hasWalrusHutPlainsMap[l.uuid] ? "blue" : "red"}
                                    >
                                        {l.levelName} {hasWalrusHutPlainsMap[l.uuid] ? t('dstData.map.hasWalrusPlains') : t('dstData.map.noWalrusPlains')}
                                    </Tag>
                                    <Tag color={'blue'}>{t('dstData.map.killerBeeCount', {count: wasphive})}</Tag>
                                </Space>
                            )
                        ))}
                    </div>
                </Space>
                <br />
                <br />
                <Alert
                    type="info"
                    message={t('dstData.map.firstGenerateTip')}
                    closable
                />
            </div>
            <br />
            <Row gutter={[16, 16]}>
                {levels.map((l, idx) => (
                    <Col xs={24} sm={24} md={12} lg={12} xl={12}>
                    <div key={l.uuid} style={{ textAlign: "center" }}>
                        <Image
                            width={isMobile ? 300 : 502}
                            height={isMobile ? 300 : 502}
                            src={imageUrls[idx] || undefined}
                            placeholder={<div style={{
                                width: isMobile ? 300 : 502,
                                height: isMobile ? 300 : 502,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                border: '1px dashed rgba(127,127,127,.4)',
                                borderRadius: 8,
                                color: 'rgba(127,127,127,.9)',
                            }}>地图生成中或暂无可预览地图</div>}
                        />
                        <br />
                        <Popconfirm
                            title={t('panel.regenerate')}
                            description={t('dstData.map.resetConfirmDesc')}
                            onConfirm={() => resetWorld(cluster || 'Master', l.uuid)} // ⚠️ 这里 cluster 先写死
                            okText={t('panel.y')}
                            cancelText={t('panel.n')}
                        >
                            <Button
                                size="small"
                                type="primary"
                                danger
                                style={{ marginTop: 8 }}
                            >
                                {t('panel.regenerate')}
                            </Button>
                        </Popconfirm>
                    </div>
                    </Col>
                ))}
            </Row>
        </>
    );
};
