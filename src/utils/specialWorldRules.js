import {parse} from 'lua-json';

export const SPECIAL_MOD_RULES = [
    {
        mode: 'seaFishing',
        label: '海难',
        ids: ['workshop-3435352667', '3435352667', 'workshop-1467214795', '1467214795'],
    },
    {
        mode: 'hamlet',
        label: '哈姆雷特',
        ids: [
            'workshop-3322803908', '3322803908',
            'workshop-2941527805', '2941527805',
            'workshop-3750536829', '3750536829',
        ],
    },
    {
        mode: 'lavaarena',
        label: '熔炉',
        ids: ['workshop-1938752683', '1938752683'],
    },
    {
        mode: 'quagmire',
        label: '暴食',
        ids: ['workshop-1918927570', '1918927570'],
    },
];

export function getSpecialModeLabel(mode) {
    return SPECIAL_MOD_RULES.find(rule => rule.mode === mode)?.label || mode;
}

function getEnabledModIds(modoverrides) {
    try {
        const table = parse(modoverrides || 'return {}');
        if (!table || typeof table !== 'object') return new Set();
        return new Set(
            Object.entries(table)
                .filter(([, entry]) => entry && typeof entry === 'object' && entry.enabled === true)
                .map(([id]) => String(id)),
        );
    } catch {
        return new Set();
    }
}

export function findNewlyEnabledSpecialMode(oldOverrides, newOverrides) {
    const before = getEnabledModIds(oldOverrides);
    const after = getEnabledModIds(newOverrides);
    for (const rule of SPECIAL_MOD_RULES) {
        if (rule.ids.some(id => after.has(id) && !before.has(id))) {
            return rule.mode;
        }
    }
    return null;
}

export function isSpecialModeApplicable(mode, worldName) {
    const isCaves = worldName === 'Caves';
    if (mode === 'seaFishing') return true;
    return !isCaves;
}

export function getSpecialWorldRuleLua(meta, mode, worldName) {
    if (!meta) return '';
    const isCaves = worldName === 'Caves';
    if (mode === 'seaFishing') {
        return isCaves ? (meta.volcanoworld || '') : (meta.shipwrecked || '');
    }
    if (isCaves) return '';
    if (mode === 'hamlet') return meta.hamlet || '';
    if (mode === 'lavaarena') return meta.lavaarena || '';
    if (mode === 'quagmire') return meta.quagmire || '';
    return '';
}
