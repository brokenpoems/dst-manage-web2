import React, {useEffect, useState} from "react";
import {Alert, Col, message, Row, Select, Tabs} from "antd";
import {parse} from "lua-json";
// @ts-expect-error luaparse does not ship TypeScript declarations.
import luaparse from "luaparse";
import './index.css';
import {useTranslation} from "react-i18next";
import i18n from "../../locales/i18n.tsx";

function getLevelObject(value: string): Record<string, any> {
    try {
        return parse(value)
    } catch (error) {
        message.warning(i18n.t("level.warning.lua.error"))
        console.log(error)
        return {}
    }
}

function isPorklandPresetEnabled(modoverrides?: string) {
    if (!modoverrides) return false;
    try {
        const modObject = parse(modoverrides);
        const entry = modObject?.['workshop-3322803908'] ?? modObject?.['3322803908'];
        if (entry?.enabled !== true) return false;
        const options = entry?.configuration_options;
        if (options && options.enable_porkland_preset === false) return false;
        return true;
    } catch {
        return false;
    }
}

type LuaNode = {
    type: string;
    range: [number, number];
    fields?: {key?: {type: string; name?: string; raw?: string}; value: LuaNode}[];
};

function tableField(table: LuaNode, name: string) {
    if (table.type !== 'TableConstructorExpression') throw new Error('Expected a Lua table');
    // The last assignment wins when a key occurs more than once.
    return table.fields?.slice().reverse().find(({key}) =>
        key?.type === 'Identifier' ? key.name === name :
            key?.type === 'StringLiteral' && parse('return ' + key.raw) === name
    )?.value;
}

// Edit just the selected value. Reformatting the entire table loses comments
// and turns escaped line breaks in descriptions into invalid short strings.
function updateOverride(source: string, name: string, value: string) {
    const {body} = luaparse.parse(source, {ranges: true, comments: false});
    if (body.length !== 1 || body[0].type !== 'ReturnStatement' || body[0].arguments.length !== 1) {
        throw new Error('Expected a returned world configuration');
    }
    const root: LuaNode = body[0].arguments[0];
    const overrides = tableField(root, 'overrides');
    const current = overrides && tableField(overrides, name);
    const literal = JSON.stringify(value);
    let result: string;
    if (current) {
        const [start, end] = current.range;
        result = source.slice(0, start) + literal + source.slice(end);
    } else {
        const pos = (overrides ?? root).range[0] + 1;
        const pair = '[' + JSON.stringify(name) + ']=' + literal;
        const field = overrides ? pair : 'overrides={' + pair + '}';
        result = source.slice(0, pos) + field + ', ' + source.slice(pos);
    }
    if (parse(result)?.overrides?.[name] !== value) throw new Error('Invalid world setting');
    return result;
}

interface GroupProps {
    leveldataoverride: string;
    data: Record<string, Record<string, any>>;
    url: string;
    leveldataoverrideObject: Record<string, any>;
    onStateChange: (name: string, newValue: any) => void;
    changeValue: (value: string) => void;
    lockedItems?: Record<string, boolean>;
}

const Group: React.FC<GroupProps> = ({
    leveldataoverride, data, url, leveldataoverrideObject, onStateChange, changeValue, lockedItems
}) => {
    function iconStyle(group: string, item: any) {
        const atlas = item.atlas ?? data[group].atlas
        const sheet = atlas.name ? `/misc/${atlas.name}.webp` : url
        // 游戏原图每格 128 像素，随面板发布的图集每格 64 像素。
        const x = Math.round(item.image.x * atlas.width / atlas.item_size) * 64
        const y = Math.round(item.image.y * atlas.height / atlas.item_size) * 64
        return {backgroundImage: `url(${sheet})`, backgroundPosition: `-${x}px -${y}px`}
    }

    return (
        <>
            {Object.keys(data ?? {})
                .sort((a, b) => data[a].order - data[b].order)
                .map(key =>
                    <div key={key} style={{ overflow: 'hidden' }}>
                        <h3>{data[key].text}</h3>
                        <Row gutter={[16, 16]}>
                            {Object.entries<Record<string, any>>(data[key].items)
                                .map(([key2, value]) =>
                                    <Col key={key2} xs={24} sm={12} md={8} lg={8} xl={4}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                            <div style={{
                                                width: '64px',
                                                height: '64px',
                                                flexShrink: 0,
                                                ...iconStyle(key, value)
                                            }}/>
                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                <span>{value.text}</span>
                                                <Item
                                                    options={Object.entries<string>(value.desc ?? data[key].desc ?? {}).map(([value, label]) => ({value, label}))}
                                                    currentValue={leveldataoverrideObject?.[key2]}
                                                    defaultValue={value.value}
                                                    name={key2}
                                                    leveldataoverride={leveldataoverride ?? ''}
                                                    onStateChange={onStateChange}
                                                    changeValue={changeValue}
                                                    disabled={value.locked === true || lockedItems?.[key2] === true}
                                                />
                                            </div>
                                        </div>
                                    </Col>)
                            }
                        </Row>
                    </div>
                )}
        </>
    );
}

interface ItemProps {
    currentValue: any;
    defaultValue: any;
    options: Array<{ value: string; label: string }>;
    name: string;
    leveldataoverride: string,
    onStateChange: (name: string, newValue: any) => void;
    changeValue: (value: string) => void;
    disabled?: boolean;
}

const Item: React.FC<ItemProps> = ({
                                       currentValue,
                                       defaultValue,
                                       options,
                                       name,
                                       leveldataoverride,
                                       onStateChange,
                                       changeValue,
                                       disabled
                                   }) => {
    const {t} = useTranslation();
    const isDefault = currentValue == null || currentValue === defaultValue;

    function handleChange(value: string) {
        try {
            changeValue(updateOverride(leveldataoverride, name, value));
            onStateChange(name, value);
        } catch (error) {
            console.log(error)
            message.warning(t("level.warning.lua.error"));
        }
    }

    const selectClassName = isDefault ? "" : "selected";
    return (
        <div>
            <Select
                style={{width: '100%'}}
                value={currentValue ?? defaultValue}
                onChange={handleChange}
                className={selectClassName}
                options={options}
                disabled={disabled}
            />
        </div>
    );
}

const LevelViewEditor: React.FC<{
    leveldataoverride?: string;
    modoverrides?: string;
    dstWorldSetting: any;
    changeValue: (value: string) => void;
    porklandSetting: any;
}> = ({leveldataoverride, modoverrides, dstWorldSetting, changeValue, porklandSetting}) => {

    const {t} = useTranslation();
    const {i18n} = useTranslation();
    const [lang, setLang] = useState(i18n.language);
    useEffect(() => {
        const handleLanguageChange = (lng: string) => {
            setLang(lng);
        };

        i18n.on("languageChanged", handleLanguageChange);
        return () => {
            i18n.off("languageChanged", handleLanguageChange);
        };
    }, [i18n]);

    const [leveldataoverrideObject, setLeveldataoverrideObject] = useState<Record<string, any>>(getLevelObject(leveldataoverride || '')?.overrides);
    const [levelType, setLevelType] = useState<string>()
    useEffect(() => {
        const levelObject = getLevelObject(leveldataoverride || '');
        setLevelType(levelObject?.location);
        setLeveldataoverrideObject(levelObject?.overrides)
    }, [leveldataoverride]);

    // 获取世界默认值
    const forestWorldGenGroup = lang.includes('zh') ? dstWorldSetting.zh.forest.WORLDGEN_GROUP : dstWorldSetting.en.forest.WORLDGEN_GROUP;
    const forestWorldSettingsGroup = lang.includes('zh') ? dstWorldSetting.zh.forest.WORLDSETTINGS_GROUP : dstWorldSetting.en.forest.WORLDSETTINGS_GROUP;
    const cavesWorldGenGroup = lang.includes('zh') ? dstWorldSetting.zh.cave.WORLDGEN_GROUP : dstWorldSetting.en.cave.WORLDGEN_GROUP;
    const cavesWorldSettingsGroup = lang.includes('zh') ? dstWorldSetting.zh.cave.WORLDSETTINGS_GROUP : dstWorldSetting.en.cave.WORLDSETTINGS_GROUP;

    const scroll = (children: React.ReactNode) => (
        <div className={'scrollbar'} style={{
            height: 'calc(100vh - 500px)',
            minHeight: 260,
            maxHeight: 800,
            overflowY: 'auto',
        }}>{children}</div>
    );

    const porklandPresetFixed = isPorklandPresetEnabled(modoverrides);
    const isPorklandLevel = levelType === 'porkland' || levelType === 'hamlet';
    useEffect(() => {
        if (!isPorklandLevel || !porklandPresetFixed) return;
        if (!leveldataoverride || leveldataoverrideObject?.task_set === 'porkland') return;
        try {
            const next = updateOverride(leveldataoverride, 'task_set', 'porkland');
            setLeveldataoverrideObject(current => ({...(current || {}), task_set: 'porkland'}));
            changeValue(next);
        } catch (error) {
            console.log(error);
        }
    }, [isPorklandLevel, porklandPresetFixed, leveldataoverrideObject, leveldataoverride, changeValue]);

    const porklandWorldGenGroup = (() => {
        const base = porklandSetting?.WORLDGEN_GROUP;
        if (!base || !porklandPresetFixed) return base;
        const groups: Record<string, any> = {};
        Object.entries(base).forEach(([groupKey, group]: [string, any]) => {
            const items: Record<string, any> = {};
            Object.entries(group?.items || {}).forEach(([itemKey, itemValue]: [string, any]) => {
                if (itemKey === 'task_set') {
                    items[itemKey] = {
                        ...itemValue,
                        value: 'porkland',
                        desc: {porkland: itemValue?.desc?.porkland || '村庄'},
                        locked: true,
                    };
                } else {
                    items[itemKey] = itemValue;
                }
            });
            groups[groupKey] = {...group, items};
        });
        return groups;
    })();

    const porklandItems = [
        {
            label: t("level.worldSettings"),
            children: scroll(<Group
                leveldataoverride={leveldataoverride ?? ''}
                data={porklandSetting?.WORLDSETTINGS_GROUP}
                url={"/misc/customization_porkland.webp"}
                leveldataoverrideObject={leveldataoverrideObject}
                onStateChange={(name, newValue) => {
                    setLeveldataoverrideObject(current => ({...current, [name]: newValue}));
                }}
                changeValue={changeValue}
            />),
            key: '1'
        },
        {
            label: t("level.worldGeneration"),
            children: scroll(<Group
                leveldataoverride={leveldataoverride ?? ''}
                data={porklandWorldGenGroup}
                url={"/misc/customization_porkland.webp"}
                leveldataoverrideObject={leveldataoverrideObject}
                onStateChange={(name, newValue) => {
                    setLeveldataoverrideObject(current => ({...current, [name]: newValue}));
                }}
                changeValue={changeValue}
            />),
            key: '2'
        }
    ];

    const forestItems = [
        {
            label: t("level.worldSettings"),
            children: scroll(<Group
                leveldataoverride={leveldataoverride ?? ''}
                data={forestWorldSettingsGroup}
                url={"/misc/worldsettings_customization.webp"}
                leveldataoverrideObject={leveldataoverrideObject}
                onStateChange={(name, newValue) => {
                    setLeveldataoverrideObject(current => ({...current, [name]: newValue}));
                }}
                changeValue={changeValue}
            />),
            key: '1'
        },
        {
            label: t("level.worldGeneration"),
            children: scroll(<Group
                leveldataoverride={leveldataoverride ?? ''}
                data={forestWorldGenGroup}
                url={"/misc/worldgen_customization.webp"}
                leveldataoverrideObject={leveldataoverrideObject}
                onStateChange={(name, newValue) => {
                    setLeveldataoverrideObject(current => ({...current, [name]: newValue}));
                }}
                changeValue={changeValue}
            />),
            key: '2'
        }
    ];

    const buildSpecialItems = (mode: 'lavaarena' | 'quagmire' | 'shipwrecked' | 'volcanoworld') => {
        const overrideKeys = new Set(Object.keys(leveldataoverrideObject || {}));
        const filterGroups = (groups: Record<string, any> | undefined) => {
            const result: Record<string, any> = {};
            Object.keys(groups || {}).forEach(groupKey => {
                const group = groups[groupKey];
                const items: Record<string, any> = {};
                Object.entries(group?.items || {}).forEach(([itemKey, itemValue]) => {
                    if (overrideKeys.has(itemKey)) items[itemKey] = {...(itemValue as any)};
                });
                if (Object.keys(items).length > 0) result[groupKey] = {...group, items};
            });
            return result;
        };
        const useCaveGroups = mode === 'volcanoworld';
        const worldGenGroup = filterGroups(useCaveGroups ? cavesWorldGenGroup : forestWorldGenGroup);
        const worldSettingsGroup = filterGroups(useCaveGroups ? cavesWorldSettingsGroup : forestWorldSettingsGroup);
        const isZh = lang.includes('zh');
        let patches: Record<string, Record<string, string>> = {};
        if (mode === 'lavaarena') {
            let forgeModEnabled = false;
            try {
                const modObject = modoverrides ? parse(modoverrides) : {};
                const forgeEntry = modObject?.['workshop-1938752683'] ?? modObject?.['1938752683'];
                forgeModEnabled = forgeEntry?.enabled === true;
            } catch {
                forgeModEnabled = false;
            }
            if (forgeModEnabled) {
                patches = {
                    task_set: {lavaarena_taskset: isZh ? '熔炉' : 'The Forge'},
                    start_location: {lavaarena: isZh ? '熔炉' : 'The Forge'},
                };
            }
        } else if (mode === 'quagmire') {
            patches = {
                task_set: {quagmire_taskset: isZh ? '暴食' : 'The Gorge'},
                start_location: {quagmire_startlocation: isZh ? '暴食' : 'The Gorge'},
            };
        } else if (mode === 'shipwrecked') {
            patches = {
                task_set: {shipwrecked: isZh ? '海难' : 'Shipwrecked'},
                start_location: {shipwrecked_default: isZh ? '海难' : 'Shipwrecked'},
            };
        } else {
            patches = {
                task_set: {volcano: isZh ? '火山' : 'Volcano'},
                start_location: {volcano_default: isZh ? '火山' : 'Volcano'},
            };
        }
        Object.values(worldGenGroup).forEach((group: any) => {
            Object.keys(patches).forEach(key => {
                const item = group?.items?.[key];
                if (item) group.items[key] = {...item, desc: {...(item.desc || {}), ...patches[key]}};
            });
        });
        return [
            {
                label: t("level.worldSettings"),
                children: scroll(<Group
                    leveldataoverride={leveldataoverride ?? ''}
                    data={worldSettingsGroup}
                    url={"/misc/worldsettings_customization.webp"}
                    leveldataoverrideObject={leveldataoverrideObject}
                    onStateChange={(name, newValue) => {
                        setLeveldataoverrideObject(current => ({...current, [name]: newValue}));
                    }}
                    changeValue={changeValue}
                />),
                key: '1'
            },
            {
                label: t("level.worldGeneration"),
                children: scroll(<Group
                    leveldataoverride={leveldataoverride ?? ''}
                    data={worldGenGroup}
                    url={"/misc/worldgen_customization.webp"}
                    leveldataoverrideObject={leveldataoverrideObject}
                    onStateChange={(name, newValue) => {
                        setLeveldataoverrideObject(current => ({...current, [name]: newValue}));
                    }}
                    changeValue={changeValue}
                />),
                key: '2'
            }
        ];
    };

    const lavaarenaItems = buildSpecialItems('lavaarena');
    const quagmireItems = buildSpecialItems('quagmire');
    const shipwreckedItems = buildSpecialItems('shipwrecked');
    const volcanoworldItems = buildSpecialItems('volcanoworld');

    const caveItems = [
        {
            label: t("level.worldSettings"),
            children: scroll(<Group
                leveldataoverride={leveldataoverride ?? ''}
                data={cavesWorldSettingsGroup}
                url={"/misc/worldsettings_customization.webp"}
                leveldataoverrideObject={leveldataoverrideObject}
                onStateChange={(name, newValue) => {
                    setLeveldataoverrideObject(current => ({...current, [name]: newValue}));
                }}
                changeValue={changeValue}
            />),
            key: 3,
        },
        {
            label: t("level.worldGeneration"),
            children: scroll(<Group
                leveldataoverride={leveldataoverride ?? ''}
                data={cavesWorldGenGroup}
                url={"/misc/worldgen_customization.webp"}
                leveldataoverrideObject={leveldataoverrideObject}
                onStateChange={(name, newValue) => {
                    setLeveldataoverrideObject(current => ({...current, [name]: newValue}));
                }}
                changeValue={changeValue}
            />),
            key: 4,
        },
    ];

    return (
        <>
            {levelType === 'forest' && <Tabs items={forestItems}/>}
            {levelType === 'cave' && <Tabs items={caveItems}/>}
            {isPorklandLevel && <Tabs items={porklandItems}/>}
            {levelType === 'lavaarena' && <Tabs items={lavaarenaItems}/>}
            {levelType === 'quagmire' && <Tabs items={quagmireItems}/>}
            {levelType === 'shipwrecked' && <Tabs items={shipwreckedItems}/>}
            {levelType === 'volcanoworld' && <Tabs items={volcanoworldItems}/>}
            {!!levelType && !['forest', 'cave', 'porkland', 'hamlet', 'lavaarena', 'quagmire', 'shipwrecked', 'volcanoworld'].includes(levelType) && (
                <Alert style={{marginBottom: '4px'}} message={`${t("level.warning.not.support.view")} ${levelType}`}
                       type="info" showIcon closable/>
            )}
        </>
    );
}

export default LevelViewEditor;
