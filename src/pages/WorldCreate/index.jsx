import React, {useEffect, useState} from 'react';
import axios from 'axios';
import {useNavigate} from 'react-router-dom';
import {
    Alert,
    Button,
    Card,
    Divider,
    Empty,
    Form,
    Input,
    message,
    Modal,
    Select,
    Space,
    Spin,
    Switch,
    Tabs,
    Tag,
    Typography
} from 'antd';
import {dstGameMod} from '../../types/dst.ts';
import {WorldFilesEditor, TemplateSelectorEditor, isForgeModEnabled, syncLuaJitModoverrides, checkLuaJitReadyForEnable, isLuaJitOptionSection} from '../WorldTemplate/index.jsx';
import RoomSettingsPanel from '../../components/RoomSettingsPanel.jsx';
import useDraftRoomFiles from '../../hooks/useDraftRoomFiles.js';
import {
    createWorldArchive,
    getWorldCreateMeta,
    getWorldTemplateDetail,
} from '../../api/worldTemplateApi.jsx';

const roomGridStyle = {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
    columnGap: 16,
};

function splitLineList(text) {
    return (text || '').split('\n').map(item => item.trim()).filter(Boolean);
}

function generateRandomPassword() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
    let password = '';
    const random = typeof crypto !== 'undefined' && crypto.getRandomValues
        ? crypto.getRandomValues(new Uint8Array(12))
        : null;
    for (let i = 0; i < 12; i++) {
        password += chars[(random ? random[i] : Math.floor(Math.random() * 256)) % chars.length];
    }
    return password;
}

export default function WorldCreatePage() {
    const navigate = useNavigate();
    const [meta, setMeta] = useState(null);
    const [loading, setLoading] = useState(true);
    const [templateLoading, setTemplateLoading] = useState(false);
    const [creating, setCreating] = useState(false);
    const [clusterName, setClusterName] = useState('');
    const [token, setToken] = useState('');
    const [templateKey, setTemplateKey] = useState('standard');
    const [detail, setDetail] = useState(null);
    const [adminText, setAdminText] = useState('');
    const [whiteText, setWhiteText] = useState('');
    const [blackText, setBlackText] = useState('');
    const [dstWorldSetting, setDstWorldSetting] = useState(null);
    const [porklandSetting, setPorklandSetting] = useState({});
    const [luajitSchema, setLuajitSchema] = useState([]);
    const [addWorldOpen, setAddWorldOpen] = useState(false);
    const [addWorldName, setAddWorldName] = useState('');
    const [addWorldType, setAddWorldType] = useState('forest');
    const [activeWorld, setActiveWorld] = useState('');

    async function loadWorldSettings() {
        if (dstWorldSetting) return;
        try {
            const [{data: worldSetting}, {data: porkland}] = await Promise.all([
                axios.get('/misc/dst_world_setting.json'),
                axios.get('/misc/porkland_setting.json').catch(() => ({data: {}})),
            ]);
            setDstWorldSetting(worldSetting);
            setPorklandSetting(porkland || {});
        } catch (error) {
            message.warning('加载世界设置数据失败');
        }
    }

    async function loadLuaJitSchema() {
        try {
            const {data: resp} = await axios.get('/api/luajit/options');
            if (resp?.code === 200) {
                setLuajitSchema(resp.data?.configuration_options || []);
            }
        } catch (error) {
            setLuajitSchema([]);
        }
    }

    async function loadTemplateDetail(key, options = {}) {
        if (!key) return;
        setTemplateLoading(true);
        try {
            await Promise.all([loadWorldSettings(), loadLuaJitSchema()]);
            const resp = await getWorldTemplateDetail(key);
            if (resp?.code !== 200) {
                message.warning(resp?.msg || '获取存档模板失败');
                setDetail(null);
                return;
            }
            const data = resp.data || {};
            const cluster = {...(data.cluster || {})};
            // 新建存档每次加载模板都重新生成独立的随机房间密码，模板不保存密码
            cluster.cluster_password = generateRandomPassword();
            if (options.clusterName) {
                cluster.cluster_name = options.clusterName;
            } else if (!cluster.cluster_name) {
                cluster.cluster_name = data.name || key;
            }
            const normalizedWorlds = syncLuaJitModoverrides(
                data.worlds || [],
                !!data.luajitEnabled,
                data.luajitOptions || {},
            );
            setDetail({
                key: data.key || key,
                standard: !!data.standard,
                worlds: normalizedWorlds,
                cluster,
                luajitEnabled: !!data.luajitEnabled,
                luajitOptions: data.luajitOptions || {},
                flPatchEnabled: !!data.flPatchEnabled,
                flPatchConfig: data.flPatchConfig || '',
                flPatchCpuConfig: data.flPatchCpuConfig || '',
            });
            setActiveWorld((normalizedWorlds || [])[0]?.name || '');
            setAdminText((data.adminlist || []).join('\n'));
            setWhiteText((data.whitelist || []).join('\n'));
            setBlackText((data.blacklist || []).join('\n'));
        } catch (error) {
            message.warning(error?.response?.data?.msg || error?.message || '获取存档模板失败');
            setDetail(null);
        } finally {
            setTemplateLoading(false);
        }
    }

    async function init() {
        setLoading(true);
        try {
            const resp = await getWorldCreateMeta();
            if (resp?.code !== 200 || !resp.data) {
                message.warning(resp?.msg || '获取新建存档配置失败');
                return;
            }
            const data = resp.data;
            setMeta(data);
            const suggested = data.suggestedCluster || '';
            setClusterName(suggested);
            setToken(data.token || '');
            const available = (data.templates || []).filter(item => item.available);
            const preferred = available.find(item => item.key === 'standard') || available[0];
            if (preferred) {
                setTemplateKey(preferred.key);
                await loadTemplateDetail(preferred.key, {clusterName: suggested});
            }
        } catch (error) {
            message.warning(error?.response?.data?.msg || error?.message || '获取新建存档配置失败');
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        void init();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const updateDetail = (patch) => {
        setDetail(prev => prev ? {...prev, ...patch} : prev);
    };
    const updateCluster = (patch) => {
        setDetail(prev => prev ? {...prev, cluster: {...(prev.cluster || {}), ...patch}} : prev);
    };
    const updateWorld = (name, patch) => {
        setDetail(prev => prev ? {
            ...prev,
            worlds: (prev.worlds || []).map(world => world.name === name ? {...world, ...patch} : world),
        } : prev);
    };

    const updateLuaJitEnabled = async (enabled) => {
        if (enabled) {
            const ready = await checkLuaJitReadyForEnable();
            if (!ready) return;
        }
        setDetail(prev => prev ? {
            ...prev,
            luajitEnabled: enabled,
            worlds: syncLuaJitModoverrides(prev.worlds || [], enabled, prev.luajitOptions || {}),
        } : prev);
    };

    const updateLuaJitOption = (name, value) => {
        setDetail(prev => {
            if (!prev) return prev;
            const luajitOptions = {...(prev.luajitOptions || {}), [name]: value};
            return {
                ...prev,
                luajitOptions,
                worlds: prev.luajitEnabled
                    ? syncLuaJitModoverrides(prev.worlds || [], true, luajitOptions)
                    : prev.worlds,
            };
        });
    };

    const handleSyncModoverridesFromMaster = () => {
        if (!detail) return;
        const worlds = detail.worlds || [];
        const master = worlds.find(world => world.name === 'Master');
        if (!master) {
            message.warning('未找到主世界 Master，无法同步主机模组');
            return;
        }
        const targets = worlds.filter(world => world.name !== 'Master');
        if (!targets.length) {
            message.info('没有需要同步的其他世界');
            return;
        }
        const masterModoverrides = master.modoverrides || 'return {}';
        updateDetail({
            worlds: worlds.map(world => world.name === 'Master'
                ? world
                : {...world, modoverrides: masterModoverrides}),
        });
        const names = targets.map(world => world.name).join('、');
        message.success(`已同步主机模组（启用状态与模组配置）到 ${targets.length} 个世界：${names}，创建存档后生效`);
    };

    const handleAddWorld = () => {
        if (!detail) return;
        const worldName = addWorldName.trim();
        if (!/^[A-Za-z0-9_-]{1,64}$/.test(worldName)) {
            message.warning('世界名称只能包含字母、数字、下划线和短横线（1-64位）');
            return;
        }
        const worlds = detail.worlds || [];
        if (worlds.some(world => world.name === worldName)) {
            message.warning('世界名称已存在');
            return;
        }
        const lua = addWorldType === 'lavaarena'
            ? meta?.lavaarena
            : addWorldType === 'quagmire'
                ? meta?.quagmire
                : (addWorldType === 'cave' ? meta?.standardCave : meta?.standardForest);
        if (!lua) {
            message.warning('未获取到世界配置模板，请刷新页面后重试');
            return;
        }
        const maxPort = worlds.reduce((max, world) => Math.max(max, Number(world.server_ini?.server_port) || 0), 10998);
        const maxId = worlds.reduce((max, world) => Math.max(max, Number(world.server_ini?.id) || 0), 10000);
        const isMaster = worldName === 'Master';
        const newWorld = {
            name: worldName,
            leveldataoverride: lua,
            modoverrides: 'return {}',
            server_ini: {
                server_port: isMaster ? 10999 : maxPort + 1,
                is_master: isMaster,
                name: worldName,
                id: isMaster ? 10000 : maxId + 10,
                encode_user_path: true,
                authentication_port: 8766,
                master_server_port: 27016,
            },
        };
        const resolvedWorld = detail.luajitEnabled
            ? syncLuaJitModoverrides([newWorld], true, detail.luajitOptions || {})[0]
            : newWorld;
        updateDetail({worlds: [...worlds, resolvedWorld]});
        setActiveWorld(worldName);
        setAddWorldOpen(false);
        setAddWorldName('');
        setAddWorldType('forest');
    };

    const handleRemoveWorld = (targetKey) => {
        if (!detail) return;
        const worldName = String(targetKey);
        const remaining = (detail.worlds || []).filter(world => world.name !== worldName);
        updateDetail({worlds: remaining});
        if ((activeWorld || detail.worlds?.[0]?.name) === worldName) {
            setActiveWorld(remaining[0]?.name || '');
        }
    };

    const handleSaveNameList = (text, setter, label) => {
        const lines = Array.from(new Set(splitLineList(text)));
        setter(lines.join('\n'));
        message.success(`${label}已保存，创建存档时生效`);
    };

    async function handleSubmit() {
        if (!detail) return;
        const name = clusterName.trim();
        if (!/^[A-Za-z0-9_-]{1,64}$/.test(name)) {
            message.warning('存档目录名只能包含字母、数字、下划线和短横线（1-64位）');
            return;
        }
        if (!detail.worlds || detail.worlds.length === 0) {
            message.warning('当前模板没有可用的世界配置');
            return;
        }
        if (!detail.worlds.some(world => world.name === 'Master')) {
            message.warning('缺少主世界（Master）配置，请先在「世界设置」中重新添加 Master 世界');
            return;
        }
        if (!token.trim()) {
            message.warning('请输入令牌');
            return;
        }
        setCreating(true);
        try {
            const resp = await createWorldArchive({
                cluster: name,
                token: token.trim(),
                template: templateKey,
                caves: detail.worlds.some(world => world.name === 'Caves'),
                clusterIni: detail.cluster || {},
                adminlist: splitLineList(adminText),
                whitelist: splitLineList(whiteText),
                blacklist: splitLineList(blackText),
                worlds: detail.worlds.map(world => ({
                    name: world.name,
                    leveldataoverride: world.leveldataoverride || 'return {}',
                    modoverrides: world.modoverrides || 'return {}',
                    server_ini: world.server_ini,
                })),
                luajitEnabled: !!detail.luajitEnabled,
                luajitOptions: detail.luajitOptions || {},
                flPatchEnabled: !!detail.flPatchEnabled,
                flPatchConfig: detail.flPatchConfig || '',
                flPatchCpuConfig: detail.flPatchCpuConfig || '',
            });
            if (resp?.code !== 200) {
                message.warning(resp?.msg || '创建存档失败');
                return;
            }
            message.success('创建存档成功');
            if (resp.data?.warning) {
                message.warning(resp.data.warning, 8);
            }
            navigate('/levels/levels');
        } catch (error) {
            message.warning(error?.response?.data?.msg || error?.message || '创建存档失败');
        } finally {
            setCreating(false);
        }
    }

    const clusterIni = detail?.cluster || {};
    const forgeModEnabled = isForgeModEnabled(detail?.worlds);
    const gameModeChoices = dstGameMod.map(item => {
        const option = {label: item.cn || item.name, value: item.name};
        if (item.name === 'lavaarena' && !forgeModEnabled) {
            return {...option, label: `${option.label}（需先启用 ReForged 熔炉模组）`, disabled: true};
        }
        return option;
    });

    const applySpecialWorldRule = (mode) => {
        const label = mode === 'lavaarena' ? '熔炉' : '暴食';
        const lua = mode === 'lavaarena' ? meta?.lavaarena : meta?.quagmire;
        if (!lua) {
            message.warning(`未获取到${label}世界规则配置，请刷新页面后重试`);
            return;
        }
        const worlds = detail?.worlds || [];
        if (!worlds.some(world => world.name === 'Master')) {
            message.warning(`未找到主世界 Master，无法按${label}规则重新生成世界规则及世界生成`);
            return;
        }
        updateDetail({
            worlds: worlds.map(world => world.name === 'Master'
                ? {...world, leveldataoverride: lua}
                : world),
        });
        setActiveWorld('Master');
        message.success(`已按${label}规则重新生成 Master 世界的世界规则及世界生成`);
    };

    const handleGameModeChange = (value) => {
        if (value === 'lavaarena' && !forgeModEnabled) {
            message.warning('请先在世界设置中启用 ReForged 熔炉模组，再选择熔炉游戏模式');
            return;
        }
        updateCluster({game_mode: value});
        if (value === 'lavaarena' || value === 'quagmire') {
            applySpecialWorldRule(value);
        }
    };
    const draftRoomFiles = useDraftRoomFiles({
        cluster: clusterIni,
        onApplyCluster: (next) => updateDetail({cluster: next}),
        tokenText: token,
        onTokenChange: setToken,
        adminText,
        onAdminChange: setAdminText,
        whiteText,
        onWhiteChange: setWhiteText,
        blackText,
        onBlackChange: setBlackText,
    });

    const templateOptions = (meta?.templates || []).map(item => ({
        label: `${item.name || item.key}${item.standard ? '（标准）' : ''}${item.available ? '' : '（未安装）'}`,
        value: item.key,
        disabled: !item.available,
    }));

    const configTabs = detail ? [
        {
            key: 'room',
            label: '房间设置',
            children: <div>
                <RoomSettingsPanel
                    clusterIni={clusterIni}
                    onClusterChange={updateCluster}
                    gameModeChoices={gameModeChoices}
                    onGameModeChange={handleGameModeChange}
                    showIdentityFields
                    tokenField={{value: token, onChange: setToken}}
                    lists={{
                        admin: {
                            text: adminText,
                            onChange: setAdminText,
                            onSave: () => handleSaveNameList(adminText, setAdminText, '管理员列表'),
                        },
                        white: {
                            text: whiteText,
                            onChange: setWhiteText,
                            onSave: () => handleSaveNameList(whiteText, setWhiteText, '白名单列表'),
                        },
                        black: {
                            text: blackText,
                            onChange: setBlackText,
                            onSave: () => handleSaveNameList(blackText, setBlackText, '黑名单列表'),
                        },
                    }}
                    files={draftRoomFiles.files}
                    onEnterEdit={draftRoomFiles.handleEnterEdit}
                />
            </div>,
        },
        {
            key: 'worlds',
            label: '世界设置',
            children: (detail.worlds && detail.worlds.length > 0)
                ? <Tabs
                    type="editable-card"
                    activeKey={activeWorld || detail.worlds[0]?.name}
                    onChange={setActiveWorld}
                    onEdit={(targetKey, action) => {
                        if (action === 'add') {
                            setAddWorldName('');
                            setAddWorldType('forest');
                            setAddWorldOpen(true);
                        } else {
                            handleRemoveWorld(targetKey);
                        }
                    }}
                    items={detail.worlds.map(world => ({
                        key: world.name,
                        label: world.name,
                        closable: true,
                        children: <WorldFilesEditor
                            world={world}
                            dstWorldSetting={dstWorldSetting}
                            porklandSetting={porklandSetting}
                            worldRules={meta}
                            onChange={patch => updateWorld(world.name, patch)}
                            onSyncFromMaster={handleSyncModoverridesFromMaster}
                        />,
                    }))}
                />
                : <Empty description="模板中没有可编辑的世界配置">
                    <Button
                        type="primary"
                        onClick={() => {
                            setAddWorldName('');
                            setAddWorldType('forest');
                            setAddWorldOpen(true);
                        }}
                    >添加世界</Button>
                </Empty>,
        },
        {
            key: 'selector',
            label: '多层选择器',
            children: <TemplateSelectorEditor
                worlds={detail.worlds || []}
                targetLabel="存档"
                onChangeWorlds={worlds => updateDetail({worlds})}
            />,
        },
        {
            key: 'luajit',
            label: 'LuaJIT 加速',
            forceRender: true,
            children: <div style={{maxWidth: 760}}>
                        <Alert
                            type="info"
                            showIcon
                            style={{marginBottom: 16}}
                            message="LuaJIT 注入器与加速模组的全局安装、更新、上传位于「系统设置」"
                            description="此处配置新存档的 LuaJIT 启用状态与加速模组选项；创建存档时会自动写入各世界模组配置并切换为 LuaJIT 启动。"
                        />
                        <Form layout="vertical">
                            <Form.Item label="启用 LuaJIT 加速">
                                <Switch
                                    checked={!!detail.luajitEnabled}
                                    onChange={checked => updateLuaJitEnabled(checked)}
                                />
                            </Form.Item>
                        </Form>
                        {detail.luajitEnabled && <div>
                            {luajitSchema.map((item, index) => {
                                if (isLuaJitOptionSection(item)) {
                                    const title = item.label || item.name || '';
                                    if (!title) return null;
                                    return <Divider key={`luajit-section-${index}`} orientation="left" plain
                                                    style={{margin: '14px 0 8px'}}>
                                        <span style={{fontSize: 14, fontWeight: 600}}>{title}</span>
                                    </Divider>;
                                }
                                if (!item) return null;
                                const name = item.name || '';
                                if (!name || name === 'EnableProfilerNative' || name.startsWith('SECTION_')) return null;
                                const options = Array.isArray(item.options) ? item.options : [];
                                if (options.length === 1 && !options[0]?.description) return null;
                                const currentValue = detail.luajitOptions?.[name] ?? item.default;
                                return <Form.Item
                                    key={name}
                                    label={typeof item.label === 'string' && item.label ? item.label : (typeof item.description === 'string' && item.description ? item.description : name)}
                                    tooltip={typeof item.hover === 'string' && item.hover ? item.hover : undefined}
                                    style={{marginBottom: 12}}
                                >
                                    <Select
                                        value={currentValue}
                                        options={options.map(opt => ({
                                            label: typeof opt.description === 'string' && opt.description ? opt.description : String(opt.data),
                                            value: opt.data,
                                        }))}
                                        onChange={value => updateLuaJitOption(name, value)}
                                    />
                                </Form.Item>;
                            })}
                            {luajitSchema.length === 0 && <Alert
                                type="warning"
                                showIcon
                                message="未读取到 LuaJIT 模组选项，可能尚未全局安装 LuaJIT 加速模组"
                            />}
                        </div>}
            </div>,
        },
        {
            key: 'flpatch',
            label: 'FL 性能补丁',
            forceRender: true,
            children: <div style={{maxWidth: 900}}>
                <Alert
                    type="info"
                    showIcon
                    style={{marginBottom: 16}}
                    message="FL 性能补丁库的全局安装、更新、上传位于「系统设置」"
                    description="此处配置新存档的 FL 性能补丁启用状态及配置文件内容；创建存档时会保存配置并切换为补丁启动。"
                />
                <Form layout="vertical">
                    <Form.Item label="启用 FL 性能补丁">
                        <Switch
                            checked={!!detail.flPatchEnabled}
                            onChange={checked => updateDetail({flPatchEnabled: checked})}
                        />
                    </Form.Item>
                    <Form.Item label="补丁配置（fl_server_patch.conf）">
                        <Input.TextArea
                            rows={10}
                            value={detail.flPatchConfig || ''}
                            onChange={e => updateDetail({flPatchConfig: e.target.value})}
                            style={{fontFamily: 'monospace'}}
                            placeholder="留空则使用补丁默认配置"
                        />
                    </Form.Item>
                    <Form.Item label="CPU 绑定配置（fl_server_patch_cpu.conf）">
                        <Input.TextArea
                            rows={5}
                            value={detail.flPatchCpuConfig || ''}
                            onChange={e => updateDetail({flPatchCpuConfig: e.target.value})}
                            style={{fontFamily: 'monospace'}}
                        />
                    </Form.Item>
                </Form>
            </div>,
        },
    ] : [];

    return <div>
        <Card
            title="新建存档"
            extra={<Space>
                <Button onClick={init} loading={loading || templateLoading}>刷新</Button>
                <Button type="primary" onClick={() => void handleSubmit()} loading={creating} disabled={!detail || templateLoading}>
                    创建存档
                </Button>
            </Space>}
            style={{marginBottom: 16}}
        >
            {loading ? <div style={{padding: 32, textAlign: 'center'}}><Spin/></div> : <Form layout="vertical">
                <div style={roomGridStyle}>
                    <Form.Item label="存档目录名" required>
                        <Input
                            value={clusterName}
                            onChange={e => setClusterName(e.target.value)}
                            placeholder="如 Cluster_1"
                        />
                    </Form.Item>
                    <Form.Item label="存档模板" required>
                        <Select
                            value={templateKey}
                            loading={templateLoading}
                            onChange={value => {
                                setTemplateKey(value);
                                void loadTemplateDetail(value, {clusterName: clusterName});
                            }}
                            options={templateOptions}
                        />
                    </Form.Item>
                </div>
                {meta && !meta.tokenAvailable && !token.trim() && <Alert
                    type="warning"
                    showIcon
                    message="当前存档未检测到可用令牌，请在房间设置中填写令牌后再创建存档"
                    style={{marginBottom: 12}}
                />}
                {detail && <Typography.Text type="secondary" style={{fontSize: 12}}>
                    已加载模板配置：{meta?.templates?.find(item => item.key === templateKey)?.name || templateKey}，
                    下方各项与存档设置保持一致的配置方式；修改后点击右上角「创建存档」生效。
                </Typography.Text>}
            </Form>}
        </Card>
        {templateLoading
            ? <Card><div style={{padding: 48, textAlign: 'center'}}><Spin/></div></Card>
            : detail
                ? <Card><Tabs items={configTabs}/></Card>
                : !loading && <Card><Empty description="请选择可用的存档模板"/></Card>}
        <Modal
            title="添加世界"
            open={addWorldOpen}
            onOk={handleAddWorld}
            onCancel={() => setAddWorldOpen(false)}
            okText="添加"
            cancelText="取消"
            destroyOnClose
        >
            <Form layout="vertical">
                <Form.Item label="世界名称" required>
                    <Input
                        value={addWorldName}
                        onChange={e => setAddWorldName(e.target.value)}
                        placeholder="如 Forest2 / Caves2"
                    />
                </Form.Item>
                <Form.Item label="世界类型" required>
                    <Select
                        value={addWorldType}
                        onChange={setAddWorldType}
                        options={[
                            {label: '森林', value: 'forest'},
                            {label: '洞穴', value: 'cave'},
                            {
                                label: forgeModEnabled ? '熔炉（熔炉模组规则）' : '熔炉（需先启用 ReForged 熔炉模组）',
                                value: 'lavaarena',
                                disabled: !forgeModEnabled,
                            },
                            {label: '暴食（暴食世界规则）', value: 'quagmire'},
                        ]}
                    />
                </Form.Item>
            </Form>
            <Typography.Text type="secondary" style={{fontSize: 12}}>
                添加后可继续在「世界设置」中编辑世界配置，点击「创建存档」后写入新存档。
            </Typography.Text>
        </Modal>
    </div>;
}
