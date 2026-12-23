import {useEffect, useRef, useState} from "react";
import axios from "axios";
import {format, parse} from "lua-json";
import {MinusCircleOutlined, PlusOutlined, SearchOutlined} from "@ant-design/icons";
import {
    Alert,
    Button,
    Card,
    Divider,
    Drawer,
    Empty,
    Form,
    Input,
    InputNumber,
    message,
    Modal,
    Alert as AntAlert,
    Popconfirm,
    Select,
    Space,
    Spin,
    Switch,
    Table,
    Tabs,
    Tag,
    Typography
} from "antd";
import MonacoEditor2 from "../NewEditor2";
import {useTheme} from "../../hooks/useTheme";
import LevelViewer from "../Level2/LevelViewer.tsx";
import ModoverridesViewer from "../Level2/ModoverridesViewer.tsx";
import RoomSettingsPanel from "../../components/RoomSettingsPanel.jsx";
import useDraftRoomFiles from "../../hooks/useDraftRoomFiles.js";
import {
    findNewlyEnabledSpecialMode,
    getSpecialModeLabel,
    getSpecialWorldRuleLua,
    isSpecialModeApplicable,
} from "../../utils/specialWorldRules.js";
import {dstGameMod} from "../../types/dst.ts";
import {
    createWorldTemplate,
    deleteWorldTemplate,
    getWorldCreateMeta,
    getWorldTemplateDetail,
    listWorldTemplates,
    saveWorldTemplateDetail,
    updateWorldTemplate
} from "../../api/worldTemplateApi.jsx";

const gameModeLabels = {
    survival: '生存',
    endless: '无尽',
    wilderness: '荒野',
    lightsout: '暗无天日',
    lavaarena: '熔炉',
    quagmire: '暴食',
};

const gameModeOptions = [
    {label: '生存', value: 'survival'},
    {label: '无尽', value: 'endless'},
    {label: '荒野', value: 'wilderness'},
    {label: '暗无天日', value: 'lightsout'},
    {label: '熔炉', value: 'lavaarena'},
    {label: '暴食', value: 'quagmire'},
];

const FORGE_MOD_IDS = ['workshop-1938752683', '1938752683'];
const LUAJIT_MOD_NAME = 'DontStarveLuaJIT2';

export function isLuaJitOptionSection(item) {
    if (!item) return false;
    if (item.type === 'section' || item.section_start) return true;
    if (typeof item.name === 'string' && item.name.startsWith('SECTION_')) return true;
    if (Array.isArray(item.options) && item.options.length === 1) {
        const opt = item.options[0] || {};
        if (!opt.description && opt.data === item.default) return true;
    }
    return false;
}

function cleanLuaJitOptions(options) {
    const clean = {};
    Object.entries(options || {}).forEach(([key, value]) => {
        if (!key || key === 'EnableProfilerNative' || value === undefined) return;
        clean[key] = value;
    });
    return clean;
}

export async function checkLuaJitReadyForEnable() {
    try {
        const {data: resp} = await axios.get('/api/luajit');
        if (resp?.code !== 200) {
            message.warning(resp?.msg || '检查 LuaJIT 状态失败');
            return false;
        }
        const status = resp.data || {};
        if (!status.supported || status.reason) {
            message.warning(status.reason || '当前环境不支持 LuaJIT 注入');
            return false;
        }
        if (!status.installed) {
            message.warning('LuaJIT 模组尚未全局安装，请前往「系统设置 → LuaJIT 加速（全局安装）」上传安装');
            return false;
        }
        if (!status.injector_installed) {
            message.warning('LuaJIT 注入器未安装或已失效，请前往「系统设置 → LuaJIT 加速（全局安装）」重新启用或更新安装');
            return false;
        }
        if (!status.launcher_patched) {
            message.warning('LuaJIT 启动器未适配或已失效，请前往「系统设置 → LuaJIT 加速（全局安装）」重新安装');
            return false;
        }
        return true;
    } catch (error) {
        message.warning(error?.response?.data?.msg || error?.message || '检查 LuaJIT 状态失败');
        return false;
    }
}

export function syncLuaJitModoverrides(worlds, enabled, options) {
    return (worlds || []).map(world => {
        let modObject;
        try {
            const parsed = parse(world.modoverrides || 'return {}');
            modObject = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? {...parsed} : {};
        } catch {
            return world;
        }
        const before = JSON.stringify(modObject);
        if (!enabled) {
            if (!Object.prototype.hasOwnProperty.call(modObject, LUAJIT_MOD_NAME)) {
                return world;
            }
            delete modObject[LUAJIT_MOD_NAME];
        } else {
            const existing = modObject[LUAJIT_MOD_NAME] && typeof modObject[LUAJIT_MOD_NAME] === 'object' && !Array.isArray(modObject[LUAJIT_MOD_NAME])
                ? modObject[LUAJIT_MOD_NAME]
                : {};
            const existingOptions = existing.configuration_options && typeof existing.configuration_options === 'object' && !Array.isArray(existing.configuration_options)
                ? existing.configuration_options
                : {};
            modObject[LUAJIT_MOD_NAME] = {
                ...existing,
                configuration_options: {
                    ...existingOptions,
                    ...cleanLuaJitOptions(options),
                    EnableProfilerNative: false,
                },
                enabled: true,
            };
        }
        if (JSON.stringify(modObject) === before) {
            return world;
        }
        return {...world, modoverrides: format(modObject, {singleQuote: false})};
    });
}

export function isForgeModEnabled(worlds) {
    return (worlds || []).some(world => {
        try {
            const modObject = parse(world.modoverrides || 'return {}');
            const entry = FORGE_MOD_IDS.map(id => modObject?.[id]).find(Boolean);
            return entry?.enabled === true;
        } catch {
            return false;
        }
    });
}

function parseWorldConfig(modoverrides, workshopId) {
    try {
        const object = parse(modoverrides || 'return {}');
        if (object === null || object === undefined) {
            return [];
        }
        const mod = object[workshopId];
        if (mod === null || mod === undefined || mod.configuration_options === undefined || mod.configuration_options.world_config === undefined) {
            return [];
        }
        const worldConfig = mod.configuration_options.world_config;
        return Object.keys(worldConfig).map(key => ({
            id: key,
            name: worldConfig[key].name,
            category: worldConfig[key].category,
            galleryful: worldConfig[key].galleryful,
            invisible: worldConfig[key].invisible,
            extra: worldConfig[key].extra,
            is_cave: worldConfig[key].is_cave,
            note: worldConfig[key].note,
            desc: worldConfig[key].desc,
        }));
    } catch (error) {
        return [];
    }
}

function isModEnabled(modoverrides, workshopId) {
    try {
        const object = parse(modoverrides || 'return {}');
        if (!object) {
            return false;
        }
        const mod = object[workshopId];
        return !!(mod && mod.enabled === true);
    } catch (error) {
        return false;
    }
}

export function TemplateSelectorEditor({worlds, disabled, onChangeWorlds, targetLabel = '模板'}) {
    const [form] = Form.useForm();
    const [workshopId, setWorkshopId] = useState('workshop-1754389029');
    const [workshopInput, setWorkshopInput] = useState('workshop-1754389029');
    const [syncSource, setSyncSource] = useState('');
    const [syncTargets, setSyncTargets] = useState([]);
    const worldOptions = (worlds || []).map(world => ({label: world.name, value: world.name}));
    const modEnabled = (worlds || []).length > 0 && worlds.every(world => isModEnabled(world.modoverrides, workshopId));
    const selectorDisabled = disabled || !modEnabled;

    useEffect(() => {
        if (!worlds || worlds.length === 0) {
            form.setFieldsValue({world_config: []});
            return;
        }
        form.setFieldsValue({world_config: parseWorldConfig(worlds[0]?.modoverrides || '', workshopId)});
        if (!syncSource) {
            setSyncSource(worlds[0].name);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [worlds, workshopId]);

    function refreshWorldConfig() {
        const nextId = (workshopInput || '').trim();
        if (!nextId) {
            message.warning('请输入多层选择器模组 ID');
            return;
        }
        setWorkshopId(nextId);
    }

    function saveWorkshopConfig() {
        if (!modEnabled) {
            message.warning(`当前模组未在所有${targetLabel}世界启用，请先在「模组设置」中启用该模组`);
            return;
        }
        const worldConfig = form.getFieldValue('world_config');
        if (worldConfig === null || worldConfig === undefined) {
            message.warning('多层选择器配置不能为空');
            return;
        }
        const object = {};
        worldConfig.forEach(item => {
            if (!item || !item.id) return;
            const temp = {...item};
            delete temp.id;
            object[item.id] = temp;
        });
        const updated = (worlds || []).map(world => {
            let mobject;
            try {
                mobject = parse(world.modoverrides || 'return {}');
            } catch (error) {
                mobject = {};
            }
            if (!mobject || typeof mobject !== 'object') {
                mobject = {};
            }
            if (mobject[workshopId] === null || mobject[workshopId] === undefined || mobject[workshopId].configuration_options === undefined) {
                mobject[workshopId] = {
                    configuration_options: {
                        world_config: {},
                        default_galleryful: 0,
                        auto_balancing: true,
                        no_bat: true,
                        world_prompt: false,
                        say_dest: true,
                        migration_postern: false,
                        ignore_sinkholes: false,
                        open_button: true,
                        migrator_required: false,
                        force_population: false,
                        name_button: true,
                        always_show_ui: false,
                        gift_toasts_offset: 100,
                    },
                    enabled: true,
                };
            }
            mobject[workshopId].configuration_options.world_config = object;
            return {...world, modoverrides: format(mobject, {singleQuote: false})};
        });
        onChangeWorlds(updated);
        message.success(targetLabel === '模板'
            ? '已更新所有模板世界的多层选择器配置，保存模板后生效'
            : '已更新所有世界的多层选择器配置，创建存档后生效');
    }

    function syncModoverrides() {
        if (!syncSource || !syncTargets.length) {
            message.warning('请选择来源世界和目标世界');
            return;
        }
        const sourceWorld = (worlds || []).find(world => world.name === syncSource);
        if (!sourceWorld) return;
        const updated = (worlds || []).map(world => {
            if (world.name === syncSource || !syncTargets.includes(world.name)) {
                return world;
            }
            return {...world, modoverrides: sourceWorld.modoverrides || ''};
        });
        onChangeWorlds(updated);
        message.success(targetLabel === '模板'
            ? `已同步模组配置到 ${syncTargets.length} 个世界，保存模板后生效`
            : `已同步模组配置到 ${syncTargets.length} 个世界，创建存档后生效`);
    }

    return <Tabs type="card" items={[
        {
            key: 'selector',
            label: '多层选择器',
            forceRender: true,
            children: <div>
                <AntAlert
                    type="info"
                    showIcon
                    message={`兼容「海难/多层世界」模组（workshop-1754389029）配置，保存后会更新${targetLabel}中所有世界的 modoverrides.lua。`}
                />
                {!disabled && !modEnabled && (
                    <AntAlert
                        type="warning"
                        showIcon
                        style={{marginTop: 12}}
                        message={`当前模组未在所有${targetLabel}世界启用，请先在「模组设置」中启用该模组后再配置多层选择器。`}
                    />
                )}
                <Space style={{margin: '12px 0'}} wrap>
                    <Input
                        style={{width: 280}}
                        value={workshopInput}
                        disabled={selectorDisabled}
                        onChange={e => setWorkshopInput(e.target.value)}
                        placeholder="多层选择器模组 ID"
                    />
                    <Button disabled={selectorDisabled} onClick={refreshWorldConfig}>读取配置</Button>
                </Space>
                <Form form={form} disabled={selectorDisabled}>
                    <Form.List name="world_config">
                        {(fields, {add, remove}) => <>
                            {fields.map(({key, name, ...restField}) => <div key={key}>
                                <Space align="baseline" size={[8, 16]} wrap>
                                    <Form.Item label="世界 ID" {...restField} name={[name, 'id']} rules={[{required: true, message: '请输入世界 ID'}]}>
                                        <Input placeholder="世界 ID"/>
                                    </Form.Item>
                                    <Form.Item label="世界名称" {...restField} name={[name, 'name']} rules={[{required: true, message: '请输入世界名称'}]}>
                                        <Input placeholder="世界名称"/>
                                    </Form.Item>
                                    <Form.Item label="分类" {...restField} name={[name, 'category']}>
                                        <Input placeholder="分类"/>
                                    </Form.Item>
                                    <Form.Item label="提示信息" {...restField} name={[name, 'note']}>
                                        <Input placeholder="提示信息"/>
                                    </Form.Item>
                                    <Form.Item label="人数" {...restField} name={[name, 'galleryful']}>
                                        <InputNumber placeholder="人数"/>
                                    </Form.Item>
                                    <Form.Item label="不分流" {...restField} name={[name, 'extra']} valuePropName="checked">
                                        <Switch/>
                                    </Form.Item>
                                    <Form.Item label="洞穴" {...restField} name={[name, 'is_cave']} valuePropName="checked">
                                        <Switch/>
                                    </Form.Item>
                                    <Form.Item label="不可见" {...restField} name={[name, 'invisible']} valuePropName="checked">
                                        <Switch/>
                                    </Form.Item>
                                    <MinusCircleOutlined
                                        style={{
                                            opacity: selectorDisabled ? 0.4 : 1,
                                            cursor: selectorDisabled ? 'not-allowed' : 'pointer',
                                        }}
                                        onClick={() => {
                                            if (selectorDisabled) return;
                                            remove(name);
                                        }}
                                    />
                                </Space>
                            </div>)}
                            <Form.Item>
                                <Button type="dashed" block disabled={selectorDisabled} icon={<PlusOutlined/>} onClick={() => add()}>
                                    添加世界项
                                </Button>
                            </Form.Item>
                        </>}
                    </Form.List>
                </Form>
                <Button type="primary" disabled={selectorDisabled} onClick={saveWorkshopConfig}>
                    {targetLabel === '模板' ? '保存多层选择器配置到模板世界' : '应用多层选择器配置到所有世界'}
                </Button>
            </div>,
        },
        {
            key: 'sync',
            label: '世界配置同步',
            forceRender: true,
            children: <Space size={16} wrap style={{paddingTop: 12}}>
                <Select
                    style={{width: 180}}
                    value={syncSource || undefined}
                    onChange={setSyncSource}
                    options={worldOptions}
                    placeholder="来源世界"
                    disabled={disabled}
                />
                <span>模组配置同步到</span>
                <Select
                    mode="multiple"
                    style={{minWidth: 220}}
                    value={syncTargets}
                    onChange={setSyncTargets}
                    options={worldOptions}
                    placeholder="目标世界（可多选）"
                    disabled={disabled}
                />
                <Button type="primary" disabled={disabled} onClick={syncModoverrides}>同步模组配置</Button>
            </Space>,
        },
    ]}/>;
}

export function WorldFilesEditor({world, onChange, dstWorldSetting, porklandSetting, worldRules, onSyncFromMaster, syncModLoading = false}) {
    const {theme} = useTheme();
    const luaRef = useRef(null);
    const modRef = useRef(null);

    useEffect(() => {
        if (luaRef.current && luaRef.current.getValue() !== (world.leveldataoverride || '')) {
            luaRef.current.setValue(world.leveldataoverride || '');
        }
    }, [world.leveldataoverride]);

    useEffect(() => {
        if (modRef.current && modRef.current.getValue() !== (world.modoverrides || '')) {
            modRef.current.setValue(world.modoverrides || '');
        }
    }, [world.modoverrides]);

    const editorTheme = theme === 'dark' ? 'vs-dark' : '';
    const serverIni = world.server_ini || {};
    const updateServerIni = (patch) => onChange({server_ini: {...serverIni, ...patch}});
    const handleModoverridesChange = (value) => {
        const patch = {modoverrides: value};
        const mode = findNewlyEnabledSpecialMode(world.modoverrides || '', value);
        if (mode && isSpecialModeApplicable(mode, world.name)) {
            const label = getSpecialModeLabel(mode);
            const lua = getSpecialWorldRuleLua(worldRules, mode, world.name);
            if (lua) {
                patch.leveldataoverride = lua;
                message.success(`已检测到启用${label}模组，自动切换 ${world.name} 为${label}世界规则`);
            } else {
                message.warning(`未获取到${label}世界规则配置，请刷新页面后重试`);
            }
        }
        onChange(patch);
    };

    const items = [
        {
            forceRender: true,
            key: 'level',
            label: '世界设置',
            children: <Tabs type="card" items={[
                {
                    forceRender: true,
                    key: 'level-view',
                    label: '查看',
                    children: <LevelViewer
                        leveldataoverride={world.leveldataoverride}
                        modoverrides={world.modoverrides || ''}
                        dstWorldSetting={dstWorldSetting}
                        porklandSetting={porklandSetting}
                        changeValue={(value) => onChange({leveldataoverride: value})}
                    />,
                },
                {
                    forceRender: true,
                    key: 'level-edit',
                    label: '编辑',
                    children: <div style={{height: 460}}>
                        <MonacoEditor2
                            ref={luaRef}
                            value={world.leveldataoverride || ''}
                            theme={editorTheme}
                            style={{width: '100%', height: '100%'}}
                            onChange={value => onChange({leveldataoverride: value})}
                        />
                    </div>,
                },
            ]}/>,
        },
        {
            forceRender: true,
            key: 'mods',
            label: '模组设置',
            children: <Tabs
                type="card"
                tabBarExtraContent={world.name !== 'Master' && onSyncFromMaster
                    ? <div style={{display: 'flex', alignItems: 'center', paddingBottom: 8}}>
                        <Button loading={syncModLoading} onClick={onSyncFromMaster}>同步主机模组</Button>
                    </div>
                    : null}
                items={[
                    {
                        forceRender: true,
                        key: 'mods-view',
                        label: '查看',
                        children: <div className="scrollbar" style={{
                            height: 460,
                            overflowY: 'auto',
                            paddingRight: 4,
                        }}>
                            <ModoverridesViewer
                                modoverrides={world.modoverrides || ''}
                                onChange={handleModoverridesChange}
                            />
                        </div>,
                    },
                    {
                        forceRender: true,
                        key: 'mods-edit',
                        label: '编辑',
                        children: <div style={{height: 460}}>
                            <MonacoEditor2
                                ref={modRef}
                                value={world.modoverrides || ''}
                                theme={editorTheme}
                                style={{width: '100%', height: '100%'}}
                                onChange={handleModoverridesChange}
                            />
                        </div>,
                    },
                ]}
            />,
        },
        {
            forceRender: true,
            key: 'server',
            label: '端口设置',
            children: <div style={{maxWidth: 560}}>
                <Form layout="vertical">
                    <Form.Item label="服务器端口（server_port）">
                        <InputNumber
                            style={{width: '100%'}}
                            min={1}
                            max={65535}
                            value={serverIni.server_port}
                            onChange={value => updateServerIni({server_port: value ?? 0})}
                        />
                    </Form.Item>
                    <Form.Item label="世界名称（name）">
                        <Input
                            value={serverIni.name ?? world.name}
                            onChange={e => updateServerIni({name: e.target.value})}
                        />
                    </Form.Item>
                    <Form.Item label="世界 ID（id）">
                        <InputNumber
                            style={{width: '100%'}}
                            min={0}
                            value={serverIni.id}
                            onChange={value => updateServerIni({id: value ?? 0})}
                        />
                    </Form.Item>
                    <Form.Item label="是否主世界（is_master）" valuePropName="checked">
                        <Switch
                            checked={!!serverIni.is_master}
                            onChange={checked => updateServerIni({is_master: checked})}
                        />
                    </Form.Item>
                    <Form.Item label="encode_user_path" valuePropName="checked">
                        <Switch
                            checked={!!serverIni.encode_user_path}
                            onChange={checked => updateServerIni({encode_user_path: checked})}
                        />
                    </Form.Item>
                    <Form.Item label="master_server_port">
                        <InputNumber
                            style={{width: '100%'}}
                            min={0}
                            max={65535}
                            value={serverIni.master_server_port}
                            onChange={value => updateServerIni({master_server_port: value ?? 0})}
                        />
                    </Form.Item>
                    <Form.Item label="authentication_port">
                        <InputNumber
                            style={{width: '100%'}}
                            min={0}
                            max={65535}
                            value={serverIni.authentication_port}
                            onChange={value => updateServerIni({authentication_port: value ?? 0})}
                        />
                    </Form.Item>
                </Form>
            </div>,
        },
    ];

    return <Tabs type="card" items={items}/>;
}

export default function WorldTemplatePage() {
    const [templates, setTemplates] = useState([]);
    const [clusters, setClusters] = useState([]);
    const [loading, setLoading] = useState(true);
    const [templateKeyword, setTemplateKeyword] = useState('');
    const [deletingKey, setDeletingKey] = useState('');

    const [detail, setDetail] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [importCluster, setImportCluster] = useState(undefined);
    const [importing, setImporting] = useState(false);
    const [dstWorldSetting, setDstWorldSetting] = useState(null);
    const [porklandSetting, setPorklandSetting] = useState({});
    const [createMeta, setCreateMeta] = useState(null);
    const [addWorldOpen, setAddWorldOpen] = useState(false);
    const [addWorldName, setAddWorldName] = useState('');
    const [addWorldType, setAddWorldType] = useState('forest');
    const [activeWorld, setActiveWorld] = useState('');
    const [adminText, setAdminText] = useState('');
    const [whiteText, setWhiteText] = useState('');
    const [blackText, setBlackText] = useState('');
    const [luajitSchema, setLuajitSchema] = useState([]);
    const [luajitSchemaLoaded, setLuajitSchemaLoaded] = useState(false);

    async function loadData() {
        setLoading(true);
        try {
            const [templatesResp, metaResp] = await Promise.all([
                listWorldTemplates(),
                getWorldCreateMeta().catch(() => null),
            ]);
            if (templatesResp?.code === 200) {
                setTemplates(templatesResp.data || []);
            } else {
                message.warning(templatesResp?.msg || '获取存档模板失败');
            }
            if (metaResp?.code === 200 && metaResp.data) {
                setCreateMeta(metaResp.data);
                const list = Array.isArray(metaResp.data.existingClusters) ? metaResp.data.existingClusters : [];
                setClusters(list);
            }
        } catch (error) {
            message.warning(error?.response?.data?.msg || error?.message || '获取存档模板失败');
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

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
        if (luajitSchemaLoaded) return;
        try {
            const {data: resp} = await axios.get('/api/luajit/options');
            if (resp?.code === 200) {
                setLuajitSchema(resp.data?.configuration_options || []);
            }
        } catch (error) {
            setLuajitSchema([]);
        } finally {
            setLuajitSchemaLoaded(true);
        }
    }

    async function loadDetail(key) {
        setDetailLoading(true);
        try {
            await Promise.all([loadWorldSettings(), loadLuaJitSchema()]);
            if (!createMeta) {
                const metaResp = await getWorldCreateMeta().catch(() => null);
                if (metaResp?.code === 200 && metaResp.data) {
                    setCreateMeta(metaResp.data);
                }
            }
            const resp = await getWorldTemplateDetail(key);
            if (resp?.code !== 200) {
                message.warning(resp?.msg || '获取模板详情失败');
                return;
            }
            const data = resp.data || {};
            const normalizedWorlds = syncLuaJitModoverrides(
                data.worlds || [],
                !!data.luajitEnabled,
                data.luajitOptions || {},
            );
            setDetail({...data, worlds: normalizedWorlds});
            setActiveWorld((normalizedWorlds || [])[0]?.name || '');
            setAdminText((data.adminlist || []).join('\n'));
            setWhiteText((data.whitelist || []).join('\n'));
            setBlackText((data.blacklist || []).join('\n'));
            setImportCluster(undefined);
        } catch (error) {
            message.warning(error?.response?.data?.msg || error?.message || '获取模板详情失败');
        } finally {
            setDetailLoading(false);
        }
    }

    function updateDetail(patch) {
        setDetail(prev => prev ? {...prev, ...patch} : prev);
    }

    function updateWorld(name, patch) {
        setDetail(prev => {
            if (!prev) return prev;
            return {
                ...prev,
                worlds: (prev.worlds || []).map(world => world.name === name ? {...world, ...patch} : world),
            };
        });
    }

    async function updateLuaJitEnabled(enabled) {
        if (enabled) {
            const ready = await checkLuaJitReadyForEnable();
            if (!ready) return;
        }
        setDetail(prev => prev ? {
            ...prev,
            luajitEnabled: enabled,
            worlds: syncLuaJitModoverrides(prev.worlds || [], enabled, prev.luajitOptions || {}),
        } : prev);
    }

    function updateLuaJitOption(name, value) {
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
    }

    function handleSyncModoverridesFromMaster() {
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
        message.success(detail.isNew
            ? `已同步主机模组（启用状态与模组配置）到 ${targets.length} 个世界：${names}，创建模板后生效`
            : `已同步主机模组（启用状态与模组配置）到 ${targets.length} 个世界：${names}，保存模板后生效`);
    }

    async function handleSaveDetail() {
        if (!detail) return;
        const isNewTemplate = !!detail.isNew;
        const templateKey = (detail.key || '').trim();
        if (isNewTemplate) {
            if (!/^[A-Za-z0-9_-]{1,64}$/.test(templateKey)) {
                message.warning('模板标识只能包含字母、数字、下划线和短横线（1-64位）');
                return;
            }
        }
        if (!(detail.name || '').trim()) {
            message.warning('请填写模板名称');
            return;
        }
        if (!(detail.worlds || []).some(world => world.name === 'Master')) {
            message.warning('存档模板必须包含主世界（Master）配置');
            return;
        }
        for (const world of detail.worlds || []) {
            try {
                parse(world.leveldataoverride || '');
            } catch (error) {
                message.warning(`世界 ${world.name} 的 leveldataoverride.lua 不是合法的 Lua 配置，请检查`);
                return;
            }
            if ((world.modoverrides || '').trim()) {
                try {
                    parse(world.modoverrides);
                } catch (error) {
                    message.warning(`世界 ${world.name} 的 modoverrides.lua 不是合法的 Lua 配置，请检查`);
                    return;
                }
            }
        }
        setSaving(true);
        try {
            const payload = {
                key: templateKey,
                name: detail.name.trim(),
                description: detail.description || '',
                gameMode: detail.cluster?.game_mode || detail.gameMode || 'survival',
                caves: detail.cluster ? !!detail.cluster.shard_enabled : !!detail.caves,
                cluster: detail.cluster || {},
                adminlist: adminText.split(/\r?\n/).map(item => item.trim()).filter(Boolean),
                whitelist: whiteText.split(/\r?\n/).map(item => item.trim()).filter(Boolean),
                blacklist: blackText.split(/\r?\n/).map(item => item.trim()).filter(Boolean),
                luajitEnabled: !!detail.luajitEnabled,
                luajitOptions: detail.luajitOptions || {},
                flPatchEnabled: !!detail.flPatchEnabled,
                flPatchConfig: detail.flPatchConfig || '',
                flPatchCpuConfig: detail.flPatchCpuConfig || '',
                worlds: (detail.worlds || []).map(world => ({
                    name: world.name,
                    leveldataoverride: world.leveldataoverride || '',
                    modoverrides: world.modoverrides || '',
                    server_ini: world.server_ini || {},
                })),
            };
            const resp = isNewTemplate
                ? await createWorldTemplate(payload)
                : await saveWorldTemplateDetail(payload);
            if (resp?.code !== 200) {
                message.warning(resp?.msg || (isNewTemplate ? '创建存档模板失败' : '保存存档模板失败'));
                return;
            }
            setTemplates(resp.data || []);
            if (isNewTemplate) {
                message.success('已创建存档模板');
                await loadDetail(templateKey);
            } else {
                setDetail(null);
                message.success('已保存存档模板');
            }
        } catch (error) {
            message.warning(error?.response?.data?.msg || error?.message || (isNewTemplate ? '创建存档模板失败' : '保存存档模板失败'));
        } finally {
            setSaving(false);
        }
    }

    async function handleImportFromCluster() {
        if (!detail || !importCluster) return;
        setImporting(true);
        try {
            const resp = await updateWorldTemplate({
                key: detail.key,
                name: detail.name || detail.key,
                description: detail.description || '',
                gameMode: detail.gameMode || 'survival',
                caves: !!detail.caves,
                cluster: importCluster,
            });
            if (resp?.code !== 200) {
                message.warning(resp?.msg || '导入配置失败');
                return;
            }
            setTemplates(resp.data || []);
            message.success('已从存档重新导入世界配置');
            await loadDetail(detail.key);
        } catch (error) {
            message.warning(error?.response?.data?.msg || error?.message || '导入配置失败');
        } finally {
            setImporting(false);
        }
    }

    async function loadNewTemplateBase(baseKey, preserve = {}) {
        if (!baseKey) return;
        setDetailLoading(true);
        try {
            await Promise.all([loadWorldSettings(), loadLuaJitSchema()]);
            if (!createMeta) {
                const metaResp = await getWorldCreateMeta().catch(() => null);
                if (metaResp?.code === 200 && metaResp.data) {
                    setCreateMeta(metaResp.data);
                }
            }
            const resp = await getWorldTemplateDetail(baseKey);
            if (resp?.code !== 200) {
                message.warning(resp?.msg || '获取基础模板配置失败');
                return;
            }
            const data = resp.data || {};
            const normalizedWorlds = syncLuaJitModoverrides(
                data.worlds || [],
                !!data.luajitEnabled,
                data.luajitOptions || {},
            );
            setDetail({
                key: preserve.key ?? '',
                name: preserve.name ?? '',
                description: preserve.description ?? '',
                isNew: true,
                baseTemplate: baseKey,
                standard: false,
                cluster: {...(data.cluster || {})},
                worlds: normalizedWorlds,
                adminlist: data.adminlist || [],
                whitelist: data.whitelist || [],
                blacklist: data.blacklist || [],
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
            setImportCluster(undefined);
        } catch (error) {
            message.warning(error?.response?.data?.msg || error?.message || '获取基础模板配置失败');
        } finally {
            setDetailLoading(false);
        }
    }

    function handleAddWorld() {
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
            ? createMeta?.lavaarena
            : addWorldType === 'quagmire'
                ? createMeta?.quagmire
                : (addWorldType === 'cave' ? createMeta?.standardCave : createMeta?.standardForest);
        if (!lua) {
            message.warning('未获取到标准世界配置模板，请刷新页面后重试');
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
        message.success('已添加世界，保存模板后生效');
    }

    function handleRemoveWorld(targetKey) {
        if (!detail) return;
        const worldName = String(targetKey);
        const remaining = (detail.worlds || []).filter(world => world.name !== worldName);
        updateDetail({worlds: remaining});
        if ((activeWorld || detail.worlds?.[0]?.name) === worldName) {
            setActiveWorld(remaining[0]?.name || '');
        }
        message.success(`已删除世界 ${worldName}，保存模板后生效`);
    }

    async function handleDelete(key) {
        setDeletingKey(key);
        try {
            const resp = await deleteWorldTemplate(key);
            if (resp?.code !== 200) {
                message.warning(resp?.msg || '删除存档模板失败');
                return;
            }
            setTemplates(resp.data || []);
            message.success('已删除存档模板');
        } catch (error) {
            message.warning(error?.response?.data?.msg || error?.message || '删除存档模板失败');
        } finally {
            setDeletingKey('');
        }
    }

    const templateStatus = (item) => {
        if (item.standard) return 'standard';
        return item.available ? 'installed' : 'unavailable';
    };
    const templateStatusLabel = (status) => ({
        standard: '标准模板',
        installed: '已安装',
        unavailable: '未安装',
    }[status] || status);
    const templateCavesKey = (item) => {
        if (typeof item.caves !== 'boolean') return 'unknown';
        return item.caves ? 'withCaves' : 'masterOnly';
    };
    const templateCavesLabel = (key) => ({
        withCaves: '森林 + 洞穴',
        masterOnly: '仅主世界',
        unknown: '未指定',
    }[key] || key);
    const gameModeFilterValues = Array.from(new Set(
        templates.map(item => item.gameMode || '').filter(Boolean)
    ));
    const templateCavesFilterValues = Array.from(new Set(templates.map(templateCavesKey)));
    const templateStatusFilterValues = Array.from(new Set(templates.map(templateStatus)));
    const keyword = templateKeyword.trim().toLowerCase();
    const filteredTemplates = keyword
        ? templates.filter(item => [
            item.name || '',
            item.key || '',
            item.description || '',
            gameModeLabels[item.gameMode] || item.gameMode || '',
        ].some(text => String(text).toLowerCase().includes(keyword)))
        : templates;

    const columns = [
        {
            title: '模板',
            key: 'name',
            sorter: (a, b) => String(a.name || a.key || '').localeCompare(String(b.name || b.key || ''), 'zh-CN'),
            render: (_, item) => <div>
                <div style={{fontWeight: 600}}>{item.name || item.key}</div>
                <Typography.Text type="secondary" style={{fontSize: 12}}>{item.key}</Typography.Text>
            </div>,
        },
        {
            title: '说明',
            dataIndex: 'description',
            key: 'description',
            sorter: (a, b) => String(a.description || '').localeCompare(String(b.description || ''), 'zh-CN'),
            render: text => text || '-',
        },
        {
            title: '游戏模式',
            dataIndex: 'gameMode',
            key: 'gameMode',
            filters: gameModeFilterValues.map(value => ({
                text: gameModeLabels[value] || value,
                value,
            })),
            filterSearch: true,
            onFilter: (value, item) => (item.gameMode || '') === value,
            sorter: (a, b) => String(gameModeLabels[a.gameMode] || a.gameMode || '')
                .localeCompare(String(gameModeLabels[b.gameMode] || b.gameMode || ''), 'zh-CN'),
            render: value => gameModeLabels[value] || value || '-',
        },
        {
            title: '世界',
            key: 'caves',
            filters: templateCavesFilterValues.map(value => ({
                text: templateCavesLabel(value),
                value,
            })),
            onFilter: (value, item) => templateCavesKey(item) === value,
            sorter: (a, b) => templateCavesLabel(templateCavesKey(a))
                .localeCompare(templateCavesLabel(templateCavesKey(b)), 'zh-CN'),
            render: (_, item) => typeof item.caves === 'boolean' ? (item.caves ? '森林 + 洞穴' : '仅主世界') : '-',
        },
        {
            title: '状态',
            key: 'available',
            filters: templateStatusFilterValues.map(value => ({
                text: templateStatusLabel(value),
                value,
            })),
            onFilter: (value, item) => templateStatus(item) === value,
            sorter: (a, b) => {
                const rank = {standard: 0, installed: 1, unavailable: 2};
                return (rank[templateStatus(a)] ?? 9) - (rank[templateStatus(b)] ?? 9);
            },
            render: (_, item) => {
                if (item.standard) return <Tag color="blue">标准模板</Tag>;
                return item.available ? <Tag color="green">已安装</Tag> : <Tag color="warning">未安装</Tag>;
            },
        },
        {
            title: '操作',
            key: 'actions',
            width: 180,
            render: (_, item) => <Space size={8}>
                <Button size="small" onClick={() => loadDetail(item.key)}>查看/编辑</Button>
                {!item.standard && <Popconfirm
                    title="确认删除该存档模板？"
                    description="只删除模板目录，不会影响任何存档"
                    onConfirm={() => handleDelete(item.key)}
                >
                    <Button size="small" danger loading={deletingKey === item.key}>删除</Button>
                </Popconfirm>}
            </Space>,
        },
    ];

    const clusterIni = detail?.cluster || {};
    const updateCluster = (patch) => {
        setDetail(prev => prev ? {...prev, cluster: {...(prev.cluster || {}), ...patch}} : prev);
    };
    const forgeModEnabled = isForgeModEnabled(detail?.worlds);
    const gameModeChoices = dstGameMod.map(item => {
        const option = {label: item.cn || item.name, value: item.name};
        if (item.name === 'lavaarena' && !forgeModEnabled) {
            return {...option, label: `${option.label}（需先启用 ReForged 熔炉模组）`, disabled: true};
        }
        return option;
    });

    const regenerateSpecialWorldRules = (mode) => {
        const label = mode === 'lavaarena' ? '熔炉' : '暴食';
        const lua = mode === 'lavaarena' ? createMeta?.lavaarena : createMeta?.quagmire;
        if (!lua) {
            message.warning(`未获取到${label}世界规则配置，请刷新页面后重试`);
            return;
        }
        const worlds = detail?.worlds || [];
        const masterWorld = worlds.find(world => world.name === 'Master');
        if (!masterWorld) {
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
            regenerateSpecialWorldRules(value);
        }
    };
    const roomGridStyle = {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
        columnGap: 16,
    };
    const draftRoomFiles = useDraftRoomFiles({
        cluster: clusterIni,
        onApplyCluster: (next) => updateDetail({cluster: next, gameMode: next.game_mode}),
        adminText,
        onAdminChange: setAdminText,
        whiteText,
        onWhiteChange: setWhiteText,
        blackText,
        onBlackChange: setBlackText,
    });

    return <div>
        <Card
            title="存档模板"
            extra={<Space>
                <Button
                    type="primary"
                    icon={<PlusOutlined/>}
                    onClick={() => loadNewTemplateBase('standard')}
                >新建模板</Button>
                <Button onClick={loadData} loading={loading}>刷新</Button>
            </Space>}
            style={{marginBottom: 16}}
        >
            <Typography.Paragraph type="secondary" style={{marginTop: 0}}>
                存档模板以目录形式存放在 <code>static/template/&lt;模板标识&gt;</code> 下，包含各世界的 leveldataoverride.lua、modoverrides.lua 以及可选的 template.json。
                点击「新建模板」可按新建存档的方式配置并创建模板，点击「查看/编辑」可继续编辑现有模板。
            </Typography.Paragraph>
        </Card>
        <Card
            title="模板列表"
            extra={<Input
                allowClear
                prefix={<SearchOutlined/>}
                placeholder="搜索模板名称 / 标识 / 说明 / 游戏模式"
                value={templateKeyword}
                onChange={e => setTemplateKeyword(e.target.value)}
                style={{width: 300}}
            />}
        >
            <Table
                rowKey="key"
                loading={loading}
                dataSource={filteredTemplates}
                columns={columns}
                pagination={false}
                size="middle"
            />
        </Card>
        <Drawer
            title={detail
                ? (detail.isNew ? '新建模板' : `存档模板：${detail.name || detail.key}（${detail.key}）`)
                : '存档模板'}
            width={1100}
            open={!!detail || detailLoading}
            onClose={() => setDetail(null)}
            destroyOnClose
            extra={<Space>
                <Button onClick={() => setDetail(null)}>关闭</Button>
                {detail && <Button type="primary" loading={saving} onClick={handleSaveDetail}>
                    {detail.isNew ? '创建模板' : '保存'}
                </Button>}
            </Space>}
        >
            {detailLoading || !dstWorldSetting
                ? <div style={{padding: 48, textAlign: 'center'}}><Spin/></div>
                : detail && <Tabs items={[
                    {
                        key: 'room',
                        label: '房间设置',
                        children: <div>
                            <Form layout="vertical">
                                <div style={roomGridStyle}>
                                    <Form.Item label="模板标识" required={detail.isNew}>
                                        <Input
                                            value={detail.key}
                                            onChange={e => updateDetail({key: e.target.value})}
                                            disabled={!detail.isNew}
                                            placeholder="如 mytpl"
                                        />
                                    </Form.Item>
                                    <Form.Item label="模板名称" required>
                                        <Input
                                            value={detail.name}
                                            onChange={e => updateDetail({name: e.target.value})}
                                            placeholder="模板名称"
                                        />
                                    </Form.Item>
                                    {detail.isNew && <Form.Item label="基础模板">
                                        <Select
                                            value={detail.baseTemplate || 'standard'}
                                            loading={detailLoading}
                                            onChange={value => loadNewTemplateBase(value, {
                                                key: detail.key,
                                                name: detail.name,
                                                description: detail.description,
                                            })}
                                            options={templates.filter(item => item.available).map(item => ({
                                                label: `${item.name || item.key}${item.standard ? '（标准）' : ''}`,
                                                value: item.key,
                                            }))}
                                        />
                                    </Form.Item>}
                                </div>
                                <Form.Item label="模板说明">
                                    <Input.TextArea
                                        rows={2}
                                        value={detail.description}
                                        onChange={e => updateDetail({description: e.target.value})}
                                        placeholder="模板说明（可选）"
                                    />
                                </Form.Item>
                            </Form>
                            <RoomSettingsPanel
                                clusterIni={clusterIni}
                                onClusterChange={updateCluster}
                                gameModeChoices={gameModeChoices}
                                onGameModeChange={handleGameModeChange}
                                lists={{
                                    admin: {
                                        text: adminText,
                                        onChange: setAdminText,
                                        onSave: () => void handleSaveDetail(),
                                        saving,
                                    },
                                    white: {
                                        text: whiteText,
                                        onChange: setWhiteText,
                                        onSave: () => void handleSaveDetail(),
                                        saving,
                                    },
                                    black: {
                                        text: blackText,
                                        onChange: setBlackText,
                                        onSave: () => void handleSaveDetail(),
                                        saving,
                                    },
                                }}
                                files={draftRoomFiles.files}
                                onEnterEdit={draftRoomFiles.handleEnterEdit}
                            />
                            {!detail.isNew && <Form layout="vertical" style={{marginTop: 16}}>
                                <Form.Item label="从现有存档重新导入世界配置（可选）">
                                    <Space>
                                        <Select
                                            allowClear
                                            style={{width: 260}}
                                            value={importCluster}
                                            onChange={setImportCluster}
                                            placeholder="选择来源存档"
                                            options={clusters.map(name => ({label: name, value: name}))}
                                        />
                                        <Button
                                            loading={importing}
                                            disabled={!importCluster}
                                            onClick={handleImportFromCluster}
                                        >重新导入</Button>
                                    </Space>
                                    <Typography.Text type="secondary" style={{fontSize: 12, display: 'block', marginTop: 4}}>
                                        会将来源存档各世界的 leveldataoverride.lua、modoverrides.lua、server.ini 覆盖到当前模板，并覆盖当前未保存的编辑内容。
                                    </Typography.Text>
                                </Form.Item>
                            </Form>}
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
                                        worldRules={createMeta}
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
                           
                            onChangeWorlds={worlds => updateDetail({worlds})}
                        />,
                    },
                    {
                        key: 'luajit',
                        label: 'LuaJIT 加速',
                        children: <div style={{maxWidth: 760}}>
                            <Alert
                                type="info"
                                showIcon
                                style={{marginBottom: 16}}
                                message="LuaJIT 注入器与加速模组的全局安装、更新、上传位于「系统设置」"
                                description="此处配置模板的 LuaJIT 启用状态与加速模组选项；保存模板时会同步写入各世界的 modoverrides.lua。"
                            />
                            <Form layout="vertical">
                                <Form.Item label="模板启用 LuaJIT">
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
                        children: <div style={{maxWidth: 900}}>
                            <Alert
                                type="info"
                                showIcon
                                style={{marginBottom: 16}}
                                message="FL 性能补丁库的全局安装、更新、上传位于「系统设置」"
                                description="此处保存模板默认的 FL 性能补丁启用状态及配置文件内容。"
                            />
                            <Form layout="vertical">
                                <Form.Item label="模板启用 FL 性能补丁">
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
                ]}/>}
        </Drawer>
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
                        placeholder="如 Forest2 / Caves"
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
                添加后可继续在「世界设置」中编辑世界配置，在「端口设置」中修改端口；点击「保存」后写入模板。
            </Typography.Text>
        </Modal>
    </div>;
}
