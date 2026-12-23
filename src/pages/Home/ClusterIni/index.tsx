import React, { useEffect, useRef, useState } from "react";
import {Alert, Button, message, Modal, Skeleton} from "antd";
import {useTranslation} from "react-i18next";
import {useParams} from "react-router-dom";
import {parse} from "lua-json";

import {
    getAdminlistApi,
    getBlacklistApi,
    getClusterIniApi,
    getClusterIniRawApi,
    getConfigApplyStatusApi,
    getLevelListApi,
    getWhitelistApi,
    saveAdminlistApi,
    saveBlacklistApi,
    saveClusterIniApi,
    saveClusterIniRawApi,
    saveWhitelistApi,
    updateLevelsApi,
} from "../../../api/levelApi";
import type {ConfigApplyStatus} from "../../../api/levelApi";
import {getWorldCreateMeta} from "../../../api/worldTemplateApi.jsx";
import type {ClusterIniFormValues, ClusterIniResponse, LevelData} from "../../../type";
import {dstGameMod} from "../../../types/dst.ts";
import {ProCard} from "@ant-design/pro-components";
import style from "../../DstServerList/index.module.css";
import DstEmojiList from "../DstEomj/DstEmojiList.tsx";
import RoomSettingsPanel from "../../../components/RoomSettingsPanel.jsx";

const gameModeI18nKey: Record<string, string> = {
    endless: 'dst.gameMode.endless',
    survival: 'dst.gameMode.survival',
    wilderness: 'dst.gameMode.wilderness',
    lightsout: 'dst.gameMode.lightsout',
    lavaarena: 'dst.gameMode.lavaarena',
    quagmire: 'dst.gameMode.quagmire',
    OceanFishing: 'dst.gameMode.oceanFishing',
    starvingfloor: 'dst.gameMode.starvingFloor',
    customization: 'dst.gameMode.customization',
};

const rawFileNames = ['cluster.ini', 'cluster_token.txt', 'adminlist.txt', 'whitelist.txt', 'blacklist.txt'];

const splitLines = (text: string) => (text || '').split(/\r?\n/).map(item => item.trim()).filter(Boolean);

const ClusterIni: React.FC = () => {
    const {t} = useTranslation();
    const {cluster} = useParams<{cluster?: string}>();

    const [loading, setLoading] = useState<boolean>(false);
    const [saving, setSaving] = useState<boolean>(false);
    const [clusterIni, setClusterIni] = useState<ClusterIniFormValues>({});
    const [token, setToken] = useState<string>('');
    const [adminText, setAdminText] = useState<string>('');
    const [whiteText, setWhiteText] = useState<string>('');
    const [blackText, setBlackText] = useState<string>('');
    const [listSaving, setListSaving] = useState<string>('');
    const [rawFiles, setRawFiles] = useState<Record<string, string>>({});
    const [rawLoading, setRawLoading] = useState<boolean>(false);
    const [rawSavingKey, setRawSavingKey] = useState<string>('');
    const [configStatuses, setConfigStatuses] = useState<ConfigApplyStatus[]>([]);
    const [levels, setLevels] = useState<LevelData[]>([]);
    const [forgeModEnabled, setForgeModEnabled] = useState<boolean>(false);
    const prevGameModeRef = useRef<string>('');
    const [open, setOpen] = useState<boolean>(false);

    const checkForgeModEnabled = (list: LevelData[]) => list.some(level => {
        try {
            const modObject = parse(level.modoverrides || 'return {}');
            const entry = modObject?.['workshop-1938752683'] ?? modObject?.['1938752683'];
            return entry?.enabled === true;
        } catch {
            return false;
        }
    });

    const refreshConfigStatus = () => {
        getConfigApplyStatusApi().then(resp => {
            if (resp.code === 200 && resp.data) {
                setConfigStatuses(resp.data);
            }
        }).catch(() => {});
    };

    useEffect(() => {
        refreshConfigStatus();
        const timer = setInterval(refreshConfigStatus, 5000);
        return () => clearInterval(timer);
    }, [cluster]);

    useEffect(() => {
        let cancelled = false;
        getLevelListApi().then((resp) => {
            if (cancelled || resp?.code !== 200) return;
            const list = resp.data || [];
            setLevels(list);
            setForgeModEnabled(checkForgeModEnabled(list));
        }).catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [cluster]);

    const isKnownGameMode = (mode: string) => dstGameMod.some(item => item.name === mode);

    const loadClusterIni = async () => {
        try {
            const resp: ClusterIniResponse = await getClusterIniApi(cluster || "");
            if (resp.code !== 200) {
                message.warning(t('cluster.fetch.error'));
                return;
            }
            const serverData = resp.data.cluster;
            let formValues: ClusterIniFormValues = {...serverData};
            if (!isKnownGameMode(serverData.game_mode)) {
                formValues = {
                    ...formValues,
                    customization_mode: serverData.game_mode,
                    game_mode: 'customization',
                };
            }
            setClusterIni(formValues);
            setToken(resp.data.token || '');
            prevGameModeRef.current = serverData.game_mode;
        } catch {
            message.warning(t('cluster.fetch.error'));
        }
    };

    const loadNameLists = async () => {
        try {
            const [adminResp, whiteResp, blackResp] = await Promise.all([
                getAdminlistApi(cluster || ""),
                getWhitelistApi(cluster || ""),
                getBlacklistApi(cluster || ""),
            ]);
            if (adminResp?.code === 200) setAdminText((adminResp.data || []).join('\n'));
            if (whiteResp?.code === 200) setWhiteText((whiteResp.data || []).join('\n'));
            if (blackResp?.code === 200) setBlackText((blackResp.data || []).join('\n'));
        } catch {
            // ignore
        }
    };

    useEffect(() => {
        setLoading(true);
        Promise.all([loadClusterIni(), loadNameLists()]).finally(() => setLoading(false));
    }, [cluster]);

    const loadRawFiles = async () => {
        setRawLoading(true);
        try {
            const entries = await Promise.all(rawFileNames.map(async (fileName) => {
                const resp = await getClusterIniRawApi(cluster || "", fileName);
                return [fileName, resp?.code === 200 ? (resp.data || '') : ''];
            }));
            setRawFiles(Object.fromEntries(entries));
        } catch {
            message.warning('读取房间配置文件失败');
        } finally {
            setRawLoading(false);
        }
    };

    const updateRawFile = (fileName: string, value: string) => {
        setRawFiles(prev => ({...prev, [fileName]: value}));
    };

    const saveRawFile = async (fileName: string) => {
        setRawSavingKey(fileName);
        try {
            const content = rawFiles[fileName] ?? '';
            const resp = await saveClusterIniRawApi(cluster || "", content, fileName);
            if (resp?.code === 200) {
                message.success(t('cluster.save.ok'));
                refreshConfigStatus();
                if (fileName === 'cluster.ini') {
                    await loadClusterIni();
                } else if (fileName === 'cluster_token.txt') {
                    setToken(content);
                } else {
                    await loadNameLists();
                }
            } else {
                message.warning(t('cluster.save.error'));
                if (resp?.msg) message.warning(resp.msg);
            }
        } catch {
            message.error(t('cluster.save.error'));
        } finally {
            setRawSavingKey('');
        }
    };

    const saveNameList = async (kind: 'admin' | 'white' | 'black') => {
        setListSaving(kind);
        try {
            const text = kind === 'admin' ? adminText : kind === 'white' ? whiteText : blackText;
            const list = splitLines(text);
            const resp = kind === 'admin'
                ? await saveAdminlistApi(cluster || "", list)
                : kind === 'white'
                    ? await saveWhitelistApi(cluster || "", list)
                    : await saveBlacklistApi(cluster || "", list);
            if (resp?.code === 200) {
                message.success(t('cluster.save.ok'));
            } else {
                message.warning(t('cluster.save.error'));
                if (resp?.msg) message.warning(resp.msg);
            }
        } catch {
            message.error(t('cluster.save.error'));
        } finally {
            setListSaving('');
        }
    };

    const gameModeChoices = dstGameMod.map((item: { name: string; cn: string }) => {
        const label = t(gameModeI18nKey[item.name] || item.name);
        if (item.name === 'lavaarena' && !forgeModEnabled) {
            return {
                label: `${label}（需先启用 ReForged 熔炉模组）`,
                value: item.name,
                disabled: true,
            };
        }
        return {label, value: item.name};
    });

    const handleSave = async () => {
        const rawMode = clusterIni.game_mode || 'survival';
        const effectiveMode = rawMode === 'customization' && clusterIni.customization_mode
            ? clusterIni.customization_mode
            : rawMode;
        if (!(clusterIni.cluster_name || '').trim()) {
            message.warning(t('cluster.required.cluster_name'));
            return;
        }
        if (!token.trim()) {
            message.warning(t('cluster.required.cluster_token'));
            return;
        }
        if (effectiveMode === 'lavaarena' && !forgeModEnabled) {
            message.warning('请先在世界设置中启用 ReForged 熔炉模组，再选择熔炉游戏模式');
            return;
        }
        const isSpecialMode = effectiveMode === 'lavaarena' || effectiveMode === 'quagmire';
        if (isSpecialMode && prevGameModeRef.current !== effectiveMode) {
            const modeLabel = effectiveMode === 'lavaarena' ? '熔炉' : '暴食';
            try {
                let currentLevels = levels;
                if (!currentLevels.length) {
                    const levelResp = await getLevelListApi();
                    currentLevels = levelResp?.data || [];
                }
                const metaResp = await getWorldCreateMeta();
                const lua = metaResp?.data?.[effectiveMode];
                if (!lua) {
                    message.warning(`未获取到${modeLabel}世界规则配置，请刷新页面后重试`);
                    return;
                }
                const masterLevel = currentLevels.find(level => (level as any).isMaster) || currentLevels.find(level => level.uuid === 'Master');
                if (!masterLevel) {
                    message.warning(`未找到主世界，无法按${modeLabel}规则重新生成世界规则及世界生成`);
                    return;
                }
                const updatedLevels = currentLevels.map(level =>
                    level === masterLevel ? {...level, leveldataoverride: lua} : level);
                const updateResp = await updateLevelsApi({levels: updatedLevels});
                if (updateResp?.code !== 200) {
                    message.warning(updateResp?.msg || `按${modeLabel}规则重新生成世界规则失败`);
                    return;
                }
                setLevels(updatedLevels);
                message.success(`已按${modeLabel}规则重新生成主世界的世界规则及世界生成`);
            } catch {
                message.warning(`按${modeLabel}规则重新生成世界规则失败`);
                return;
            }
        }
        setSaving(true);
        try {
            const bodyCluster = {
                ...clusterIni,
                game_mode: effectiveMode,
                cluster_description: (clusterIni.cluster_description || '').replace(/\n/g, ''),
            };
            const resp = await saveClusterIniApi("", {
                cluster: bodyCluster,
                token: token,
            });
            if (resp.code === 200) {
                prevGameModeRef.current = effectiveMode;
                message.success(t('cluster.save.ok'));
                refreshConfigStatus();
            } else {
                message.warning(t('cluster.save.error'));
                if (resp.msg) message.warning(resp.msg);
            }
        } catch {
            message.error(t('cluster.save.error'));
        } finally {
            setSaving(false);
        }
    };

    const fileTabs = rawFileNames.map(fileName => ({
        key: fileName,
        fileName,
        value: rawFiles[fileName] ?? '',
        onChange: (value: string) => updateRawFile(fileName, value),
        loading: rawLoading,
        saving: rawSavingKey === fileName,
        onRefresh: loadRawFiles,
        onSave: () => saveRawFile(fileName),
        language: fileName.endsWith('.ini') ? 'ini' : 'plaintext',
    }));

    return (
        <div className={`${style.antInput}`}>
            <Modal title={t('cluster.emoji.title')} open={open} onCancel={() => setOpen(false)} footer={null}>
                <DstEmojiList/>
            </Modal>

            <Skeleton loading={loading} active>
                {(() => {
                    const needRestart = configStatuses.filter(item => item.running && item.needsRestart);
                    const runningList = configStatuses.filter(item => item.running);
                    if (needRestart.length > 0) {
                        return <Alert
                            type="warning"
                            showIcon
                            style={{marginBottom: 12}}
                            message={`房间设置已修改，需要重启以下世界后生效：${needRestart.map(item => item.levelName).join('、')}`}
                        />;
                    }
                    if (runningList.length > 0) {
                        return <Alert
                            type="success"
                            showIcon
                            style={{marginBottom: 12}}
                            message="房间设置已应用到运行中的世界"
                        />;
                    }
                    return null;
                })()}
                <ProCard
                    className={'scrollbar'}
                    style={{
                        height: 'calc(100vh - 120px)',
                        minHeight: '400px',
                    }}
                >
                    <RoomSettingsPanel
                        clusterIni={clusterIni}
                        onClusterChange={(patch: Record<string, unknown>) => setClusterIni(prev => ({...prev, ...patch}))}
                        gameModeChoices={gameModeChoices}
                        onGameModeChange={(value: string) => setClusterIni(prev => ({...prev, game_mode: value}))}
                        showIdentityFields
                        tokenField={{value: token, onChange: setToken}}
                        descriptionExtra={(
                            <Button type="link" size="small" onClick={() => setOpen(true)}>
                                {t('cluster.emoji.title')}
                            </Button>
                        )}
                        lists={{
                            admin: {
                                text: adminText,
                                onChange: setAdminText,
                                onSave: () => void saveNameList('admin'),
                                saving: listSaving === 'admin',
                            },
                            white: {
                                text: whiteText,
                                onChange: setWhiteText,
                                onSave: () => void saveNameList('white'),
                                saving: listSaving === 'white',
                            },
                            black: {
                                text: blackText,
                                onChange: setBlackText,
                                onSave: () => void saveNameList('black'),
                                saving: listSaving === 'black',
                            },
                        }}
                        files={fileTabs}
                        onSave={handleSave}
                        saving={saving}
                        onEnterEdit={loadRawFiles}
                    />
                </ProCard>
            </Skeleton>
        </div>
    );
};

export default ClusterIni;
