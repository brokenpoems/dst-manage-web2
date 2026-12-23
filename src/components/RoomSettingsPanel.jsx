import React, {useEffect, useRef, useState} from 'react';
import {Button, Form, Input, InputNumber, Select, Space, Switch, Tabs, Typography} from 'antd';
import {useTranslation} from 'react-i18next';
import NameListEditor from './NameListEditor.jsx';
import MonacoEditor2 from '../pages/NewEditor2';
import {useTheme} from '../hooks/useTheme';

const scrollStyle = {
    height: 'calc(100vh - 380px)',
    minHeight: 280,
    maxHeight: 700,
    overflowY: 'auto',
    paddingRight: 8,
};

const gridStyle = {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
    columnGap: 16,
};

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

function RawFileEditor({value, onChange, language, theme}) {
    const editorRef = useRef(null);
    useEffect(() => {
        const next = value ?? '';
        if (editorRef.current?.getValue() !== next) {
            editorRef.current?.setValue(next);
        }
    }, [value]);
    return (
        <MonacoEditor2
            ref={editorRef}
            value={value ?? ''}
            language={language}
            theme={theme === 'dark' ? 'vs-dark' : ''}
            style={{
                height: 'calc(100vh - 430px)',
                minHeight: 320,
                maxHeight: 620,
                width: '100%',
            }}
            onChange={onChange}
        />
    );
}

export default function RoomSettingsPanel({
    clusterIni = {},
    onClusterChange,
    gameModeChoices = [],
    onGameModeChange,
    showIdentityFields = false,
    tokenField,
    descriptionExtra,
    lists,
    files = [],
    onSave,
    saving = false,
    onEnterEdit,
    onLeaveEdit,
}) {
    const {t} = useTranslation();
    const {theme} = useTheme();
    const [viewMode, setViewMode] = useState('view');
    const [activeTab, setActiveTab] = useState('base');
    const [passwordUnlocked, setPasswordUnlocked] = useState(false);
    const [tokenUnlocked, setTokenUnlocked] = useState(false);

    const patch = (key, value) => onClusterChange?.({[key]: value});

    const handleGameModeChange = (value) => {
        if (onGameModeChange) {
            onGameModeChange(value);
        } else {
            patch('game_mode', value);
        }
    };

    const renderText = (label, key, placeholder, tooltipKey) => (
        <Form.Item label={label} tooltip={tooltipKey ? t(tooltipKey) : undefined}>
            <Input
                value={clusterIni[key] ?? ''}
                onChange={e => patch(key, e.target.value)}
                placeholder={placeholder}
            />
        </Form.Item>
    );

    const renderNumber = (label, key, min, max, tooltipKey) => (
        <Form.Item label={label} tooltip={tooltipKey ? t(tooltipKey) : undefined}>
            <InputNumber
                style={{width: '100%'}}
                min={min}
                max={max}
                value={clusterIni[key]}
                onChange={value => patch(key, value ?? 0)}
            />
        </Form.Item>
    );

    const renderSwitch = (label, key, tooltipKey, extra) => (
        <Form.Item label={label} tooltip={tooltipKey ? t(tooltipKey) : undefined} extra={extra}>
            <Switch
                checked={!!clusterIni[key]}
                onChange={checked => patch(key, checked)}
            />
        </Form.Item>
    );

    const listTabs = [];
    if (lists?.admin) {
        listTabs.push({
            key: 'admin',
            label: t('cluster.adminlist'),
            forceRender: true,
            children: (
                <div style={scrollStyle}>
                    <NameListEditor
                        title={t('cluster.adminlist')}
                        tips="每行一个 KuID，支持保存、选择文件导入、导出文件、直接添加和批量粘贴添加。"
                        value={lists.admin.text}
                        onChange={lists.admin.onChange}
                        onSave={lists.admin.onSave}
                        saving={lists.admin.saving}
                    />
                </div>
            ),
        });
    }
    if (lists?.white) {
        listTabs.push({
            key: 'white',
            label: t('cluster.whitelist'),
            forceRender: true,
            children: (
                <div style={scrollStyle}>
                    <NameListEditor
                        title={t('cluster.whitelist')}
                        tips="每行一个 KuID，支持保存、选择文件导入、导出文件、直接添加和批量粘贴添加。"
                        value={lists.white.text}
                        onChange={lists.white.onChange}
                        onSave={lists.white.onSave}
                        saving={lists.white.saving}
                    />
                </div>
            ),
        });
    }
    if (lists?.black) {
        listTabs.push({
            key: 'black',
            label: t('cluster.blacklist'),
            forceRender: true,
            children: (
                <div style={scrollStyle}>
                    <NameListEditor
                        title={t('cluster.blacklist')}
                        tips="每行一个 KuID，支持保存、选择文件导入、导出文件、直接添加和批量粘贴添加。"
                        value={lists.black.text}
                        onChange={lists.black.onChange}
                        onSave={lists.black.onSave}
                        saving={lists.black.saving}
                    />
                </div>
            ),
        });
    }

    const viewItems = [
        {
            key: 'base',
            label: t('cluster.BaseSetting'),
            forceRender: true,
            children: (
                <div style={scrollStyle}>
                    <Form layout="vertical">
                        <div style={gridStyle}>
                            {showIdentityFields && renderText(
                                t('cluster.cluster_name'),
                                'cluster_name',
                                t('cluster.placeholder.cluster_name'),
                                'cluster.tooltip.cluster_name',
                            )}
                            {renderText(
                                t('cluster.cluster_language'),
                                'cluster_language',
                                'zh',
                                'cluster.tooltip.cluster_language',
                            )}
                            <Form.Item label={t('cluster.game_mode')} tooltip={t('cluster.tooltip.game_mode')}>
                                <Select
                                    value={clusterIni.game_mode || 'survival'}
                                    onChange={handleGameModeChange}
                                    options={gameModeChoices}
                                />
                            </Form.Item>
                            {clusterIni.game_mode === 'customization' && (
                                <Form.Item
                                    label={t('cluster.customization_mode')}
                                    tooltip={t('cluster.tooltip.customization_mode')}
                                >
                                    <Input
                                        value={clusterIni.customization_mode ?? ''}
                                        onChange={e => patch('customization_mode', e.target.value)}
                                        placeholder={t('cluster.placeholder.customization_mode')}
                                        maxLength={20}
                                    />
                                </Form.Item>
                            )}
                            <Form.Item label="游戏偏好（cluster_intention）" tooltip={t('cluster.tooltip.cluster_intention')}>
                                <Select
                                    value={clusterIni.cluster_intention || 'cooperative'}
                                    onChange={value => patch('cluster_intention', value)}
                                    options={[
                                        {label: '合作（cooperative）', value: 'cooperative'},
                                        {label: '竞争（competitive）', value: 'competitive'},
                                        {label: '社交（social）', value: 'social'},
                                        {label: '疯狂（madness）', value: 'madness'},
                                    ]}
                                />
                            </Form.Item>
                            {renderNumber(
                                t('cluster.max_players'),
                                'max_players',
                                1,
                                16,
                                'cluster.tooltip.max_players',
                            )}
                            {showIdentityFields && (
                                <Form.Item label={t('cluster.cluster_password')}>
                                    <Space.Compact style={{width: '100%'}}>
                                        <Input.Password
                                            value={clusterIni.cluster_password ?? ''}
                                            onChange={e => patch('cluster_password', e.target.value)}
                                            maxLength={20}
                                            autoComplete="new-password"
                                            readOnly={!passwordUnlocked}
                                            onFocus={() => setPasswordUnlocked(true)}
                                            onClick={() => setPasswordUnlocked(true)}
                                        />
                                        <Button onClick={() => {
                                            setPasswordUnlocked(true);
                                            patch('cluster_password', generateRandomPassword());
                                        }}>
                                            随机生成密码
                                        </Button>
                                    </Space.Compact>
                                </Form.Item>
                            )}
                            {tokenField && (
                                <Form.Item label={t('cluster.cluster_token')} tooltip={t('cluster.tooltip.cluster_token')}>
                                    <Input.Password
                                        value={tokenField.value ?? ''}
                                        onChange={e => tokenField.onChange?.(e.target.value)}
                                        placeholder={t('cluster.placeholder.cluster_token')}
                                        autoComplete="new-password"
                                        readOnly={tokenField.readOnly || !tokenUnlocked}
                                        onFocus={() => setTokenUnlocked(true)}
                                        onClick={() => setTokenUnlocked(true)}
                                    />
                                </Form.Item>
                            )}
                            {renderSwitch(t('cluster.pvp'), 'pvp', 'cluster.tooltip.pvp')}
                            {renderSwitch(t('cluster.vote_enabled'), 'vote_enabled', 'cluster.tooltip.vote_enabled')}
                            {renderSwitch('投票踢人', 'vote_kick_enabled')}
                            {renderSwitch(t('cluster.pause_when_nobody'), 'pause_when_nobody', 'cluster.tooltip.pause_when_nobody')}
                            {renderSwitch(t('cluster.console_enabled'), 'console_enabled', 'cluster.tooltip.console_enabled')}
                            {renderSwitch(t('cluster.offline_cluster'), 'offline_cluster', 'cluster.tooltip.offline_cluster')}
                            {renderSwitch(t('cluster.lan_only_cluster'), 'lan_only_cluster', 'cluster.tooltip.lan_only_cluster')}
                            {renderNumber(t('cluster.whitelist_slots'), 'whitelist_slots', 0, undefined, 'cluster.tooltip.whitelist_slots')}
                            {renderNumber(t('cluster.tick_rate'), 'tick_rate', 1, undefined, 'cluster.tooltip.tick_rate')}
                            {renderNumber(t('cluster.max_snapshots'), 'max_snapshots', 0, undefined, 'cluster.tooltip.max_snapshots')}
                        </div>
                        {showIdentityFields && (
                            <Form.Item label={t('cluster.cluster_description')} extra={descriptionExtra}>
                                <Input.TextArea
                                    rows={2}
                                    value={clusterIni.cluster_description ?? ''}
                                    onChange={e => patch('cluster_description', e.target.value)}
                                />
                            </Form.Item>
                        )}
                    </Form>
                </div>
            ),
        },
        {
            key: 'shard',
            label: t('cluster.ShardSetting'),
            forceRender: true,
            children: (
                <div style={scrollStyle}>
                    <Form layout="vertical">
                        <div style={gridStyle}>
                            {renderNumber(t('cluster.master_port'), 'master_port', 1, 65535, 'cluster.tooltip.master_port')}
                            {renderSwitch(t('cluster.shard_enabled'), 'shard_enabled', 'cluster.tooltip.shard_enabled')}
                            {renderText(t('cluster.bind_ip'), 'bind_ip', '127.0.0.1', 'cluster.tooltip.bind_ip')}
                            {renderText(t('cluster.master_ip'), 'master_ip', '127.0.0.1', 'cluster.tooltip.master_ip')}
                            {renderText(t('cluster.cluster_key'), 'cluster_key', '', 'cluster.tooltip.cluster_key')}
                        </div>
                    </Form>
                </div>
            ),
        },
        {
            key: 'steam',
            label: t('cluster.SteamSetting'),
            forceRender: true,
            children: (
                <div style={scrollStyle}>
                    <Form layout="vertical">
                        <div style={gridStyle}>
                            {renderText(t('cluster.steam_group_id'), 'steam_group_id', '', 'cluster.tooltip.steam_group_id')}
                            {renderSwitch(t('cluster.steam_group_only'), 'steam_group_only', 'cluster.tooltip.steam_group_only')}
                            {renderSwitch(t('cluster.steam_group_admins'), 'steam_group_admins', 'cluster.tooltip.steam_group_admins')}
                        </div>
                    </Form>
                </div>
            ),
        },
        ...listTabs,
    ];

    const fileItems = files.map(file => {
        const ext = (file.fileName || file.key || '').split('.').pop();
        return {
            key: file.key,
            label: file.fileName || file.label || file.key,
            children: (
                <div>
                    <div style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        marginBottom: 8,
                    }}>
                        <Typography.Text code>{file.fileName || file.key}</Typography.Text>
                        <Space size={8}>
                            {file.onRefresh && (
                                <Button size="small" loading={file.loading} onClick={file.onRefresh}>
                                    刷新
                                </Button>
                            )}
                            {file.onSave && (
                                <Button size="small" type="primary" loading={file.saving} onClick={file.onSave}>
                                    {file.saveText || '保存'}
                                </Button>
                            )}
                        </Space>
                    </div>
                    <RawFileEditor
                        value={file.value}
                        onChange={file.onChange}
                        language={file.language || (ext === 'ini' ? 'ini' : 'plaintext')}
                        theme={theme}
                    />
                </div>
            ),
        };
    });

    return (
        <Tabs
            type="card"
            activeKey={viewMode}
            onChange={(key) => {
                setViewMode(key);
                if (key === 'edit') {
                    onEnterEdit?.();
                } else {
                    onLeaveEdit?.();
                }
            }}
            items={[
                {
                    key: 'view',
                    label: t('level.view'),
                    forceRender: true,
                    children: (
                        <>
                            <Tabs
                                type="card"
                                activeKey={activeTab}
                                onChange={setActiveTab}
                                destroyInactiveTabPane={false}
                                items={viewItems}
                            />
                            {onSave && (
                                <div style={{marginTop: 12}}>
                                    <Button type="primary" loading={saving} onClick={onSave}>
                                        {t('cluster.save')}
                                    </Button>
                                </div>
                            )}
                        </>
                    ),
                },
                {
                    key: 'edit',
                    label: t('level.edit'),
                    children: (
                        <Tabs type="card" items={fileItems}/>
                    ),
                },
            ]}
        />
    );
}
