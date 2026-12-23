import {Button, message, Modal, Popconfirm, Space, Table, Typography} from "antd";
import {HistoryOutlined, PlayCircleOutlined, PoweroffOutlined, ReloadOutlined} from "@ant-design/icons";
import React, {useState} from "react";
import {useParams} from "react-router-dom";
import {useTranslation} from "react-i18next";
import {parse} from "lua-json";
import {getLevelSnapshotListApi, getLevelStatusApi, sendCommandApi, startAllLevelApi} from "../../../api/levelApi";
import {useLevelsStore} from "../../../store/useLevelsStore.tsx";

export default () => {
    const {t} = useTranslation()
    const {cluster} = useParams()
    const levels = useLevelsStore((state) => state.levels)
    const setLevels = useLevelsStore((state) => state.setLevels)
    const [spin, setSpin] = useState(false)
    const [snapshotOpen, setSnapshotOpen] = useState(false)
    const [snapshotLoading, setSnapshotLoading] = useState(false)
    const [snapshotList, setSnapshotList] = useState([])
    const [snapshotLevel, setSnapshotLevel] = useState(null)

    const refreshLevelStatus = () => {
        return getLevelStatusApi()
            .then(resp => {
                if (resp.code === 200) {
                    const items = (resp.data || []).map(level => {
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
                            item.location = parse(level.leveldataoverride).location
                        } catch (error) {
                            console.log(error)
                        }
                        return item
                    })
                    setLevels(items)
                    return items
                }
                return []
            })
            .catch(error => {
                console.log(error)
                return []
            })
    }

    const loadSnapshots = (levelUuid) => {
        setSnapshotLoading(true)
        getLevelSnapshotListApi(cluster || "", levelUuid)
            .then(resp => {
                if (resp.code === 200) {
                    setSnapshotList(resp.data || [])
                } else {
                    message.error(resp.msg || '获取快照列表失败')
                }
            })
            .catch(error => {
                console.log(error)
                message.error('获取快照列表失败')
            })
            .finally(() => setSnapshotLoading(false))
    }

    const openSnapshots = () => {
        const masterLevel = (levels || []).find(item => item.uuid === 'Master') || (levels || [])[0]
        if (!masterLevel) {
            message.warning('未找到主世界')
            return
        }
        setSnapshotLevel(masterLevel)
        setSnapshotOpen(true)
        loadSnapshots(masterLevel.uuid)
    }

    const rollbackToSnapshot = async (record, steps) => {
        if (!snapshotLevel) return
        try {
            const resp = await sendCommandApi(cluster || "", snapshotLevel.uuid, `c_rollback(${steps})`)
            if (resp.code === 200) {
                message.success(`已触发全存档回档到快照 #${Number(record.index)}，主世界与从世界将重新加载`)
                setSnapshotOpen(false)
                setTimeout(refreshLevelStatus, 1500)
            } else {
                message.error(resp.msg || '回档失败')
            }
        } catch (error) {
            console.log(error)
            message.error('回档失败')
        }
    }

    const startAll = (start) => {
        setSpin(true)
        startAllLevelApi("", start)
            .then(resp => {
                if (resp.code === 200) {
                    message.success(start ? t('panel.startAll.success') : t('panel.stopAll.success'))
                } else {
                    message.error(`${start ? t('panel.startAll.error') : t('panel.stopAll.error')}${resp.msg ? `：${resp.msg}` : ''}`)
                }
                setSpin(false)
                setTimeout(refreshLevelStatus, 800)
            })
            .catch(error => {
                console.log(error)
                message.error(start ? t('panel.startAll.error') : t('panel.stopAll.error'))
                setSpin(false)
                setTimeout(refreshLevelStatus, 800)
            })
    }

    const restartAll = () => {
        setSpin(true)
        startAllLevelApi("", true)
            .then(resp => {
                if (resp.code === 200) {
                    message.success(t('panel.restartAll.success'))
                } else {
                    message.error(`${t('panel.restartAll.error')}${resp.msg ? `：${resp.msg}` : ''}`)
                }
                setSpin(false)
                setTimeout(refreshLevelStatus, 800)
            })
            .catch(error => {
                console.log(error)
                message.error(t('panel.restartAll.error'))
                setSpin(false)
                setTimeout(refreshLevelStatus, 800)
            })
    }

    return (
        <>
            <Space size={8} wrap style={{width: '100%'}}>
                <Button type="primary" icon={<HistoryOutlined/>} onClick={openSnapshots}>查看快照</Button>
                <Popconfirm
                    title={t('panel.start.all')}
                    onConfirm={() => startAll(true)}
                    onCancel={() => {}}
                    okText={t('panel.y')}
                    cancelText={t('panel.n')}
                >
                    <Button type="primary" icon={<PlayCircleOutlined/>} loading={spin}>
                        {t('panel.start.all')}
                    </Button>
                </Popconfirm>
                <Popconfirm
                    title={t('panel.restartAll.confirm.title')}
                    description={t('panel.restartAll.confirm.desc')}
                    onConfirm={restartAll}
                    onCancel={() => {}}
                    okText={t('panel.y')}
                    cancelText={t('panel.n')}
                >
                    <Button type="primary" icon={<ReloadOutlined/>} loading={spin}>
                        {t('panel.restart.all')}
                    </Button>
                </Popconfirm>
                <Popconfirm
                    title={t('panel.stop.all')}
                    onConfirm={() => startAll(false)}
                    onCancel={() => {}}
                    okText={t('panel.y')}
                    cancelText={t('panel.n')}
                >
                    <Button type="primary" icon={<PoweroffOutlined/>} loading={spin}>
                        {t('panel.stop.all')}
                    </Button>
                </Popconfirm>
            </Space>
            <Modal
                title={`查看快照 - 主世界 ${snapshotLevel?.levelName || 'Master'}（全存档回档）`}
                open={snapshotOpen}
                onCancel={() => setSnapshotOpen(false)}
                footer={null}
                width={800}
                destroyOnClose
            >
                <Space style={{marginBottom: 12}}>
                    <Button onClick={() => snapshotLevel && loadSnapshots(snapshotLevel.uuid)} loading={snapshotLoading}>刷新</Button>
                    {snapshotLevel && !snapshotLevel.status && (
                        <Typography.Text type="secondary">主世界未运行，启动后才能回档</Typography.Text>
                    )}
                    {snapshotLevel?.status && (
                        <Typography.Text type="secondary">回档由主世界触发，从世界会自动同步回档</Typography.Text>
                    )}
                </Space>
                <Table
                    rowKey="fileName"
                    loading={snapshotLoading}
                    dataSource={snapshotList}
                    pagination={{pageSize: 8}}
                    locale={{emptyText: '暂无快照'}}
                    columns={[
                        {
                            title: '快照编号',
                            dataIndex: 'index',
                            key: 'index',
                            render: (index) => <span>#{Number(index)}</span>,
                        },
                        {
                            title: '游戏天数',
                            dataIndex: 'day',
                            key: 'day',
                        },
                        {
                            title: '季节',
                            dataIndex: 'season',
                            key: 'season',
                        },
                        {
                            title: '保存时间',
                            dataIndex: 'createTime',
                            key: 'createTime',
                            render: (createTime) => <span>{new Date(createTime).toLocaleString()}</span>,
                        },
                        {
                            title: '大小',
                            dataIndex: 'size',
                            key: 'size',
                            render: (size) => <span>{`${(size / 1024 / 1024).toFixed(2)} MB`}</span>,
                        },
                        {
                            title: '操作',
                            key: 'action',
                            align: 'right',
                            render: (_, record) => {
                                const steps = snapshotList.indexOf(record)
                                const disabled = !snapshotLevel?.status
                                return (
                                    <Popconfirm
                                        title={`回档到快照 #${Number(record.index)}？`}
                                        description="将同时回档主世界与从世界，该快照之后的进度会丢失，世界会重新加载。"
                                        okText={t('panel.y')}
                                        cancelText={t('panel.n')}
                                        disabled={disabled}
                                        onConfirm={() => rollbackToSnapshot(record, steps)}
                                    >
                                        <Button type="link" danger disabled={disabled}>回档</Button>
                                    </Popconfirm>
                                )
                            },
                        },
                    ]}
                />
            </Modal>
        </>
    )
}
