import React, {useEffect, useState} from 'react';
import {useParams} from "react-router-dom";
import {useTranslation} from "react-i18next";
import {
    Avatar, Button,
    Card,
    Flex,
    List,
    message,
    Modal,
    Popconfirm,
    Progress,
    Space,
    Spin,
    Switch,
    Table,
    Tag,
    Tooltip,
    Typography
} from 'antd';
import {CodeOutlined, ReloadOutlined} from '@ant-design/icons';

import {parse} from "lua-json";

import {getLevelStatusApi, getStartCommandApi, restartLevelApi, startLevelApi} from "../../../api/levelApi";
import {useLevelsStore} from "../../../store/useLevelsStore.tsx";
import {ProCard} from "@ant-design/pro-components";
import {useThemeConfigStore} from "../../../store/useThemeConfigStore.tsx";


function formatData(data, num) {
    const numValue = Number(data)
    return Number.isFinite(numValue) ? numValue.toFixed(num) : (0).toFixed(num)
}

function roundTo(value, digits = 1) {
    const numValue = Number(value)
    if (!Number.isFinite(numValue)) return 0
    const factor = 10 ** digits
    return Math.round(numValue * factor) / factor
}


export default () => {

    const levels = useLevelsStore((state) => state.levels)
    const setLevels = useLevelsStore((state) => state.setLevels)

    const normalizeLevels = (data) => {
        return data.map(level => {
            const item = {
                key: level.uuid,
                uuid: level.uuid,
                levelName: level.levelName,
                location: '未知',
                ps: level.ps,
                Ps: level.Ps,
                status: level.status
            }
            try {
                const parsed = parse(level.leveldataoverride)
                item.location = parsed.location
            } catch (error) {
                console.log(error)
            }
            return item
        })
    }

    const refreshLevelStatus = () => {
        return getLevelStatusApi()
                .then(resp => {
                    if (resp.code === 200) {
                        const items = normalizeLevels(resp.data)
                        setLevels(items)
                        return items
                    }
                    return []
                })
                .catch(error => {
                    console.log(error)
                    message.error(t('panel.refreshLevelStatus.error'))
                    return []
                })
    }

    useEffect(() => {
        refreshLevelStatus()
        const timerId = setInterval(() => {
            refreshLevelStatus()
        }, 3000)

        return () => {
            clearInterval(timerId); // 组件卸载时清除定时器
        };
    }, [])

    const {cluster} = useParams()
    const [spin, setSpin] = useState(false)
    const [pendingActions, setPendingActions] = useState({})
    const [commandModalOpen, setCommandModalOpen] = useState(false)
    const [commandLoading, setCommandLoading] = useState(false)
    const [startCommands, setStartCommands] = useState([])
    const [commandTitle, setCommandTitle] = useState('启动命令')
    const {t} = useTranslation()

    const showStartCommands = (levelName) => {
        setCommandModalOpen(true)
        setCommandLoading(true)
        setStartCommands([])
        setCommandTitle(levelName ? `启动命令：${levelName}` : '全部世界启动命令')
        getStartCommandApi(cluster || "", levelName)
            .then(resp => {
                if (resp.code === 200) {
                    setStartCommands(resp.data || [])
                } else {
                    message.error(resp.msg || '获取启动命令失败')
                }
            })
            .catch(error => {
                console.log(error)
                message.error('获取启动命令失败')
            })
            .finally(() => setCommandLoading(false))
    }

    const setLevelPending = (uuid, action) => {
        setPendingActions(prev => {
            const next = {...prev}
            if (action) {
                next[uuid] = action
            } else {
                delete next[uuid]
            }
            return next
        })
    }

    const waitForLevelStatus = async (uuid, expectedStatus, attempts = 12) => {
        for (let i = 0; i < attempts; i++) {
            const items = await refreshLevelStatus()
            const level = items.find(item => item.uuid === uuid)
            if (level && level.status === expectedStatus) {
                return true
            }
            await new Promise(resolve => setTimeout(resolve, 1000))
        }
        return false
    }

    const statusOnClick = async (checked, event, levelName, uuid) => {
        const prefix = checked ? t('panel.start.up') : t('panel.start.down')
        setLevelPending(uuid, checked ? 'starting' : 'stopping')
        try {
            const resp = await startLevelApi(cluster || "", uuid, checked)
            if (resp.code !== 200) {
                message.error(`${prefix} ${levelName}${t('panel.failed')} ${resp.msg || ''}`)
                await refreshLevelStatus()
                return
            }

            const ok = await waitForLevelStatus(uuid, checked)
            if (ok) {
                message.success(`${prefix} ${levelName}`)
            } else {
                message.error(`${prefix} ${levelName}${t('panel.failed')}：${t('panel.processStatusUnconfirmed')}`)
            }
        } catch (error) {
            console.log(error)
            message.error(`${prefix} ${levelName}${t('panel.failed')}`)
            await refreshLevelStatus()
        } finally {
            setLevelPending(uuid, null)
        }
    }

    const restartOnClick = async (levelName, uuid) => {
        setLevelPending(uuid, 'restarting')
        try {
            const resp = await restartLevelApi(cluster || "", uuid)
            if (resp.code !== 200) {
                message.error(`${t('panel.restart.error', {name: levelName})} ${resp.msg || ''}`)
                await refreshLevelStatus()
                return
            }

            const ok = await waitForLevelStatus(uuid, true)
            if (ok) {
                message.success(t('panel.restart.success', {name: levelName}))
            } else {
                message.error(`${t('panel.restart.error', {name: levelName})}：${t('panel.processStatusUnconfirmed')}`)
            }
        } catch (error) {
            console.log(error)
            message.error(t('panel.restart.error', {name: levelName}))
            await refreshLevelStatus()
        } finally {
            setLevelPending(uuid, null)
        }
    }

    const columns = [
        {
            title: t('panel.levelName'),
            dataIndex: 'levelName',
            key: 'levelName',
            hideInSearch: true,
            render: (text, record) => (
                <div style={{wordWrap: 'break-word', wordBreak: 'break-word'}}>
                    <Tooltip placement="rightTop"
                             title={(<div>
                                 <div>
                                     <Space size={8}>
                                         <span>{`${t('panel.mem')}: ${formatData((record.Ps !== undefined ? record.Ps.RSS : 0) / 1024, 2)}MB`}</span>
                                         <span>{t('panel.virtualMem', {n: formatData((record.Ps !== undefined ? record.Ps.VSZ : 0) / 1024, 2)})}</span>
                                     </Space>
                                     <Progress percent={roundTo(record.Ps.memUage, 1)} size={'small'}/>
                                 </div>
                                 <div>
                                     {t('panel.cpuUsage')}: <Progress type="circle" percent={roundTo(record.Ps.cpuUage, 1)} size={40}/>
                                 </div>
                             </div>)}>
                        {record.status && <Tag color={'green'}>{text}</Tag>}
                        {!record.status && <Tag color={'default'}>{text}</Tag>}
                    </Tooltip>
                </div>
            ),
        },
        {
            title: t('panel.mem'),
            dataIndex: 'mem',
            key: 'mem',
            render: (_, record) => (
                <>
                    <span>{`${formatData((record.Ps !== undefined ? record.Ps.RSS : 0) / 1024, 2)}MB`}</span>
                </>
            ),
        },
        {
            title: t('panel.action'),
            key: 'action',
            hideInSearch: true,
            render: (_, record) => (
                <Space size="middle" wrap>
                    <Popconfirm
                        title={t('panel.restart.confirm.title', {levelName: record.levelName})}
                        description={t('panel.restart.confirm.desc')}
                        onConfirm={() => restartOnClick(record.levelName, record.uuid)}
                        okText={t('panel.y')}
                        cancelText={t('panel.n')}
                        disabled={!record.status || Boolean(pendingActions[record.uuid])}
                    >
                        <Button icon={<ReloadOutlined/>} size={'small'} loading={pendingActions[record.uuid] === 'restarting'} disabled={!record.status || Boolean(pendingActions[record.uuid])}>
                            {t('panel.restart')}
                        </Button>
                    </Popconfirm>

                    <Switch checked={pendingActions[record.uuid] === 'starting' ? true : pendingActions[record.uuid] === 'stopping' ? false : record.status}
                            loading={Boolean(pendingActions[record.uuid])}
                            disabled={Boolean(pendingActions[record.uuid])}
                            checkedChildren={pendingActions[record.uuid] === 'starting' ? t('panel.starting') : t('panel.run')}
                            unCheckedChildren={pendingActions[record.uuid] === 'stopping' ? t('panel.stopping') : t('panel.stop')}
                            onClick={(checked, event) => {
                                statusOnClick(checked, event, record.levelName, record.uuid)
                            }}
                    />
                </Space>
            ),
        },
    ];


    function getLevelObject(value) {
        value = value.replace(/\n/g, "")
        try {
            return parse(value)
        } catch (error) {
            return {}
        }
    }

    const {themeConfig} = useThemeConfigStore();

    function GetLevelIcon(level) {

        const levelObject = getLevelObject(level?.leveldataoverride || '');
        const location = levelObject?.location
        if (location === 'forest') {
            return(
                <Avatar
                    style={{
                        backgroundColor: "#2E7D32",
                    }}
                    shape="square"
                    size={32}
                >
                    🌲
                </Avatar>
            )
        } else if (location === 'cave') {
            return(
                <Avatar
                    style={{
                        backgroundColor: "#ECEFF1",
                    }}
                    size={32}
                >
                    🕳️
                </Avatar>
            )
        }
        return (
            <Avatar
                style={{
                    backgroundColor: themeConfig.colorPrimary,
                }}
                shape="square"
                size={32}
            >
                {level.levelName[0]}
            </Avatar>
        )
    }

    return (
        <ProCard title={t('panel.levelList')}>
            <Spin spinning={spin}>
                <List
                    pagination={{
                        position: "bottom",
                        align: "end",
                        showSizeChanger: true,
                        total: levels?.length,
                        pageSizeOptions: [5, 10, 20, 50, 100]
                    }}
                    dataSource={levels}
                    renderItem={(record) => (
                        <List.Item>
                            <Card style={{width: '100%'}} className={'dst'}>
                                <div>
                                    <Flex justify={"space-between"}>
                                        <div>
                                            <Space>
                                                <div>
                                                    <Tooltip placement="rightTop"
                                                             title={(<div>
                                                                 <div>
                                                                     <Space size={8}>
                                                                         <span>{`${t('panel.mem')}: ${formatData((record.Ps !== undefined ? record.Ps.RSS : 0) / 1024, 2)}MB`}</span>
                                                                         <span>{t('panel.virtualMem', {n: formatData((record.Ps !== undefined ? record.Ps.VSZ : 0) / 1024, 2)})}</span>
                                                                     </Space>
                                                                     <Progress percent={record.Ps.memUage}
                                                                               size={'small'}/>
                                                                 </div>
                                                                 <div>
                                                                     {t('panel.cpuUsage')}: <Progress type="circle"
                                                                                    percent={record.Ps.cpuUage}
                                                                                    size={40}/>
                                                                 </div>
                                                             </div>)}>
                                                        {GetLevelIcon(record)}
                                                    </Tooltip>
                                                </div>
                                                <div>
                                                    {record.status && <Tag color={'green'} bordered={false}>{record.levelName}</Tag>}
                                                    {!record.status && <Tag color={'default'} bordered={false}>{record.levelName}</Tag>}
                                                    <div style={{fontSize: 12}}>
                                                        <>
                                                            <span>{`${formatData((record.Ps !== undefined ? record.Ps.RSS : 0) / 1024, 2)}MB`}</span>
                                                        </>
                                                    </div>
                                                </div>
                                            </Space>
                                        </div>
                                        <div>
                                            <Space size={4} wrap align="center">
                                                <Button
                                                    icon={<CodeOutlined/>}
                                                    type={'text'}
                                                    style={{paddingInline: 6}}
                                                    onClick={() => showStartCommands(record.levelName)}
                                                >
                                                    启动命令
                                                </Button>

                                                <Popconfirm
                                                    title={t('panel.restart.confirm.title', {levelName: record.levelName})}
                                                    description={t('panel.restart.confirm.desc')}
                                                    onConfirm={() => restartOnClick(record.levelName, record.uuid)}
                                                    okText={t('panel.y')}
                                                    cancelText={t('panel.n')}
                                                    disabled={!record.status || Boolean(pendingActions[record.uuid])}
                                                >
                                                    <Button
                                                        icon={<ReloadOutlined/>}
                                                        type={'text'}
                                                        style={{paddingInline: 6}}
                                                        disabled={!record.status || Boolean(pendingActions[record.uuid])}
                                                        loading={pendingActions[record.uuid] === 'restarting'}
                                                    >
                                                        {pendingActions[record.uuid] === 'restarting' ? t('panel.restarting') : t('panel.restart')}
                                                    </Button>
                                                </Popconfirm>

                                                <span style={{display: 'inline-flex', alignItems: 'center', height: 32}}>
                                                    <Switch checked={pendingActions[record.uuid] === 'starting' ? true : pendingActions[record.uuid] === 'stopping' ? false : record.status}
                                                            loading={Boolean(pendingActions[record.uuid])}
                                                            disabled={Boolean(pendingActions[record.uuid])}
                                                            checkedChildren={pendingActions[record.uuid] === 'starting' ? t('panel.starting') : t('panel.run')}
                                                            unCheckedChildren={pendingActions[record.uuid] === 'stopping' ? t('panel.stopping') : t('panel.stop')}
                                                            onClick={(checked, event) => {
                                                                statusOnClick(checked, event, record.levelName, record.uuid)
                                                            }}
                                                    />
                                                </span>
                                            </Space>
                                        </div>
                                    </Flex>
                                </div>
                            </Card>
                        </List.Item>
                    )}
                />
            </Spin>

            <Modal
                title={commandTitle}
                open={commandModalOpen}
                onCancel={() => setCommandModalOpen(false)}
                footer={null}
                width={820}
                destroyOnClose
            >
                <Spin spinning={commandLoading}>
                    {startCommands.length === 0 && !commandLoading
                        ? <Typography.Text type="secondary">暂无启动命令</Typography.Text>
                        : startCommands.map(item => (
                            <div key={item.levelName} style={{marginBottom: 12}}>
                                <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4}}>
                                    <span style={{fontWeight: 600}}>{item.levelName}</span>
                                    <Button
                                        size="small"
                                        onClick={() => {
                                            navigator.clipboard?.writeText(item.command)
                                                .then(() => message.success('已复制启动命令'))
                                                .catch(() => message.warning('复制失败，请手动复制'))
                                        }}
                                    >
                                        复制
                                    </Button>
                                </div>
                                <pre style={{
                                    whiteSpace: 'pre-wrap',
                                    wordBreak: 'break-all',
                                    padding: 10,
                                    borderRadius: 6,
                                    background: 'rgba(128, 128, 128, 0.12)',
                                    margin: 0,
                                    fontSize: 12
                                }}>{item.command}</pre>
                            </div>
                        ))}
                </Spin>
            </Modal>
        </ProCard>
    )
}