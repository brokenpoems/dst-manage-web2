import React, {useEffect, useMemo, useState} from "react";
import {Alert, Checkbox, Collapse, Divider, Empty, Input, Select, Spin, Tag, Tooltip, Typography} from "antd";
import {SearchOutlined} from "@ant-design/icons";
import {parse, format} from "lua-json";
import {getModInfoFileApi, getMyModInfoList} from "../../api/modApi.jsx";
import ModThumbnail from "../Mod/ModThumbnail.jsx";

interface ModEntry {
    key: string;
    modid: string;
    enabled: boolean;
    configuration_options: Record<string, any>;
    extra: Record<string, any>;
}

interface ModoverridesViewerProps {
    modoverrides: string;
    onChange: (value: string) => void;
}

function getSelectedCluster() {
    const match = document.cookie.match(/(?:^|;\s*)dst_selected_cluster=([^;]*)/);
    return match ? decodeURIComponent(match[1]) : '';
}

function parseModConfig(raw: any) {
    if (!raw) return {};
    if (typeof raw === 'string') {
        try {
            return JSON.parse(raw);
        } catch {
            return {};
        }
    }
    return raw;
}

function getDefaultConfigurationOptions(info: any): Record<string, any> {
    const config = parseModConfig(info?.mod_config);
    const rawOptions = Array.isArray(config?.configuration_options) ? config.configuration_options : [];
    const defaults: Record<string, any> = {};
    for (const item of rawOptions) {
        if (!item || item.name === undefined || item.name === null || item.name === '' || item.name === 'null') continue;
        if (item.default === undefined || item.default === null || item.default === '') continue;
        defaults[item.name] = item.default;
    }
    if (!Object.keys(defaults).length && info?.option_defaults && typeof info.option_defaults === 'object') {
        return {...info.option_defaults};
    }
    return defaults;
}

function parseOverrides(source: string): ModEntry[] {
    if (!source || !source.trim()) return [];
    const parsed = parse(source);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return [];
    return Object.entries(parsed).map(([rawKey, rawValue]) => {
        const key = String(rawKey).replaceAll('"', '');
        const modid = key.replace(/^workshop-/, '');
        const value = rawValue && typeof rawValue === 'object' && !Array.isArray(rawValue)
            ? rawValue as Record<string, any>
            : {};
        const {enabled, configuration_options, ...extra} = value;
        return {
            key,
            modid,
            enabled: enabled === true,
            configuration_options: configuration_options && typeof configuration_options === 'object' && !Array.isArray(configuration_options)
                ? {...configuration_options}
                : {},
            extra,
        };
    });
}

function serializeOverrides(entries: ModEntry[]): string {
    if (entries.length === 0) return 'return {}';
    const overrides: Record<string, any> = {};
    for (const entry of entries) {
        if ((entry.key === 'DontStarveLuaJIT2' || entry.modid === 'DontStarveLuaJIT2') && !entry.enabled) {
            continue;
        }
        overrides[entry.key] = {
            ...entry.extra,
            configuration_options: entry.configuration_options || {},
            enabled: entry.enabled,
        };
    }
    return format(overrides, {singleQuote: false});
}

function isHeaderOption(item: any) {
    const options = Array.isArray(item?.options) ? item.options : [];
    return (options.length === 1 && options[0]?.data === item?.default && !options[0]?.description)
        || item?.name === 'Title'
        || item?.name === ''
        || item?.name === null
        || item?.name === undefined;
}

interface ModOptionsProps {
    entry: ModEntry;
    info: any;
    onOptionChange: (key: string, name: string, value: any) => void;
}

const ModOptions: React.FC<ModOptionsProps> = ({entry, info, onOptionChange}) => {
    const config = useMemo(() => parseModConfig(info?.mod_config), [info?.mod_config]);
    const rawOptions = config?.configuration_options;
    const options = Array.isArray(rawOptions) ? rawOptions.filter((item: any) => item && item.options !== undefined) : [];

    if (!options.length) {
        return <Typography.Text type="secondary">
            {info ? '该模组没有可配置项' : '未找到该模组的本地配置信息，可在编辑页手动配置'}
        </Typography.Text>;
    }

    return <div>
        {options.map((item: any, index: number) => {
            if (isHeaderOption(item)) {
                const title = item?.label || item?.name || '';
                if (!title) return null;
                return <Divider key={index} orientation="left" plain style={{margin: '10px 0 6px'}}>
                    <span style={{fontSize: 14, fontWeight: 600}}>{title}</span>
                </Divider>;
            }
            const name = item?.name;
            if (!name) return null;
            const hasValue = Object.prototype.hasOwnProperty.call(entry.configuration_options, name);
            const currentValue = hasValue ? entry.configuration_options[name] : item.default;
            const selectOptions = Array.isArray(item?.options) ? item.options : [];
            const canSelect = typeof item?.default !== 'object'
                && selectOptions.length > 0
                && selectOptions.every((option: any) => option && (option.data === null || typeof option.data !== 'object'));
            const label = item?.label || name;
            return <div key={`${name}-${index}`} style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '5px 0',
                borderBottom: '1px solid rgba(128, 128, 128, 0.12)',
            }}>
                <div style={{flex: '0 0 42%', minWidth: 0}}>
                    <Tooltip title={item?.hover || undefined}>
                        <span style={{wordBreak: 'break-word'}}>{label}</span>
                    </Tooltip>
                </div>
                <div style={{flex: 1, minWidth: 0}}>
                    {canSelect ? <Select
                        size="small"
                        style={{width: '100%'}}
                        value={currentValue}
                        options={selectOptions.map((option: any) => ({
                            value: option.data,
                            label: option.description !== undefined && option.description !== ''
                                ? option.description
                                : String(option.data),
                        }))}
                        onChange={(value) => onOptionChange(entry.key, name, value)}
                    /> : <Typography.Text code style={{wordBreak: 'break-all'}}>
                        {JSON.stringify(currentValue)}
                    </Typography.Text>}
                </div>
            </div>;
        })}
    </div>;
};

const ModoverridesViewer: React.FC<ModoverridesViewerProps> = ({modoverrides, onChange}) => {
    const [entries, setEntries] = useState<ModEntry[]>(() => {
        try {
            return parseOverrides(modoverrides);
        } catch {
            return [];
        }
    });
    const [parseError, setParseError] = useState('');
    const [modInfos, setModInfos] = useState<Record<string, any>>({});
    const [localMods, setLocalMods] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [activeKeys, setActiveKeys] = useState<string[]>([]);
    const [keyword, setKeyword] = useState('');
    const cluster = getSelectedCluster();

    useEffect(() => {
        try {
            setEntries(parseOverrides(modoverrides));
            setParseError('');
        } catch (error: any) {
            setParseError(error?.message || String(error));
        }
    }, [modoverrides]);

    useEffect(() => {
        let cancelled = false;
        getMyModInfoList(cluster).then((resp: any) => {
            if (cancelled) return;
            if (resp?.code === 200) {
                setLocalMods(resp.data || []);
            }
        }).catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [cluster]);

    const visibleEntries = useMemo(
        () => entries.filter(entry => entry.modid !== 'DontStarveLuaJIT2' && entry.key !== 'DontStarveLuaJIT2'),
        [entries]
    );
    const displayEntries = useMemo(() => {
        const overrideMap = new Map(visibleEntries.map(entry => [entry.modid, entry]));
        const list: {entry: ModEntry; local?: any}[] = [];
        for (const mod of localMods) {
            const modid = String(mod?.modid ?? '');
            if (!modid || modid === 'DontStarveLuaJIT2') continue;
            const existing = overrideMap.get(modid);
            if (existing) {
                list.push({entry: existing, local: mod});
                overrideMap.delete(modid);
            } else {
                list.push({
                    entry: {
                        key: /^\d+$/.test(modid) ? `workshop-${modid}` : modid,
                        modid,
                        enabled: false,
                        configuration_options: {},
                        extra: {}
                    },
                    local: mod
                });
            }
        }
        for (const entry of overrideMap.values()) {
            list.push({entry, local: undefined});
        }
        return list;
    }, [visibleEntries, localMods]);
    const allModIds = useMemo(
        () => Array.from(new Set(displayEntries.map(item => item.entry.modid).filter(Boolean))),
        [displayEntries]
    );
    const allModIdsKey = allModIds.join(',');
    const enabledKeys = useMemo(
        () => new Set(visibleEntries.filter(entry => entry.enabled).map(entry => entry.key)),
        [visibleEntries]
    );
    const activeKeysFiltered = useMemo(
        () => activeKeys.filter(key => enabledKeys.has(key)),
        [activeKeys, enabledKeys]
    );

    useEffect(() => {
        if (!allModIds.length) return;
        let cancelled = false;
        setLoading(true);
        Promise.all(allModIds.map(async modid => {
            try {
                const resp: any = await getModInfoFileApi(cluster, modid);
                return [modid, resp?.code === 200 ? resp.data : null] as const;
            } catch {
                return [modid, null] as const;
            }
        })).then(results => {
            if (cancelled) return;
            setModInfos(prev => {
                const next = {...prev};
                for (const [modid, data] of results) {
                    if (data) next[modid] = data;
                }
                return next;
            });
            setLoading(false);
        });
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [allModIdsKey, cluster]);

    const commit = (next: ModEntry[]) => {
        setEntries(next);
        onChange(serializeOverrides(next));
    };

    const getDisplayEntry = (key: string) => displayEntries.find(item => item.entry.key === key)?.entry;

    const getEntryDefaults = (modid: string) => {
        const local = localMods.find(mod => String(mod?.modid) === modid);
        return getDefaultConfigurationOptions({...(local || {}), ...(modInfos[modid] || {})});
    };

    const handleEnabledChange = (key: string, enabled: boolean) => {
        if (!enabled) {
            // 禁用模组时直接从 modoverrides.lua 中移除对应词条
            if (entries.some(entry => entry.key === key)) {
                commit(entries.filter(entry => entry.key !== key));
            }
            return;
        }
        const existing = entries.find(entry => entry.key === key);
        if (existing) {
            commit(entries.map(entry => entry.key === key
                ? {
                    ...entry,
                    enabled: true,
                    configuration_options: {...getEntryDefaults(entry.modid), ...entry.configuration_options}
                }
                : entry));
            return;
        }
        const displayEntry = getDisplayEntry(key);
        if (!displayEntry) return;
        commit([...entries, {
            ...displayEntry,
            configuration_options: {...getEntryDefaults(displayEntry.modid), ...displayEntry.configuration_options},
            enabled: true
        }]);
    };

    const handleOptionChange = (key: string, name: string, value: any) => {
        const existing = entries.find(entry => entry.key === key);
        if (existing) {
            commit(entries.map(entry => entry.key === key
                ? {...entry, configuration_options: {...entry.configuration_options, [name]: value}}
                : entry));
            return;
        }
        const displayEntry = getDisplayEntry(key);
        if (!displayEntry) return;
        commit([...entries, {
            ...displayEntry,
            configuration_options: {...displayEntry.configuration_options, [name]: value}
        }]);
    };

    if (parseError) {
        return <Alert
            type="error"
            showIcon
            message="modoverrides.lua 解析失败"
            description={`${parseError}，请切换到「编辑」页修正 Lua 语法。`}
        />;
    }

    if (!displayEntries.length) {
        if (entries.length) {
            return <Empty description="当前世界仅配置了 LuaJIT 模组，其选项请前往「存档设置 → LuaJIT 加速」设置"/>;
        }
        return <Empty description="本地暂无可用模组，可前往「系统功能 → 模组管理」订阅或上传模组"/>;
    }

    const filteredEntries = (() => {
        const kw = keyword.trim().toLowerCase();
        if (!kw) return displayEntries;
        return displayEntries.filter(({entry, local}) => {
            const info = {...(local || {}), ...(modInfos[entry.modid] || {})};
            return String(entry.modid || '').toLowerCase().includes(kw)
                || String(entry.key || '').toLowerCase().includes(kw)
                || String(info?.name || '').toLowerCase().includes(kw)
                || String(local?.modid || '').toLowerCase().includes(kw)
                || String(local?.name || '').toLowerCase().includes(kw);
        });
    })();

    const collapseItems = filteredEntries.map(({entry, local}) => {
        const info = {...(local || {}), ...(modInfos[entry.modid] || {})};
        const modConfig = parseModConfig(info?.mod_config);
        return {
            key: entry.key,
            label: <div style={{display: 'flex', alignItems: 'center', gap: 12}}>
                <Checkbox
                    checked={entry.enabled}
                    onClick={event => event.stopPropagation()}
                    onChange={event => handleEnabledChange(entry.key, event.target.checked)}
                />
                <ModThumbnail src={info?.img}/>
                <div style={{minWidth: 0}}>
                    <div style={{fontWeight: 600, wordBreak: 'break-all'}}>
                        {info?.name || entry.modid}
                        {' '}
                        {entry.enabled
                            ? <Tag color="green" style={{marginInlineStart: 4}}>已启用</Tag>
                            : <Tag style={{marginInlineStart: 4}}>未启用</Tag>}
                    </div>
                    <div style={{fontSize: 12, opacity: 0.65}}>
                        ID: {entry.modid}
                        {modConfig.version ? ` · v${modConfig.version}` : ''}
                    </div>
                </div>
            </div>,
            collapsible: entry.enabled ? 'header' : 'disabled',
            showArrow: entry.enabled,
            children: entry.enabled
                ? <ModOptions entry={entry} info={info} onOptionChange={handleOptionChange}/>
                : null,
        };
    });

    return <Spin spinning={loading}>
        <div style={{display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12}}>
            <Input
                allowClear
                prefix={<SearchOutlined/>}
                style={{width: 240}}
                placeholder="搜索模组名称或 Steam ID"
                value={keyword}
                onChange={event => setKeyword(event.target.value)}
            />
        </div>
        {filteredEntries.length === 0
            ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="未找到匹配的模组"/>
            : <Collapse
                activeKey={activeKeysFiltered}
                onChange={(keys) => setActiveKeys(Array.isArray(keys) ? keys : [keys])}
                items={collapseItems}
            />}
    </Spin>;
};

export default ModoverridesViewer;
